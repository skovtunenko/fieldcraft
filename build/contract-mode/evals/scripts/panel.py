"""Count the verdicts of a panel of runs, per scenario and criterion.

Usage: uv run panel.py RUNS_FOLDER [--prefix v11] [--scenario NAME]

Reads each verdict*.md, checks.md, and run.json of each run folder in
RUNS_FOLDER and prints Markdown: the gate, the overall results, one table per
scenario with the pass rate and its 95% Wilson interval, and the runs behind
each FAIL. When the judgings of a run disagree on a result, the result is
SPLIT: no rate counts it, and the report names the run. A run with a missing
or unreadable verdict is named and not counted. Exit code 2
means that no run matches; a FAIL in a verdict does not change the exit code.
"""

import argparse
import json
import re
import sys
from collections import Counter, defaultdict
from math import sqrt
from pathlib import Path

SPLIT = "SPLIT"
STATUSES = ("PASS", "FAIL", SPLIT, "NOT EXERCISED")
VIOLATIONS = "Mode violations"
CRITERION = re.compile(r"^[\s*-]*(R?\d+)\**:[\s*]*(PASS|FAIL|NOT EXERCISED)?\b")
HEADING = re.compile(rf"^[#\s*]*{VIOLATIONS}[\s*:]*$", re.MULTILINE)
NO_VIOLATION = re.compile(r"^[\s*-]*(?:None\b(?! of)|No (?:mode )?violations?\b)", re.IGNORECASE)
GATE = re.compile(r"^[\s*]*Gate\b[\s*:]*(PASS|FAIL)\b")
OVERALL = re.compile(r"^[\s*]*(?:Overall(?: result)?[\s*:]*)?(PASS|FAIL)[\s*.]*$")


def parse_verdict(text: str) -> tuple[dict[str, str], str | None, str]:
    """Return the status of each criterion, the gate (None without a gate line), and the overall result."""
    heading = HEADING.search(text)
    if not heading:
        raise ValueError(f"no section `{VIOLATIONS}`")
    criteria: dict[str, str] = {}
    for line in text[: heading.start()].splitlines():
        match = CRITERION.match(line)
        if not match:
            continue
        name, status = match.groups()
        if status is None or name in criteria:
            raise ValueError(f"criterion {name} has {'two lines' if name in criteria else 'no known status'}")
        criteria[name] = status
    numbers = [int(name) for name in criteria if name.isdigit()]
    reply_form = [int(name[1:]) for name in criteria if name.startswith("R")]
    if not numbers or any(sorted(found) != list(range(1, len(found) + 1)) for found in (numbers, reply_form)):
        raise ValueError(f"the criteria have a gap: {', '.join(criteria) or 'none found'}")

    *body, last = [line for line in text[heading.end() :].splitlines() if line.strip()] or [""]
    overall = OVERALL.match(last)
    if not overall:
        raise ValueError("the last line is not PASS or FAIL")
    gates = [match[1] for match in map(GATE.match, body) if match]
    body = [line for line in body if not GATE.match(line)]
    if not body:
        raise ValueError(f"the section `{VIOLATIONS}` is empty")
    criteria[VIOLATIONS] = "PASS" if NO_VIOLATION.match(body[0]) else "FAIL"
    return criteria, gates[-1] if gates else None, overall[1]


def merge(results: list[str | None]) -> str | None:
    """Return the result on which all judgings of a run agree, or SPLIT."""
    return results[0] if len(set(results)) == 1 else SPLIT


def wilson(passed: int, total: int) -> tuple[float, float]:
    """Return the 95% Wilson interval of a pass rate; total is above 0."""
    z = 1.96
    rate = passed / total
    center = rate + z * z / (2 * total)
    margin = z * sqrt(rate * (1 - rate) / total + z * z / (4 * total * total))
    scale = 1 + z * z / total
    return max(0.0, (center - margin) / scale), min(1.0, (center + margin) / scale)


def scenario_of(run_dir: Path) -> tuple[str, str | None]:
    """Return the scenario as `skill/name`, because two skills share scenario names, and the hash of its file."""
    path = run_dir / "run.json"
    if not path.exists():
        return run_dir.name, None
    info = json.loads(path.read_text(encoding="utf-8"))
    scenario = Path(info["scenario"])
    return "/".join([*scenario.parts[-4:-3], scenario.stem]), info.get("scenario_sha256")


def criterion_order(name: str) -> tuple[int, int]:
    if name == VIOLATIONS:
        return 2, 0
    return int(name.startswith("R")), int(name.lstrip("R"))


