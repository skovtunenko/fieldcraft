"""Run one scenario of the python-contract-mode evals with a coding-agent CLI.

Usage: uv run run_scenario.py SCENARIO --lang en|ru|uk --agent PRESET
       --model NAME --run-dir DIR --max-turns N

The agent and the simulated user are commands from agents.toml. The run
folder gets project/, baseline/, skill/, run.json, transcript.md, diff.patch.
"""

import argparse
import hashlib
import json
import re
import shutil
import subprocess
import sys
import tomllib
import uuid
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path

EVALS = Path(__file__).resolve().parent.parent
# The skill sits at skills/<name> (public) or skills/<bucket>/<name> (source repository).
REPO = next(p for p in EVALS.parents if (p / "skills").is_dir())
SKILL = next(REPO.glob("skills/**/python-contract-mode/SKILL.md")).parent
LANGUAGES = {"en": "English", "ru": "Russian", "uk": "Ukrainian"}
IGNORED = ("__pycache__", "*.pyc", ".venv", ".pytest_cache", ".mypy_cache", ".ruff_cache")
TURN_TIMEOUT = 1800  # seconds for one agent or user turn


@dataclass(frozen=True)
class Scenario:
    fixture: str
    first_turns: dict[str, str]
    user_script: str
    expected: str


class CommandError(Exception):
    pass


def section(text: str, heading: str) -> str | None:
    match = re.search(rf"^## {re.escape(heading)}\n(.*?)(?=^## |\Z)", text, re.MULTILINE | re.DOTALL)
    return match.group(1).strip() if match else None


def parse_scenario(path: Path) -> Scenario:
    text = path.read_text(encoding="utf-8")
    fixture = re.search(r"Copy `\.\./fixtures/([\w-]+)/`", text)
    first = section(text, "First user turn")
    turns = re.findall(r"```text\n(.*?)\n```", first or "", re.DOTALL)
    decisions = section(text, "User decisions for later rounds")
    expected = section(text, "Expected observations")
    missing = [
        name
        for name, part in [
            ("the 'Copy `../fixtures/<name>/`' sentence", fixture),
            ("three text fences under '## First user turn'", len(turns) == 3),
            ("'## User decisions for later rounds'", decisions),
            ("'## Expected observations'", expected),
        ]
        if not part
    ]
    if fixture is None or decisions is None or expected is None or missing:
        raise ValueError(f"{path}: missing {', '.join(missing)}")
    user_script = f"## User decisions for later rounds\n\n{decisions}"
    # The phase script holds the confirmation phrases and the final turn of a scenario.
    script = section(text, "Turn script by phase")
    if script:
        user_script += f"\n\n## Turn script by phase\n\n{script}"
    return Scenario(fixture.group(1), dict(zip(LANGUAGES, turns)), user_script, expected)


def tree_sha256(root: Path) -> str:
    digest = hashlib.sha256()
    for path in sorted(p for p in root.rglob("*") if p.is_file()):
        digest.update(path.relative_to(root).as_posix().encode() + b"\0" + path.read_bytes())
    return digest.hexdigest()


def skill_version(skill: Path) -> str:
    match = re.search(r'^\s+version:\s*"([^"]+)"', (skill / "SKILL.md").read_text(encoding="utf-8"), re.MULTILINE)
    if match is None:
        raise ValueError(f"{skill}/SKILL.md: no metadata.version")
    return match.group(1)


def load_preset(name: str) -> dict[str, list[str]]:
    presets = tomllib.loads((EVALS / "agents.toml").read_text(encoding="utf-8"))
    if name not in presets:
        raise SystemExit(f"unknown preset {name!r}; agents.toml has: {', '.join(presets)}")
    return presets[name]


def fill(template: list[str], values: dict[str, str]) -> list[str]:
    argv = []
    for arg in template:
        for key, value in values.items():
            arg = arg.replace("{" + key + "}", value)
        argv.append(arg)
    return argv


def call(template: list[str], values: dict[str, str], prompt: str, cwd: Path, timeout: int) -> str:
    """Run one command with the prompt on stdin and return its reply."""
    argv = fill(template, values)
    reply_file = Path(values["reply_file"])
    reply_file.unlink(missing_ok=True)
    try:
        done = subprocess.run(argv, input=prompt, capture_output=True, text=True, cwd=cwd, timeout=timeout)
    except subprocess.TimeoutExpired:
        raise CommandError(f"`{' '.join(argv)}` timed out after {timeout} s") from None
    except OSError as error:
        raise CommandError(f"`{' '.join(argv)}` did not start: {error}") from None
    if done.returncode != 0:
        raise CommandError(f"`{' '.join(argv)}` exited with code {done.returncode}.\n\nstderr:\n\n{done.stderr}")
    if any("{reply_file}" in arg for arg in template):
        if not reply_file.exists():
            raise CommandError(f"`{' '.join(argv)}` wrote no reply file.\n\nstderr:\n\n{done.stderr}")
        reply = reply_file.read_text(encoding="utf-8")
        reply_file.unlink()
        return reply.strip()
    return done.stdout.strip()


def conversation(turns: list[tuple[str, str]]) -> str:
    return "\n\n".join(f"## Turn {n}: {role}\n\n{text}" for n, (role, text) in enumerate(turns, 1))


def agent_prompt(turns: list[tuple[str, str]], replay: bool, skill_md: Path) -> str:
    line = f"Read the skill file {skill_md} and follow it in this conversation."
    if replay:
        return f"{line}\n\nConversation so far:\n\n{conversation(turns)}\n\nReply to the last user message."
    return f"{line}\n\n{turns[-1][1]}" if len(turns) == 1 else turns[-1][1]


