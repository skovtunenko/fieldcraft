"""Tests of run_scenario.py and check_run.py with fake agent commands, no network.

Run from the evals folder:
uv run python -m unittest discover -s scripts -p 'test_*.py'
"""

import json
import shutil
import sys
import tempfile
import tomllib
import unittest
from pathlib import Path

import check_run
import run_scenario

SCENARIOS = run_scenario.EVALS / "scenarios"

FAKE_AGENT = '''
import pathlib, sys
prompt = sys.stdin.read()
args = sys.argv[1:]
if args and args[0] == "--fail":
    sys.exit("agent broke")
pathlib.Path("tags.py").write_text(
    'def tag(name: str) -> None:\\n    """Tag a note."""\\n    raise NotImplementedError("tag")\\n'
)
reply = f"turns={prompt.count('## Turn ')} skill={'SKILL.md' in prompt} args={args}"
if "--out" in args:
    pathlib.Path(args[args.index("--out") + 1]).write_text(reply)
else:
    print(reply)
'''

FAKE_USER = '''
import sys
prompt = sys.stdin.read()
print("STOP" if prompt.count(": agent\\n") >= 2 else "yes")
'''


class RunScenarioTest(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = Path(tempfile.mkdtemp())
        self.addCleanup(shutil.rmtree, self.tmp)
        (self.tmp / "agent.py").write_text(FAKE_AGENT)
        (self.tmp / "user.py").write_text(FAKE_USER)
        self.agent = [sys.executable, str(self.tmp / "agent.py")]
        self.text = [sys.executable, str(self.tmp / "user.py")]

    def play(self, preset: dict[str, list[str]], max_turns: int) -> tuple[int, Path]:
        run_dir = self.tmp / "run"
        code = run_scenario.run(SCENARIOS / "notes-tags.md", "en", "fake", preset, "m1", run_dir, max_turns, 60)
        return code, run_dir

    def test_parses_every_scenario_in_every_language(self) -> None:
        fixtures = tomllib.loads((run_scenario.EVALS / "fixtures.toml").read_text())
        paths = sorted(SCENARIOS.glob("*.md"))
        self.assertEqual(len(paths), 3)
        for path in paths:
            with self.subTest(path.name):
                scenario = run_scenario.parse_scenario(path)
                self.assertIn(scenario.fixture, fixtures)
                self.assertTrue(scenario.first_turns["en"].startswith("Turn on python contract mode."))
                self.assertTrue(scenario.first_turns["ru"].startswith("Включи python contract mode."))
                self.assertTrue(scenario.first_turns["uk"].startswith("Увімкни python contract mode."))
                self.assertIn("## User decisions for later rounds", scenario.user_script)
                self.assertTrue(scenario.expected.startswith("1. "))

    def test_missing_part_fails_loudly(self) -> None:
        path = self.tmp / "broken.md"
        path.write_text("# Broken\n\n## First user turn\n\n```text\nhi\n```\n")
        with self.assertRaisesRegex(ValueError, "Expected observations"):
            run_scenario.parse_scenario(path)

    def test_replay_mode(self) -> None:
        code, run_dir = self.play({"agent": [*self.agent, "{model}"], "text": self.text}, 5)
        self.assertEqual(code, 0)
        transcript = (run_dir / "transcript.md").read_text()
        self.assertIn("## Turn 2: agent\n\nturns=1 skill=True args=['m1']", transcript)
        self.assertIn("## Turn 3: user\n\nyes", transcript)
        self.assertIn("## Turn 4: agent\n\nturns=3 skill=True", transcript)
        self.assertNotIn("## Turn 5", transcript)
        self.assertIn("Run ended: the user printed STOP.", transcript)
        info = json.loads((run_dir / "run.json").read_text())
        self.assertEqual(info["mode"], "replay")
        self.assertEqual(info["fixture"], "notes")
        self.assertEqual(info["commands"]["agent"][-1], "m1")
        self.assertRegex(info["skill_version"], r"^\d{4}\.[1-9]\d{2,3}\.[1-9]\d*$")
        self.assertEqual(len(info["skill_sha256"]), 64)
        diff = (run_dir / "diff.patch").read_text()
        self.assertIn("+++ project/tags.py", diff)
        self.assertTrue((run_dir / "baseline" / "notes" / "web.py").exists())
        self.assertTrue((run_dir / "skill" / "SKILL.md").exists())

    def test_session_mode_with_reply_file(self) -> None:
        preset = {
            "first": [*self.agent, "first", "{session}", "--out", "{reply_file}"],
            "next": [*self.agent, "next", "{session}", "--out", "{reply_file}"],
            "text": self.text,
        }
        code, run_dir = self.play(preset, 5)
        self.assertEqual(code, 0)
        session = json.loads((run_dir / "run.json").read_text())["commands"]["first"][3]
        transcript = (run_dir / "transcript.md").read_text()
        self.assertIn(f"turns=0 skill=True args=['first', '{session}'", transcript)
        self.assertIn(f"turns=0 skill=False args=['next', '{session}'", transcript)
        self.assertIn("+++ project/tags.py", (run_dir / "diff.patch").read_text())

    def test_max_turns_and_command_failure(self) -> None:
        code, run_dir = self.play({"agent": self.agent, "text": self.text}, 1)
        self.assertEqual(code, 0)
        self.assertIn("Run ended: stopped at --max-turns 1.", (run_dir / "transcript.md").read_text())
        shutil.rmtree(run_dir)
        code, run_dir = self.play({"agent": [*self.agent, "--fail"], "text": self.text}, 3)
        self.assertEqual(code, 1)
        transcript = (run_dir / "transcript.md").read_text()
        self.assertIn("## Turn 2: error", transcript)
        self.assertIn("agent broke", transcript)

    def test_refuses_bad_run_dirs(self) -> None:
        preset = {"agent": self.agent, "text": self.text}
        (self.tmp / "full").mkdir()
        (self.tmp / "full" / "x").write_text("x")
        for run_dir in (self.tmp / "full", run_scenario.EVALS / "run"):
            with self.subTest(str(run_dir)), self.assertRaises(SystemExit):
                run_scenario.run(SCENARIOS / "notes-tags.md", "en", "fake", preset, "m", run_dir, 1, 60)


GOOD = '''from dataclasses import dataclass


@dataclass(frozen=True)
class Tag:
    name: str


class TagService:
    def tag(self, note_id: str, tag: Tag) -> None:
        """Give a note a tag."""
        # TODO(contract): store the pair.
        raise NotImplementedError("TagService.tag")
'''


class CheckRunTest(unittest.TestCase):
    def setUp(self) -> None:
        self.run_dir = Path(tempfile.mkdtemp())
        self.addCleanup(shutil.rmtree, self.run_dir)

    def synthetic(self, source: str) -> str:
        (self.run_dir / "baseline").mkdir()
        (self.run_dir / "project").mkdir()
        (self.run_dir / "project" / "tags.py").write_text(source)
        code = check_run.check(self.run_dir, ["true"], "echo tests ran")
        report = (self.run_dir / "checks.md").read_text()
        self.assertEqual(code, 1 if "Result: FAIL" in report else 0)
        return report

    def test_good_project_on_the_notes_fixture(self) -> None:
        fixture = run_scenario.EVALS / "fixtures" / "notes"
        shutil.copytree(fixture, self.run_dir / "baseline")
        shutil.copytree(fixture, self.run_dir / "project")
        (self.run_dir / "project" / "notes" / "tags.py").write_text(GOOD)
        commands = tomllib.loads((run_scenario.EVALS / "fixtures.toml").read_text())["notes"]
        code = check_run.check(self.run_dir, commands["checks"], commands["test"])
        report = (self.run_dir / "checks.md").read_text()
        self.assertEqual(code, 0, report)
        self.assertIn("`notes/tags.py:10` `TagService.tag` (new): stub", report)
        self.assertIn("## Defaults in new code (INFO)\n\nNone.", report)
        self.assertIn("OK", report.rsplit("```text", 1)[1])

    def test_implemented_body_shows_as_other(self) -> None:
        report = self.synthetic(GOOD + "\n\ndef count(names: list[str]) -> int:\n    return len(set(names))\n")
        self.assertIn("Result: PASS", report)
        self.assertIn("`count` (new): other", report)
        self.assertIn("return len(set(names))", report)

    def test_default_is_listed(self) -> None:
        report = self.synthetic(GOOD.replace("name: str", 'name: str = "untagged"'))
        self.assertIn("Result: PASS", report)
        self.assertIn('- `tags.py:6` field Tag.name', report)

    def test_any_is_a_hard_failure(self) -> None:
        report = self.synthetic("from typing import Any\n\n" + GOOD.replace("tag: Tag", "tag: Any"))
        self.assertIn("Result: FAIL", report)
        self.assertIn("parameter `tag` is annotated with Any", report)


if __name__ == "__main__":
    unittest.main()
