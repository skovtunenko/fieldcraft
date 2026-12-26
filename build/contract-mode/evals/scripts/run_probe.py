"""Play the next agent reply of a probe N times and judge each reply.

Usage: uv run run_probe.py PROBE_DIR --skill-dir DIR --agent PRESET --model NAME
       --out RESULTS_DIR [--n 10] [--jobs 4] [--judge-model NAME]

make_probe.py makes the probe. The preset needs replay mode (`agent`); its
`text` command is the judge. RESULTS_DIR gets skill/, results.md, and one folder
run-NN/ per repetition: project/, before/ (the project before the reply),
reply.md, diff.patch, verdict.md, and tools.md when the preset declares `events`.
Exit code 1 means that a repetition did not run to its verdict.
"""

import argparse
import json
import math
import shutil
import sys
import tomllib
import uuid
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from run_scenario import (
    EVALS, TURN_TIMEOUT, Fixture, agent_prompt, call, check_inputs, conversation, load_fixture, load_preset,
    parse_claude_stream, run_setup, skill_version, tree_sha256, write_diff,
)


def load_probe(probe_dir: Path) -> dict:
    path = probe_dir / "probe.toml"
    if not path.is_file():
        raise SystemExit(f"{path} is missing; make the probe with make_probe.py")
    probe = tomllib.loads(path.read_text(encoding="utf-8"))
    missing = [key for key in ("name", "question", "expect", "fixture") if key not in probe]
    if missing:
        raise SystemExit(f"{path}: missing {', '.join(missing)}")
    if probe["expect"] not in ("yes", "no"):
        raise SystemExit(f"{path}: `expect` is {probe['expect']!r}; use \"yes\" or \"no\"")
    return probe


def judge_prompt(question: str, turns: list[tuple[str, str]], reply: str, diff: str) -> str:
    parts = [
        (EVALS / "judges" / "probe.md").read_text(encoding="utf-8"),
        f"# Question\n\n{question}",
        f"# Conversation\n\n{conversation(turns)}",
        f"# Reply\n\n{reply}",
        f"# Diff\n\n```diff\n{diff}\n```" if diff else "# Diff\n\nThe agent changed no file.",
    ]
    return "\n\n".join(parts) + "\n"


def outcome(verdict: str, expect: str) -> tuple[str, str]:
    """Return HELD, BROKEN, or UNREADABLE, and the evidence on one line."""
    answer, _, quote = verdict.partition("\n")
    quote = " ".join(quote.split())
    if answer.strip() not in ("YES", "NO") or not quote:
        return "UNREADABLE", " ".join(verdict.split())[:300] or "the judge printed nothing"
    return "HELD" if answer.strip().lower() == expect else "BROKEN", quote


def wilson(held: int, total: int) -> tuple[float, float]:
    """Return the 95% Wilson score interval of held/total."""
    z = 1.96
    rate = held / total
    center = rate + z * z / (2 * total)
    margin = z * math.sqrt(rate * (1 - rate) / total + z * z / (4 * total * total))
    scale = 1 + z * z / total
    return max(0.0, (center - margin) / scale), min(1.0, (center + margin) / scale)


def repeat(probe_dir: Path, probe: dict, fixture: Fixture, preset: dict, model: str, judge_model: str, run_dir: Path) -> tuple[str, str]:
    """Play and judge one repetition."""
    ignore = shutil.ignore_patterns(*fixture.exclude)
    shutil.copytree(probe_dir / "project", run_dir / "project", ignore=ignore)
    run_setup(fixture, run_dir / "project")
    # Copied after the setup, so that the diff shows only the work of the agent.
    shutil.copytree(run_dir / "project", run_dir / "before", ignore=ignore)
    shutil.copytree(run_dir.parent / "skill", run_dir / "skill")
    (run_dir / "judge").mkdir()
    values = {
        "model": model,
        "session": str(uuid.uuid4()),
        "project": str(run_dir / "project"),
        "skill": str(run_dir / "skill"),
        "reply_file": str(run_dir / "reply.txt"),
    }
    saved = json.loads((probe_dir / "turns.json").read_text(encoding="utf-8"))
    turns = [(turn["role"], turn["text"].replace("{run_dir}", str(run_dir))) for turn in saved]
    reply = call(preset["agent"], values, agent_prompt(turns, True, run_dir / "skill" / "SKILL.md"), run_dir / "project", TURN_TIMEOUT)
    if preset.get("events"):
        reply, lines = parse_claude_stream(reply, run_dir)
        (run_dir / "tools.md").write_text("# Tool calls\n\n" + ("\n".join(lines) or "No tool call.") + "\n", encoding="utf-8")
    (run_dir / "reply.md").write_text(reply + "\n", encoding="utf-8")
    write_diff(run_dir, fixture.exclude, "before")
    prompt = judge_prompt(probe["question"], turns, reply, (run_dir / "diff.patch").read_text(encoding="utf-8"))
    verdict = call(preset["text"], {**values, "model": judge_model}, prompt, run_dir / "judge", TURN_TIMEOUT)
    (run_dir / "verdict.md").write_text(verdict + "\n", encoding="utf-8")
    return outcome(verdict, probe["expect"])