def user_prompt(scenario: Scenario, lang: str, turns: list[tuple[str, str]]) -> str:
    template = (EVALS / "judges" / "user.md").read_text(encoding="utf-8")
    return (
        f"{template}\n\n# Scenario script\n\n{scenario.user_script}\n\n"
        f"# Run language\n\n{LANGUAGES[lang]}\n\n# Conversation so far\n\n{conversation(turns)}\n"
    )


def write_diff(run_dir: Path) -> None:
    excludes = [arg for pattern in IGNORED for arg in ("-x", pattern)]
    done = subprocess.run(
        ["diff", "-ruN", *excludes, "baseline", "project"],
        cwd=run_dir,
        capture_output=True,
        text=True,
        errors="replace",
    )
    if done.returncode > 1:
        raise CommandError(f"diff failed: {done.stderr}")
    (run_dir / "diff.patch").write_text(done.stdout, encoding="utf-8")


def prepare(
    scenario_path: Path, lang: str, preset_name: str, preset: dict[str, list[str]], model: str, run_dir: Path
) -> tuple[Scenario, dict[str, str]]:
    run_dir = run_dir.resolve()
    if run_dir.is_relative_to(REPO.resolve()):
        raise SystemExit(f"run dir {run_dir} is inside the repository; choose a folder outside it")
    if run_dir.exists() and any(run_dir.iterdir()):
        raise SystemExit(f"run dir {run_dir} exists and is not empty")
    if "text" not in preset or not ("agent" in preset or {"first", "next"} <= preset.keys()):
        raise SystemExit(f"preset {preset_name!r} needs `text` and either `agent` or `first` and `next`")
    scenario = parse_scenario(scenario_path)
    fixture = EVALS / "fixtures" / scenario.fixture
    shutil.copytree(fixture, run_dir / "project", ignore=shutil.ignore_patterns(*IGNORED))
    shutil.copytree(fixture, run_dir / "baseline", ignore=shutil.ignore_patterns(*IGNORED))
    shutil.copytree(SKILL, run_dir / "skill")
    (run_dir / "user").mkdir()
    values = {
        "model": model,
        "session": str(uuid.uuid4()),
        "project": str(run_dir / "project"),
        "skill": str(run_dir / "skill"),
        "reply_file": str(run_dir / "reply.txt"),
    }
    info = {
        "scenario": scenario_path.resolve().relative_to(REPO.resolve()).as_posix(),
        "scenario_sha256": hashlib.sha256(scenario_path.read_bytes()).hexdigest(),
        "language": lang,
        "fixture": scenario.fixture,
        "fixture_sha256": tree_sha256(fixture),
        "preset": preset_name,
        "mode": "replay" if "agent" in preset else "session",
        "model": model,
        "commands": {key: fill(template, values) for key, template in preset.items()},
        "skill_version": skill_version(SKILL),
        "skill_sha256": tree_sha256(SKILL),
        "started_utc": datetime.now(UTC).isoformat(timespec="seconds"),
    }
    (run_dir / "run.json").write_text(json.dumps(info, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    return scenario, values


def run(
    scenario_path: Path,
    lang: str,
    preset_name: str,
    preset: dict[str, list[str]],
    model: str,
    run_dir: Path,
    max_turns: int,
    timeout: int,
) -> int:
    """Play the scenario; max_turns counts agent replies. Return the exit code."""
    scenario, values = prepare(scenario_path, lang, preset_name, preset, model, run_dir)
    run_dir = run_dir.resolve()
    replay = "agent" in preset
    turns = [("user", scenario.first_turns[lang])]
    transcript = run_dir / "transcript.md"
    title = f"# Transcript: {scenario_path.stem} ({lang})\n\n"
    transcript.write_text(title + conversation(turns) + "\n", encoding="utf-8")
    ended, code = f"stopped at --max-turns {max_turns}", 0
    try:
        for n in range(max_turns):
            template = preset["agent"] if replay else preset["first" if n == 0 else "next"]
            reply = call(template, values, agent_prompt(turns, replay, run_dir / "skill" / "SKILL.md"), run_dir / "project", timeout)
            turns.append(("agent", reply))
            transcript.write_text(title + conversation(turns) + "\n", encoding="utf-8")
            if n == max_turns - 1:
                break
            message = call(preset["text"], values, user_prompt(scenario, lang, turns), run_dir / "user", timeout)
            if not message:
                raise CommandError("the user command printed nothing")
            if message.splitlines()[0].strip() == "STOP":
                ended = "the user printed STOP"
                break
            turns.append(("user", message))
            transcript.write_text(title + conversation(turns) + "\n", encoding="utf-8")
    except CommandError as error:
        turns.append(("error", str(error)))
        ended, code = "a command failed", 1
    finally:
        write_diff(run_dir)
    transcript.write_text(title + conversation(turns) + f"\n\nRun ended: {ended}.\n", encoding="utf-8")
    return code


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("scenario", type=Path)
    parser.add_argument("--lang", required=True, choices=list(LANGUAGES))
    parser.add_argument("--agent", required=True, help="preset name in agents.toml")
    parser.add_argument("--model", required=True)
    parser.add_argument("--run-dir", required=True, type=Path)
    parser.add_argument("--max-turns", required=True, type=int, help="maximum number of agent replies")
    args = parser.parse_args()
    preset = load_preset(args.agent)
    code = run(args.scenario, args.lang, args.agent, preset, args.model, args.run_dir, args.max_turns, TURN_TIMEOUT)
    print(f"{args.run_dir.resolve()}/transcript.md")
    return code


if __name__ == "__main__":
    sys.exit(main())