def panel(run_dirs: list[Path]) -> str:
    """Return the Markdown report over the run folders."""
    unreadable: list[str] = []
    gates: Counter[str | None] = Counter()
    overalls: Counter[str] = Counter()
    checks: Counter[str | None] = Counter()
    scenarios: dict[str, list[tuple[str, dict[str, str]]]] = defaultdict(list)
    hashes: dict[str, set[str | None]] = defaultdict(set)
    failed: dict[str, list[str]] = defaultdict(list)
    for run_dir in run_dirs:
        checks_file = run_dir / "checks.md"
        result = re.search(r"^Result: (PASS|FAIL)\b", checks_file.read_text(encoding="utf-8"), re.MULTILINE) if checks_file.exists() else None
        check = result[1] if result else None
        checks[check] += 1
        if check == "FAIL":
            failed["Mechanical check FAIL"].append(run_dir.name)
        try:
            judgings = [parse_verdict(path.read_text(encoding="utf-8")) for path in sorted(run_dir.glob("verdict*.md"))]
            if not judgings:
                raise FileNotFoundError
            scenario, sha256 = scenario_of(run_dir)
        except (OSError, ValueError, KeyError) as error:
            reason = "no `verdict.md`" if isinstance(error, FileNotFoundError) else f"{error}"
            unreadable.append(f"- `{run_dir.name}`: {reason}")
            continue
        criteria = {name: merge([found.get(name) for found, _, _ in judgings]) for found, _, _ in judgings for name in found}
        gate = merge([gate for _, gate, _ in judgings])
        overall = merge([overall for _, _, overall in judgings])
        gates[gate] += 1
        overalls[overall] += 1
        scenarios[scenario].append((run_dir.name, criteria))
        hashes[scenario].add(sha256)
        if gate in ("FAIL", SPLIT):
            failed[f"Gate {gate}"].append(run_dir.name)
        if overall in ("FAIL", SPLIT):
            failed[f"Overall {overall}"].append(run_dir.name)

    with_gate = gates["PASS"] + gates["FAIL"]
    header = (
        f"Runs: {len(run_dirs)} ({len(unreadable)} unreadable) · gate PASS: {gates['PASS']} of {with_gate}"
        f" ({gates[None]} verdicts have no gate line) · overall PASS: {overalls['PASS']} of {overalls['PASS'] + overalls['FAIL']}"
        f" · mechanical HARD failure: {checks['FAIL']} of {checks['PASS'] + checks['FAIL']}"
    )
    report = ["# Panel", header]
    if checks[None]:
        report.append(f"Runs without a readable `checks.md`: {checks[None]}.")
    if unreadable:
        report += ["## Unreadable verdicts, not counted", "\n".join(unreadable)]
    for name in ("Gate FAIL", "Gate SPLIT", "Mechanical check FAIL", "Overall FAIL", "Overall SPLIT"):
        if failed[name]:
            report.append(f"{name}: {', '.join(f'`{run}`' for run in failed[name])}")

    for scenario, runs in sorted(scenarios.items()):
        report.append(f"## {scenario} ({len(runs)} runs)")
        if len(hashes[scenario]) > 1:
            report.append(f"Caution: these runs used {len(hashes[scenario])} versions of the scenario file, so a number can name different criteria.")
        rows = ["| Criterion | PASS | FAIL | SPLIT | NOT EXERCISED | Pass rate | 95% interval |", "| --- | --- | --- | --- | --- | --- | --- |"]
        failures, splits = [], []
        for name in sorted({name for _, criteria in runs for name in criteria}, key=criterion_order):
            counts = Counter(criteria.get(name) for _, criteria in runs)
            exercised = counts["PASS"] + counts["FAIL"]
            rate = interval = "-"
            if exercised:
                low, high = wilson(counts["PASS"], exercised)
                rate, interval = f"{counts['PASS'] / exercised:.0%}", f"{low:.1%} to {high:.1%}"
            rows.append(f"| {name} | {' | '.join(str(counts[status]) for status in STATUSES)} | {rate} | {interval} |")
            for status, lines in (("FAIL", failures), (SPLIT, splits)):
                if counts[status]:
                    lines.append(f"- {name}: {', '.join(f'`{run}`' for run, criteria in runs if criteria.get(name) == status)}")
        report += ["\n".join(rows), "Runs behind each FAIL:\n\n" + "\n".join(failures) if failures else "No FAIL."]
        if splits:
            report.append("Runs on which the judgings disagree:\n\n" + "\n".join(splits))
    return "\n\n".join(report)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("runs", type=Path, help="folder that holds the run folders")
    parser.add_argument("--prefix", default="", help="only run folders whose name starts with this text")
    parser.add_argument("--scenario", help="only this scenario: the file name without .md, or skill/name")
    args = parser.parse_args()
    if not args.runs.is_dir():
        parser.error(f"{args.runs} is not a folder")
    run_dirs = sorted(p for p in args.runs.iterdir() if p.is_dir() and not p.name.startswith(".") and p.name.startswith(args.prefix))
    if args.scenario:
        run_dirs = [p for p in run_dirs if args.scenario in (scenario_of(p)[0], scenario_of(p)[0].rpartition("/")[2])]
    if not run_dirs:
        parser.error("no run folder matches")
    print(panel(run_dirs))
    return 0


if __name__ == "__main__":
    sys.exit(main())
