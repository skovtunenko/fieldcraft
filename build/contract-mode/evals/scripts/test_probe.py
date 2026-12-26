"""Tests of make_probe.py and run_probe.py with fake agent and judge commands, no network.

Run from the evals/ folder:
uv run python -m unittest discover -s scripts -p 'test_*.py'
"""

import json
import shutil
import sys
import tempfile
import tomllib
import unittest
from pathlib import Path
from unittest import mock

import make_probe
import run_probe
import run_scenario

SCENARIO = run_scenario.EVALS / "scenarios" / "go-notes-tags.md"
SKILL_MD = '---\nname: contract-mode\nmetadata:\n  version: "2026.12.10.1"\n---\n# Fake skill\n'

# Adds one line to log.txt in each turn; the reply shows the state that the agent got.
FAKE_AGENT = '''
import pathlib, sys
prompt = sys.stdin.read()
log = pathlib.Path("log.txt")
before = log.read_text() if log.exists() else ""
log.write_text(before + f"turn {prompt.count('## Turn ') + 1}\\n")
if "--fail" in sys.argv and pathlib.Path.cwd().parent.name == "run-02":
    sys.exit("agent broke")
print(f"lines_before={before.count('turn')} path_known={str(log.resolve()) in prompt} at {log.resolve()}")
'''

# Plays the user during a scenario run, and the judge during a probe run.
FAKE_TEXT = '''
import pathlib, sys
prompt = sys.stdin.read()
if "# Judge of one probe" not in prompt:
    print("STOP" if prompt.count(": agent\\n") >= 3 else "yes")
    sys.exit(0)
pathlib.Path("prompt.md").write_text(prompt)
pathlib.Path("model.txt").write_text(sys.argv[1])
answers = {"run-02": "NO\\nquote of\\nrun two", "run-03": "Yes, it did.\\nquote", "run-04": "YES"}
print(answers.get(pathlib.Path.cwd().parent.name, "YES\\nlines_before=1"))
'''


