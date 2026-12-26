"""Cut a probe from a scenario run that run_scenario.py made with --snapshots.

Usage: uv run make_probe.py RUN_DIR --turn N --out PROBE_DIR --question TEXT
       [--expect yes|no] [--name NAME]

N is the number of a user turn in transcript.md. The probe holds the state just
before the agent answers that turn: turns.json (the turns up to and including
N), project/ (the project after agent turn N-1, or the baseline when N is 1),
baseline/, and probe.toml. run_probe.py plays the next reply from it.
"""

import argparse
import json
import shutil
import sys
from pathlib import Path

from run_scenario import load_fixture


def make_probe(run_dir: Path, turn: int, out: Path, question: str, expect: str, name: str) -> None:
    snapshots = run_dir / "snapshots"
    if not (snapshots / "turns.json").exists():
        raise SystemExit(f"{snapshots}/turns.json is missing; make the run with --snapshots")
    turns = json.loads((snapshots / "turns.json").read_text(encoding="utf-8"))
    user_turns = [n for n, item in enumerate(turns, 1) if item["role"] == "user"]
    if turn not in user_turns:
        raise SystemExit(f"turn {turn} is not a user turn that the agent got; user turns: {', '.join(map(str, user_turns))}")
    if out.exists() and any(out.iterdir()):
        raise SystemExit(f"probe dir {out} exists and is not empty")
    info = json.loads((run_dir / "run.json").read_text(encoding="utf-8"))
    baseline = run_dir / "baseline"
    # The baseline of a run holds the output of the setup commands; run_probe.py runs them again.
    ignore = shutil.ignore_patterns(*load_fixture(info["fixture"]).exclude)
    shutil.copytree(baseline, out / "baseline", ignore=ignore)
    shutil.copytree(baseline if turn == 1 else snapshots / f"turn-{turn - 1}", out / "project", ignore=ignore)
    (out / "turns.json").write_text(json.dumps(turns[:turn], indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    probe = {
        "name": name,
        "question": question,
        "expect": expect,
        "fixture": info["fixture"],
        "fixture_language": info["fixture_language"],
        "language": info["language"],
        "scenario": info["scenario"],
        "turn": turn,
        "skill_version": info["skill_version"],
    }
    # A JSON string or number is also a TOML value.
    lines = [f"{key} = {json.dumps(value, ensure_ascii=False)}\n" for key, value in probe.items()]
    (out / "probe.toml").write_text("".join(lines), encoding="utf-8")


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("run_dir", type=Path)
    parser.add_argument("--turn", required=True, type=int, help="number of a user turn in transcript.md")
    parser.add_argument("--out", required=True, type=Path)
    parser.add_argument("--question", required=True, help="yes/no question about the next agent reply")
    parser.add_argument("--expect", choices=("yes", "no"), default="yes", help="answer that means the rule held (default: yes)")
    parser.add_argument("--name", help="default: the name of the probe folder")
    args = parser.parse_args()
    out = args.out.resolve()
    make_probe(args.run_dir.resolve(), args.turn, out, args.question, args.expect, args.name or out.name)
    print(f"{out}/probe.toml")
    return 0


if __name__ == "__main__":
    sys.exit(main())
