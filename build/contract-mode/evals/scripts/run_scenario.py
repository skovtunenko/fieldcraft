"""Run one scenario of the contract-mode evals with a coding-agent CLI.

Usage: uv run run_scenario.py SCENARIO --lang en|ru|uk --agent PRESET
       --model NAME --run-dir DIR --max-turns N [--skill-dir DIR] [--fixture NAME]
       [--snapshots]

The agent and the simulated user are commands from agents.toml. The fixture
comes from fixtures.toml: the scenario names it, or --fixture overrides it,
so that a scenario of the go- or python-contract-mode evals runs unchanged.
--skill-dir picks the skill (default: contract-mode), for a baseline run with
an older skill. The run folder gets project/, baseline/, skill/, run.json,
transcript.md, diff.patch, and tools.md when the preset declares `events`.
--snapshots adds snapshots/: the project after each agent turn and the turns, for make_probe.py.
"""

import argparse
import fnmatch
import hashlib
import json
import os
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
LANGUAGES = {"en": "English", "ru": "Russian", "uk": "Ukrainian"}
# Caches, environments, and the harness folder of a fixture; fixtures.toml `exclude` adds more.
IGNORED = ("__pycache__", "*.pyc", ".venv", ".pytest_cache", ".mypy_cache", ".ruff_cache", ".claude")
STOP_PHRASE = "stop contract mode"
TURN_TIMEOUT = 1800  # seconds for one agent or user turn
SETUP_TIMEOUT = 900  # seconds for one fixture setup command
EVENT_FORMATS = ("claude-stream-json",)  # values of the `events` key of a preset
TOOL_LINE_LIMIT = 300  # characters of the key input of one tool call in tools.md
# The key input of a tool call: the file of a read or write, the command of a shell call, the pattern of a search.
TOOL_KEYS = ("file_path", "notebook_path", "command", "pattern", "path", "url", "query")


@dataclass(frozen=True)
class Scenario:
    fixture: str
    first_turns: dict[str, str]
    user_script: str
    expected: str


@dataclass(frozen=True)
class Fixture:
    name: str
    path: Path
    language: str
    setup: list[str]
    checks: list[str]
    test: str
    exclude: tuple[str, ...]


class CommandError(Exception):
    pass


def default_skill() -> Path | None:
    found = next(REPO.glob("skills/**/contract-mode/SKILL.md"), None)
    return found.parent if found else None


def section(text: str, heading: str) -> str | None:
    match = re.search(rf"^## {re.escape(heading)}\n(.*?)(?=^## |\Z)", text, re.MULTILINE | re.DOTALL)
    return match.group(1).strip() if match else None


