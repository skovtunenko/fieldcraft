"""Judge one finished scenario run with the `text` command of a preset.

Usage: uv run judge_run.py RUN_DIR --agent PRESET --model NAME

Run check_run.py first. The prompt holds judges/judge.md, the expected
observations of the scenario, transcript.md, tools.md when the run has it,
diff.patch, and checks.md. It
does not name the model or the harness of the run. Writes RUN_DIR/verdict.md.
"""

import argparse
import json
import sys
import uuid
from pathlib import Path

from run_scenario import EVALS, REPO, TURN_TIMEOUT, CommandError, call, load_preset, parse_scenario


def judge_prompt(run_dir: Path) -> str:
    info = json.loads((run_dir / "run.json").read_text(encoding="utf-8"))
    scenario = parse_scenario(REPO / info["scenario"])
    checks = run_dir / "checks.md"
    if not checks.exists():
        raise SystemExit(f"{checks} is missing; run check_run.py first")
    parts = [
        (EVALS / "judges" / "judge.md").read_text(encoding="utf-8"),
        f"# Expected observations\n\n{scenario.expected}",
        f"# Transcript\n\n{(run_dir / 'transcript.md').read_text(encoding='utf-8')}",
        f"# Diff of the project against the baseline\n\n```diff\n{(run_dir / 'diff.patch').read_text(encoding='utf-8')}\n```",
        f"# Mechanical checks\n\n{checks.read_text(encoding='utf-8')}",
    ]
    tools = run_dir / "tools.md"
    if tools.exists():
        parts.insert(3, f"# Tool calls of the agent\n\n{tools.read_text(encoding='utf-8')}")
    return "\n\n".join(parts) + "\n"


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("run_dir", type=Path)
    parser.add_argument("--agent", required=True, help="preset name in agents.toml")
    parser.add_argument("--model", required=True)
    args = parser.parse_args()
    run_dir = args.run_dir.resolve()
    preset = load_preset(args.agent)
    workdir = run_dir / "judge"
    workdir.mkdir(exist_ok=True)
    values = {
        "model": args.model,
        "session": str(uuid.uuid4()),
        "project": str(run_dir / "project"),
        "skill": str(run_dir / "skill"),
        "reply_file": str(workdir / "reply.txt"),
    }
    try:
        verdict = call(preset["text"], values, judge_prompt(run_dir), workdir, TURN_TIMEOUT)
    except CommandError as error:
        print(error, file=sys.stderr)
        return 1
    (run_dir / "verdict.md").write_text(verdict + "\n", encoding="utf-8")
    print(f"{run_dir}/verdict.md")
    return 0


if __name__ == "__main__":
    sys.exit(main())