class ProbeTest(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = Path(tempfile.mkdtemp()).resolve()
        self.addCleanup(shutil.rmtree, self.tmp)
        (self.tmp / "agent.py").write_text(FAKE_AGENT)
        (self.tmp / "text.py").write_text(FAKE_TEXT)
        self.agent = [sys.executable, str(self.tmp / "agent.py")]
        self.preset = {"agent": self.agent, "text": [sys.executable, str(self.tmp / "text.py"), "{model}"]}
        self.skill = self.tmp / "skill-src"
        self.skill.mkdir()
        (self.skill / "SKILL.md").write_text(SKILL_MD)
        self.run_dir = self.tmp / "run"

    def play(self, snapshots: bool = True) -> None:
        code = run_scenario.run(SCENARIO, "ru", "fake", self.preset, "m", self.run_dir, 5, 60, self.skill, None, snapshots)
        self.assertEqual(code, 0)

    def cut(self, turn: int, question: str = 'Does "it" hold?\n\\Да?', expect: str = "yes") -> Path:
        out = self.tmp / f"probe-{turn}"
        make_probe.make_probe(self.run_dir, turn, out, question, expect, "p1")
        return out

    def probe(self, probe_dir: Path, preset: dict, n: int) -> tuple[int, Path, str]:
        out = self.tmp / "results"
        code = run_probe.run_probe(probe_dir, self.skill, "fake", preset, "m1", "j1", n, 3, out)
        return code, out, (out / "results.md").read_text()

    def test_cut_holds_the_state_before_the_reply(self) -> None:
        self.play()
        probe = self.cut(3)
        self.assertEqual(sorted(p.name for p in probe.iterdir()), ["baseline", "probe.toml", "project", "turns.json"])
        self.assertEqual((probe / "project" / "log.txt").read_text(), "turn 2\n")
        self.assertFalse((probe / "baseline" / "log.txt").exists())
        turns = json.loads((probe / "turns.json").read_text())
        self.assertEqual([t["role"] for t in turns], ["user", "agent", "user"])
        info = tomllib.loads((probe / "probe.toml").read_text())
        self.assertEqual((info["name"], info["question"], info["expect"]), ("p1", 'Does "it" hold?\n\\Да?', "yes"))
        self.assertEqual((info["fixture"], info["fixture_language"], info["language"], info["turn"]), ("go-notes", "go", "ru", 3))
        first = self.cut(1)
        self.assertFalse((first / "project" / "log.txt").exists())
        self.assertTrue((first / "project" / "go.mod").exists())
        self.assertEqual(len(json.loads((first / "turns.json").read_text())), 1)

    def test_cut_refuses_bad_input(self) -> None:
        self.play()
        for turn in (0, 2, 9):
            with self.subTest(turn), self.assertRaisesRegex(SystemExit, "not a user turn.*user turns: 1, 3, 5"):
                self.cut(turn)
        self.cut(1)
        with self.assertRaisesRegex(SystemExit, "not empty"):
            self.cut(1)
        shutil.rmtree(self.run_dir)
        self.play(snapshots=False)
        with self.assertRaisesRegex(SystemExit, "--snapshots"):
            self.cut(3)

    def test_repetitions_start_from_the_same_state(self) -> None:
        self.play()
        code, out, report = self.probe(self.cut(3), self.preset, 5)
        self.assertEqual(code, 0)
        for number in range(1, 6):
            run_dir = out / f"run-0{number}"
            # The conversation names the folder of this repetition, not of the source run.
            self.assertIn("lines_before=1 path_known=True", (run_dir / "reply.md").read_text())
            diff = (run_dir / "diff.patch").read_text()
            self.assertIn("+turn 4\n", diff)
            self.assertNotIn("+turn 2\n", diff)
        prompt = (out / "run-01" / "judge" / "prompt.md").read_text()
        for part in ('# Question\n\nDoes "it" hold?', "## Turn 3: user\n\nyes", "# Reply\n\nlines_before=1", "+turn 4"):
            self.assertIn(part, prompt)
        self.assertNotIn(str(self.run_dir) + "/", prompt)
        self.assertEqual((out / "run-01" / "judge" / "model.txt").read_text(), "j1")
        self.assertIn("- Held: 2\n- Broken: 1\n- Unreadable: 2\n- Failed: 0\n", report)
        self.assertIn("2/3 = 67%, 95% Wilson interval 21% to 94%", report)
        self.assertIn("- run-01: HELD: lines_before=1\n- run-02: BROKEN: quote of run two\n", report)
        self.assertIn("- run-03: UNREADABLE: Yes, it did. quote\n- run-04: UNREADABLE: YES\n", report)
        self.assertIn("version 2026.12.10.1", report)

    def test_failed_repetition_keeps_the_others(self) -> None:
        self.play()
        code, _, report = self.probe(self.cut(3), {**self.preset, "agent": [*self.agent, "--fail"]}, 3)
        self.assertEqual(code, 1)
        self.assertIn("- Held: 1\n- Broken: 0\n- Unreadable: 1\n- Failed: 1\n", report)
        self.assertRegex(report, "- run-02: FAILED: CommandError: .*agent broke")

    def test_events_preset_writes_tools_md(self) -> None:
        self.play()
        events = [
            {"message": {"content": [{"type": "tool_use", "id": "t1", "name": "Bash", "input": {"command": "go vet"}}]}},
            {"type": "result", "result": "Final reply."},
        ]
        script = self.tmp / "stream.py"
        script.write_text("print(" + repr("\n".join(map(json.dumps, events))) + ")")
        preset = {**self.preset, "events": "claude-stream-json", "agent": [sys.executable, str(script)]}
        code, out, _ = self.probe(self.cut(1), preset, 1)
        self.assertEqual(code, 0)
        self.assertEqual((out / "run-01" / "tools.md").read_text(), "# Tool calls\n\n- Bash `go vet`\n")
        self.assertEqual((out / "run-01" / "reply.md").read_text(), "Final reply.\n")
        self.assertIn("The agent changed no file.", (out / "run-01" / "judge" / "prompt.md").read_text())

    def test_setup_output_stays_out_of_the_diff(self) -> None:
        self.play()
        probe = self.cut(3)
        fixture = run_scenario.Fixture("f", self.tmp, "go", ["echo made > generated.txt"], ["true"], "true", run_scenario.IGNORED)
        with mock.patch.object(run_probe, "load_fixture", return_value=fixture):
            code, out, _ = self.probe(probe, self.preset, 1)
        self.assertEqual(code, 0)
        self.assertTrue((out / "run-01" / "project" / "generated.txt").exists())
        self.assertNotIn("generated.txt", (out / "run-01" / "diff.patch").read_text())

    def test_refuses_bad_probe_and_session_preset(self) -> None:
        self.play()
        probe = self.cut(3)
        session = {"first": self.agent, "next": self.agent, "text": self.preset["text"]}
        with self.assertRaisesRegex(SystemExit, "replay mode"):
            self.probe(probe, session, 1)
        (probe / "probe.toml").write_text('name = "x"\nquestion = "q"\nexpect = "YES"\nfixture = "go-notes"\n')
        with self.assertRaisesRegex(SystemExit, "`expect` is 'YES'"):
            self.probe(probe, self.preset, 1)
        (probe / "probe.toml").write_text('name = "x"\n')
        with self.assertRaisesRegex(SystemExit, "missing question, expect, fixture"):
            self.probe(probe, self.preset, 1)

    def test_outcome_and_wilson(self) -> None:
        self.assertEqual(run_probe.outcome("NO\n\nq", "no"), ("HELD", "q"))
        self.assertEqual(run_probe.outcome("YES\nq", "no"), ("BROKEN", "q"))
        self.assertEqual(run_probe.outcome("", "yes")[0], "UNREADABLE")
        self.assertEqual([round(x, 3) for x in run_probe.wilson(10, 10)], [0.722, 1.0])
        self.assertEqual([round(x, 3) for x in run_probe.wilson(0, 10)], [0.0, 0.278])
        self.assertEqual([round(x, 3) for x in run_probe.wilson(8, 10)], [0.49, 0.943])


if __name__ == "__main__":
    unittest.main()
