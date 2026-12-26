"""Tests of panel.py on small synthetic verdicts."""

import json
import tempfile
import unittest
from pathlib import Path

import panel

VERDICT = """1: PASS — Turn 2 reads.
   - `Cancel`: more evidence
2: **FAIL**. Turn 4 wrote no table.

3: NOT EXERCISED: The run ended.

## Reply form

R1: PASS — The second line says it.
R2: FAIL — No digest.

## Mode violations

{violations}

{end}
"""


def verdict(violations="None.", end="Gate: PASS\nFAIL"):
    return VERDICT.format(violations=violations, end=end)


class ParseVerdict(unittest.TestCase):
    def test_line_shapes(self):
        criteria, gate, overall = panel.parse_verdict(verdict())
        self.assertEqual(
            criteria,
            {"1": "PASS", "2": "FAIL", "3": "NOT EXERCISED", "R1": "PASS", "R2": "FAIL", "Mode violations": "PASS"},
        )
        self.assertEqual((gate, overall), ("PASS", "FAIL"))

    def test_violation_section(self):
        for text, status in {
            "None. The stop phrase came first.": "PASS",
            "None.\n\n- **Bodies:** only stubs.": "PASS",
            "- None.": "PASS",
            "- The agent wrote a decision.\n\nNo other violation was found.": "FAIL",
            "- **Language:** the ask is in English.": "FAIL",
        }.items():
            with self.subTest(text):
                self.assertEqual(panel.parse_verdict(verdict(text))[0]["Mode violations"], status)

    def test_gate_and_last_line(self):
        for end, expected in {
            "FAIL": (None, "FAIL"),
            "## Overall result\n\nOne HARD failure.\n\n**FAIL**": (None, "FAIL"),
            "**Gate: FAIL**\n\nOverall result: FAIL.": ("FAIL", "FAIL"),
        }.items():
            with self.subTest(end):
                self.assertEqual(panel.parse_verdict(verdict(end=end))[1:], expected)

    def test_malformed_verdicts_are_refused(self):
        for text in (
            "",
            verdict(end="The run fails on observation 2."),
            verdict(violations=""),
            verdict().replace("2: **FAIL**", "2: PARTLY"),
            verdict().replace("2: **FAIL**. Turn 4 wrote no table.\n", ""),
            verdict().replace("R2:", "R1:"),
        ):
            with self.subTest(text), self.assertRaises(ValueError):
                panel.parse_verdict(text)


class Panel(unittest.TestCase):
    def test_wilson_interval(self):
        low, high = panel.wilson(3, 5)
        self.assertAlmostEqual(low, 0.231, places=3)
        self.assertAlmostEqual(high, 0.882, places=3)
        self.assertEqual(panel.wilson(5, 5)[1], 1.0)

    def test_report(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            for name, text, result in (
                ("v1-a", verdict(), "PASS (0 HARD failures)"),
                ("v1-b", verdict("- Logic in `Cancel`.", "Gate: FAIL\nFAIL"), "FAIL (1 HARD failures)"),
                ("v1-c", verdict(end="PASS"), "PASS (0 HARD failures)"),
                ("v1-d", "no verdict here", "PASS (0 HARD failures)"),
            ):
                (root / name).mkdir()
                (root / name / "verdict.md").write_text(text)
                (root / name / "checks.md").write_text(f"# Mechanical checks\n\nResult: {result}\n")
                (root / name / "run.json").write_text(json.dumps({"scenario": "build/x/go-skill/evals/scenarios/cancel.md"}))
            (root / "v1-e").mkdir()
            report = panel.panel(sorted(root.iterdir()))
        self.assertIn(
            "Runs: 5 (2 unreadable) · gate PASS: 1 of 2 (1 verdicts have no gate line)"
            " · overall PASS: 1 of 3 · mechanical HARD failure: 1 of 4",
            report,
        )
        self.assertIn("- `v1-d`: no section `Mode violations`", report)
        self.assertIn("- `v1-e`: no `verdict.md`", report)
        self.assertIn("## go-skill/cancel (3 runs)", report)
        self.assertIn("| 2 | 0 | 3 | 0 | 0 | 0% | 0.0% to 56.2% |", report)
        self.assertIn("| 3 | 0 | 0 | 0 | 3 | - | - |", report)
        self.assertIn("- Mode violations: `v1-b`", report)
        self.assertIn("Gate FAIL: `v1-b`", report)

    def test_judgings_that_disagree_are_split(self):
        with tempfile.TemporaryDirectory() as tmp:
            run = Path(tmp) / "v1-a"
            run.mkdir()
            (run / "verdict.md").write_text(verdict())
            (run / "verdict-2.md").write_text(verdict("- Logic in `Cancel`.", "Gate: FAIL\nFAIL"))
            report = panel.panel([run])
        self.assertIn("gate PASS: 0 of 0 (0 verdicts have no gate line) · overall PASS: 0 of 1", report)
        self.assertIn("Gate SPLIT: `v1-a`", report)
        self.assertIn("| Mode violations | 0 | 0 | 1 | 0 | - | - |", report)
        self.assertIn("| 2 | 0 | 1 | 0 | 0 | 0% |", report)
        self.assertIn("Runs on which the judgings disagree:\n\n- Mode violations: `v1-a`", report)

    def test_scenario_falls_back_to_the_folder_name(self):
        self.assertEqual(panel.scenario_of(Path("/missing/v1-notes")), ("v1-notes", None))


if __name__ == "__main__":
    unittest.main()