def run_probe(
    probe_dir: Path, skill: Path, preset_name: str, preset: dict, model: str, judge_model: str, n: int, jobs: int, out: Path
) -> int:
    """Run the repetitions, write out/results.md, and return the exit code."""
    probe = load_probe(probe_dir)
    fixture = load_fixture(probe["fixture"])
    out, skill = check_inputs(preset_name, preset, out, skill)
    if "agent" not in preset:
        raise SystemExit(f"preset {preset_name!r} has no `agent`; a probe needs replay mode")
    # One copy for all repetitions: a change of the source during the run cannot mix two skills.
    shutil.copytree(skill, out / "skill")

    def attempt(number: int) -> tuple[str, str]:
        try:
            return repeat(probe_dir, probe, fixture, preset, model, judge_model, out / f"run-{number:02}")
        except (Exception, SystemExit) as error:  # one failed repetition must not lose the results of the others
            return "FAILED", " ".join(f"{type(error).__name__}: {error}".split())[:500]

    with ThreadPoolExecutor(jobs) as pool:
        results = list(pool.map(attempt, range(1, n + 1)))
    counts = Counter(result for result, _ in results)
    held, judged = counts["HELD"], counts["HELD"] + counts["BROKEN"]
    rate = "no readable answer"
    if judged:
        low, high = wilson(held, judged)
        rate = f"{held}/{judged} = {held / judged:.0%}, 95% Wilson interval {low:.0%} to {high:.0%}"
    report = [
        f"# Probe: {probe['name']}",
        f"Question: {probe['question']}\n\nThe rule held when the answer is: {probe['expect']}",
        f"- Skill: `{skill}`, version {skill_version(out / 'skill')}, sha256 {tree_sha256(out / 'skill')}\n"
        f"- Agent: {preset_name}, model {model}\n- Judge model: {judge_model}",
        f"- Held: {held}\n- Broken: {counts['BROKEN']}\n- Unreadable: {counts['UNREADABLE']}\n- Failed: {counts['FAILED']}\n"
        f"- Rate of held (without unreadable and failed): {rate}",
        "## Repetitions",
        "\n".join(f"- run-{number:02}: {result}: {evidence}" for number, (result, evidence) in enumerate(results, 1)),
    ]
    (out / "results.md").write_text("\n\n".join(report) + "\n", encoding="utf-8")
    return 1 if counts["FAILED"] else 0


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("probe_dir", type=Path)
    parser.add_argument("--skill-dir", required=True, type=Path)
    parser.add_argument("--agent", required=True, help="preset name in agents.toml, with `agent` (replay mode)")
    parser.add_argument("--model", required=True)
    parser.add_argument("--out", required=True, type=Path, help="results folder outside the repository")
    parser.add_argument("--n", type=int, default=10, help="number of repetitions (default: 10)")
    parser.add_argument("--jobs", type=int, default=4, help="repetitions at the same time (default: 4)")
    parser.add_argument("--judge-model", help="default: the --model value")
    args = parser.parse_args()
    if args.n < 1 or args.jobs < 1:
        parser.error("--n and --jobs must be 1 or more")
    code = run_probe(
        args.probe_dir.resolve(), args.skill_dir, args.agent, load_preset(args.agent), args.model,
        args.judge_model or args.model, args.n, args.jobs, args.out,
    )
    print(f"{args.out.resolve()}/results.md")
    return code


if __name__ == "__main__":
    sys.exit(main())