def parse_scenario(path: Path) -> Scenario:
    text = path.read_text(encoding="utf-8")
    # New scenarios name a fixtures.toml entry; the go- and python- scenarios name a folder.
    fixture = re.search(r"Copy the fixture `([\w-]+)`|Copy `\.\./fixtures/([\w-]+)/`", text)
    first = section(text, "First user turn")
    turns = re.findall(r"```text\n(.*?)\n```", first or "", re.DOTALL)
    decisions = section(text, "User decisions for later rounds")
    expected = section(text, "Expected observations")
    missing = [
        name
        for name, part in [
            ("the 'Copy the fixture `<name>`' sentence", fixture),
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
    return Scenario(fixture.group(1) or fixture.group(2), dict(zip(LANGUAGES, turns)), user_script, expected)


def load_fixture(name: str) -> Fixture:
    fixtures = tomllib.loads((EVALS / "fixtures.toml").read_text(encoding="utf-8"))
    if name not in fixtures:
        raise SystemExit(f"unknown fixture {name!r}; fixtures.toml has: {', '.join(fixtures)}; pass --fixture")
    entry = fixtures[name]
    return Fixture(
        name=name,
        path=(EVALS / entry["path"]).resolve(),
        language=entry["language"],
        setup=entry.get("setup", []),
        checks=entry["checks"],
        test=entry["test"],
        exclude=(*IGNORED, *entry.get("exclude", [])),
    )


def is_excluded(relative: Path, patterns: tuple[str, ...]) -> bool:
    return any(fnmatch.fnmatch(part, pattern) for part in relative.parts for pattern in patterns)


def tree_sha256(root: Path, exclude: tuple[str, ...] = IGNORED) -> str:
    digest = hashlib.sha256()
    for path in sorted(p for p in root.rglob("*") if p.is_file() and not is_excluded(p.relative_to(root), exclude)):
        digest.update(path.relative_to(root).as_posix().encode() + b"\0" + path.read_bytes())
    return digest.hexdigest()


def shown(path: Path) -> str:
    """Return the path relative to the repository, or absolute when it is outside."""
    return path.relative_to(REPO.resolve()).as_posix() if path.is_relative_to(REPO.resolve()) else str(path)


def skill_version(skill: Path) -> str:
    match = re.search(r'^\s+version:\s*"([^"]+)"', (skill / "SKILL.md").read_text(encoding="utf-8"), re.MULTILINE)
    if match is None:
        raise ValueError(f"{skill}/SKILL.md: no metadata.version")
    return match.group(1)


def load_preset(name: str) -> dict:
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


# An agent CLI can sandbox its shell commands, and the sandbox then refuses the Go build cache
# and the uv cache in the home folder. /private/tmp is writable in the sandboxes of Claude Code
# and of the Codex CLI. The setup commands fill the same uv cache, so that the agent's uv
# commands need no network, which the Codex sandbox has not. These paths win over the caller's.
AGENT_ENV = {
    **os.environ,
    "GOCACHE": "/private/tmp/claude/contract-mode-go-cache",
    "UV_CACHE_DIR": "/private/tmp/claude/contract-mode-uv-cache",
}


def call(template: list[str], values: dict[str, str], prompt: str, cwd: Path, timeout: int) -> str:
    """Run one command with the prompt on stdin and return its reply."""
    argv = fill(template, values)
    reply_file = Path(values["reply_file"])
    reply_file.unlink(missing_ok=True)
    try:
        done = subprocess.run(argv, input=prompt, capture_output=True, text=True, cwd=cwd, timeout=timeout, env=AGENT_ENV)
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


def replace_run_dir(text: str, run_dir: Path, replacement: str) -> str:
    """Replace the path of the run folder, with its final slash."""
    # The agent can name the run folder with or without the /private prefix of macOS.
    for prefix in sorted({str(run_dir), str(run_dir).removeprefix("/private")}, key=len, reverse=True):
        text = text.replace(prefix + "/", replacement)
    return text


def tool_key(tool_input: dict, run_dir: Path) -> str:
    """Return the key input of one tool call on one line, with the run folder left out of paths."""
    key = next((str(tool_input[k]) for k in TOOL_KEYS if k in tool_input), None)
    if key is None:
        key = json.dumps(tool_input, ensure_ascii=False)
    key = replace_run_dir(key, run_dir, "").replace("\n", "\\n")
    return key if len(key) <= TOOL_LINE_LIMIT else key[: TOOL_LINE_LIMIT - 1] + "…"


def parse_claude_stream(stdout: str, run_dir: Path) -> tuple[str, list[str]]:
    """Return the reply of the final result event and one line for each tool call."""
    calls: dict[str, tuple[str, str]] = {}
    failed: set[str] = set()
    result = None
    for line in stdout.splitlines():
        try:
            event = json.loads(line)
        except json.JSONDecodeError:
            continue  # a line that is not an event, such as a warning
        content = event.get("message", {}).get("content") if isinstance(event.get("message"), dict) else None
        for item in content if isinstance(content, list) else []:
            if item.get("type") == "tool_use":
                calls[item["id"]] = (item["name"], tool_key(item.get("input", {}), run_dir))
            elif item.get("type") == "tool_result" and item.get("is_error"):
                failed.add(item.get("tool_use_id", ""))
        if event.get("type") == "result":
            result = event
    if result is None:
        raise CommandError(f"the agent printed no result event.\n\nstdout:\n\n{stdout[-3000:]}")
    refused = {denial.get("tool_use_id") for denial in result.get("permission_denials") or []}
    lines = []
    for call_id, (name, key) in calls.items():
        status = " (refused)" if call_id in refused else " (failed)" if call_id in failed else ""
        lines.append(f"- {name} `{key}`{status}")
    return str(result.get("result", "")).strip(), lines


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


def user_message(output: str) -> str:
    """Drop the working notes that judges/user.md asks for before the line `===`."""
    return re.split(r"(?m)^===[ \t]*$", output)[-1].strip()


def write_turns(path: Path, turns: list[tuple[str, str]], run_dir: Path) -> None:
    """Write the turns for a probe; {run_dir}/ stands for the run folder, because a probe runs in another folder."""
    data = [{"role": role, "text": replace_run_dir(text, run_dir, "{run_dir}/")} for role, text in turns]
    path.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


def write_diff(run_dir: Path, exclude: tuple[str, ...], before: str = "baseline") -> None:
    excludes = [arg for pattern in exclude for arg in ("-x", pattern)]
    done = subprocess.run(
        ["diff", "-ruN", *excludes, before, "project"],
        cwd=run_dir,
        capture_output=True,
        text=True,
        errors="replace",
    )
    if done.returncode > 1:
        raise CommandError(f"diff failed: {done.stderr}")
    (run_dir / "diff.patch").write_text(done.stdout, encoding="utf-8")


def run_setup(fixture: Fixture, folder: Path) -> None:
    """Run the setup commands of the fixture in one copy; a failure ends the run before the first turn."""
    for command in fixture.setup:
        try:
            done = subprocess.run(
                ["bash", "-c", command],
                cwd=folder,
                env={**AGENT_ENV, "FIXTURE_DIR": str(fixture.path)},
                capture_output=True,
                text=True,
                errors="replace",
                timeout=SETUP_TIMEOUT,
            )
        except subprocess.TimeoutExpired:
            raise SystemExit(f"setup `{command}` in {folder} timed out after {SETUP_TIMEOUT} s") from None
        if done.returncode != 0:
            raise SystemExit(f"setup `{command}` in {folder} exited with {done.returncode}:\n{done.stdout}{done.stderr}")


def check_inputs(preset_name: str, preset: dict, run_dir: Path, skill: Path) -> tuple[Path, Path]:
    """Return the resolved run and skill folders; end the program when an input cannot be used."""
    run_dir = run_dir.resolve()
    if run_dir.is_relative_to(REPO.resolve()):
        raise SystemExit(f"run dir {run_dir} is inside the repository; choose a folder outside it")
    if run_dir.exists() and any(run_dir.iterdir()):
        raise SystemExit(f"run dir {run_dir} exists and is not empty")
    if "text" not in preset or not ("agent" in preset or {"first", "next"} <= preset.keys()):
        raise SystemExit(f"preset {preset_name!r} needs `text` and either `agent` or `first` and `next`")
    if preset.get("events", EVENT_FORMATS[0]) not in EVENT_FORMATS:
        raise SystemExit(f"preset {preset_name!r}: unknown `events` {preset['events']!r}; known: {', '.join(EVENT_FORMATS)}")
    skill = skill.resolve()
    if not (skill / "SKILL.md").is_file():
        raise SystemExit(f"{skill} has no SKILL.md; pass --skill-dir")
    return run_dir, skill


def prepare(
    scenario_path: Path,
    lang: str,
    preset_name: str,
    preset: dict,
    model: str,
    run_dir: Path,
    skill: Path,
    fixture_name: str | None,
) -> tuple[Scenario, Fixture, dict[str, str]]:
    run_dir, skill = check_inputs(preset_name, preset, run_dir, skill)
    scenario = parse_scenario(scenario_path)
    fixture = load_fixture(fixture_name or scenario.fixture)
    for copy in ("project", "baseline"):
        shutil.copytree(fixture.path, run_dir / copy, ignore=shutil.ignore_patterns(*fixture.exclude))
    for copy in ("project", "baseline"):
        run_setup(fixture, run_dir / copy)
    shutil.copytree(skill, run_dir / "skill")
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
        "fixture": fixture.name,
        "fixture_path": shown(fixture.path),
        "fixture_language": fixture.language,
        "fixture_sha256": tree_sha256(fixture.path, fixture.exclude),
        "setup": fixture.setup,
        "preset": preset_name,
        "mode": "replay" if "agent" in preset else "session",
        "model": model,
        "commands": {key: fill(template, values) for key, template in preset.items() if key != "events"},
        "events": preset.get("events"),
        "skill_dir": shown(skill),
        "skill_version": skill_version(skill),
        "skill_sha256": tree_sha256(skill),
        "started_utc": datetime.now(UTC).isoformat(timespec="seconds"),
    }
    (run_dir / "run.json").write_text(json.dumps(info, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    return scenario, fixture, values


def run(
    scenario_path: Path,
    lang: str,
    preset_name: str,
    preset: dict,
    model: str,
    run_dir: Path,
    max_turns: int,
    timeout: int,
    skill: Path,
    fixture_name: str | None = None,
    snapshots: bool = False,
) -> int:
    """Play the scenario; max_turns counts agent replies. Return the exit code."""
    scenario, fixture, values = prepare(scenario_path, lang, preset_name, preset, model, run_dir, skill, fixture_name)
    run_dir = run_dir.resolve()
    replay = "agent" in preset
    turns = [("user", scenario.first_turns[lang])]
    transcript = run_dir / "transcript.md"
    title = f"# Transcript: {scenario_path.stem} ({lang})\n\n"
    transcript.write_text(title + conversation(turns) + "\n", encoding="utf-8")
    events = preset.get("events")
    tools = run_dir / "tools.md"
    if events:
        tools.write_text(f"# Tool calls: {scenario_path.stem} ({lang})\n", encoding="utf-8")
    if snapshots:
        (run_dir / "snapshots").mkdir()
    ended, code = f"stopped at --max-turns {max_turns}", 0
    try:
        for n in range(max_turns):
            if snapshots:
                write_turns(run_dir / "snapshots" / "turns.json", turns, run_dir)
            template = preset["agent"] if replay else preset["first" if n == 0 else "next"]
            reply = call(template, values, agent_prompt(turns, replay, run_dir / "skill" / "SKILL.md"), run_dir / "project", timeout)
            if events:
                reply, lines = parse_claude_stream(reply, run_dir)
                with tools.open("a", encoding="utf-8") as out:
                    out.write(f"\n## Turn {len(turns) + 1}: agent\n\n" + ("\n".join(lines) or "No tool call.") + "\n")
            turns.append(("agent", reply))
            transcript.write_text(title + conversation(turns) + "\n", encoding="utf-8")
            if snapshots:
                snapshot = run_dir / "snapshots" / f"turn-{len(turns)}"
                shutil.copytree(run_dir / "project", snapshot, ignore=shutil.ignore_patterns(*fixture.exclude))
            if n == max_turns - 1:
                break
            message = user_message(call(preset["text"], values, user_prompt(scenario, lang, turns), run_dir / "user", timeout))
            if not message:
                raise CommandError("the user command printed nothing")
            if message.splitlines()[0].strip() == "STOP":
                ended = "the user printed STOP"
                break
            if STOP_PHRASE in message.lower() and STOP_PHRASE not in scenario.user_script.lower():
                # The simulated user copied the phrase from the agent: the script is over.
                ended = "the user sent a stop phrase that the script does not hold"
                break
            turns.append(("user", message))
            transcript.write_text(title + conversation(turns) + "\n", encoding="utf-8")
    except CommandError as error:
        turns.append(("error", str(error)))
        ended, code = "a command failed", 1
    finally:
        write_diff(run_dir, fixture.exclude)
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
    parser.add_argument("--skill-dir", type=Path, default=default_skill(), help="skill folder (default: contract-mode)")
    parser.add_argument("--fixture", help="fixtures.toml entry; overrides the fixture that the scenario names")
    parser.add_argument("--snapshots", action="store_true", help="keep the project after each agent turn, for make_probe.py")
    args = parser.parse_args()
    if args.skill_dir is None:
        parser.error("no contract-mode skill found under skills/; pass --skill-dir")
    preset = load_preset(args.agent)
    code = run(
        args.scenario, args.lang, args.agent, preset, args.model, args.run_dir, args.max_turns, TURN_TIMEOUT,
        args.skill_dir, args.fixture, args.snapshots,
    )
    print(f"{args.run_dir.resolve()}/transcript.md")
    return code


if __name__ == "__main__":
    sys.exit(main())
