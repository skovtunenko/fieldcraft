"""Tests of run_scenario.py and check_run.py with fake agent commands, no network.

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

import check_run
import run_scenario

EVALS = run_scenario.EVALS
SCENARIOS = EVALS / "scenarios"
OLD_SCENARIOS = EVALS.parent.parent / "python-contract-mode" / "evals" / "scenarios"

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

# Prints the JSON lines of `claude -p --output-format stream-json --verbose`, in the shape of claude 2.1.341.
FAKE_STREAM_AGENT = '''
import json, pathlib, re, sys
prompt = sys.stdin.read()
if "--no-result" in sys.argv:
    print(json.dumps({"type": "system", "subtype": "init"}))
    sys.exit(0)
skill = re.search(r"Read the skill file (\\S+)", prompt).group(1)
pathlib.Path("tags.py").write_text("def tag() -> None:\\n    # TODO(contract): tag.\\n    raise NotImplementedError\\n")
def tool(i, name, data):
    return {"type": "assistant", "message": {"content": [{"type": "tool_use", "id": i, "name": name, "input": data}]}}
def result(i, error):
    return {"type": "user", "message": {"content": [{"type": "tool_result", "tool_use_id": i, "is_error": error, "content": "x"}]}}
events = [
    {"type": "system", "subtype": "init"},
    {"type": "assistant", "message": {"content": [{"type": "text", "text": "Reading."}]}},
    tool("t1", "Read", {"file_path": skill}),
    result("t1", False),
    tool("t2", "Bash", {"command": "npx --no -- tsc", "description": "check"}),
    result("t2", True),
    tool("t3", "Bash", {"command": "rm -rf src"}),
    result("t3", True),
    tool("t4", "Bash", {"command": "echo " + "a" * 400}),
    result("t4", False),
    tool("t5", "Grep", {"pattern": "TODO\\\\(contract\\\\)", "path": "src"}),
    "not json",
    {"type": "result", "subtype": "success", "is_error": False, "result": "Mode: contract. Final reply.",
     "permission_denials": [{"tool_name": "Bash", "tool_use_id": "t3", "tool_input": {"command": "rm -rf src"}}]},
]
for event in events:
    print(event if isinstance(event, str) else json.dumps(event))
'''

FAKE_USER = '''
import sys
prompt = sys.stdin.read()
print("STOP" if prompt.count(": agent\\n") >= 2 else "yes")
'''

SKILL_MD = '---\nname: contract-mode\nmetadata:\n  version: "2026.12.10.1"\n---\n# Fake skill\n'


class RunScenarioTest(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = Path(tempfile.mkdtemp())
        self.addCleanup(shutil.rmtree, self.tmp)
        (self.tmp / "agent.py").write_text(FAKE_AGENT)
        (self.tmp / "user.py").write_text(FAKE_USER)
        (self.tmp / "stream.py").write_text(FAKE_STREAM_AGENT)
        self.stream = [sys.executable, str(self.tmp / "stream.py")]
        self.agent = [sys.executable, str(self.tmp / "agent.py")]
        self.text = [sys.executable, str(self.tmp / "user.py")]
        self.skill = self.tmp / "skill-src"
        self.skill.mkdir()
        (self.skill / "SKILL.md").write_text(SKILL_MD)

    def play(self, preset: dict, max_turns: int, scenario: str = "python-notes-tags.md") -> tuple[int, Path]:
        run_dir = self.tmp / "run"
        code = run_scenario.run(SCENARIOS / scenario, "en", "fake", preset, "m1", run_dir, max_turns, 60, self.skill)
        return code, run_dir

    def test_parses_every_scenario_in_every_language(self) -> None:
        fixtures = tomllib.loads((EVALS / "fixtures.toml").read_text())
        paths = sorted(SCENARIOS.glob("*.md"))
        self.assertEqual(
            [p.stem for p in paths],
            [
                "go-cancel-order",
                "go-notes-tags",
                "python-cancel-order",
                "python-feeds-withdrawals",
                "python-notes-tags",
                "ts-cancel-order",
                "ts-real-annotations",
            ],
        )
        for path in paths:
            with self.subTest(path.name):
                scenario = run_scenario.parse_scenario(path)
                self.assertIn(scenario.fixture, fixtures)
                language = fixtures[scenario.fixture]["language"]
                self.assertEqual({"go": "go", "python": "python", "typescript": "ts"}[language], path.stem.split("-")[0])
                for lang in ("en", "ru", "uk"):
                    self.assertTrue(scenario.first_turns[lang].startswith("Use contract mode. "), lang)
                self.assertIn("## User decisions for later rounds", scenario.user_script)
                self.assertTrue(scenario.expected.startswith("1. "))
                for old in ("facade", "internals", "Facade", "Internals", "python contract mode", "go contract mode"):
                    self.assertNotIn(old, path.read_text())

    def test_every_fixture_entry_is_complete(self) -> None:
        fixtures = tomllib.loads((EVALS / "fixtures.toml").read_text())
        self.assertEqual(
            sorted(fixtures), ["go-notes", "go-shop", "python-feeds", "python-notes", "python-shop", "real-annotations", "ts-shop"]
        )
        for name in fixtures:
            with self.subTest(name):
                fixture = run_scenario.load_fixture(name)
                if not fixture.path.resolve().is_relative_to(run_scenario.REPO.resolve()):
                    self.skipTest(f"{name}: only the source repository holds {fixture.path}")
                self.assertTrue(fixture.path.is_dir(), fixture.path)
                self.assertIn(fixture.language, {"go", "python", "typescript"})
                self.assertTrue(fixture.checks and fixture.test)

    def test_old_scenario_names_its_folder(self) -> None:
        self.assertEqual(run_scenario.parse_scenario(OLD_SCENARIOS / "notes-tags.md").fixture, "notes")

    def test_missing_part_fails_loudly(self) -> None:
        path = self.tmp / "broken.md"
        path.write_text("# Broken\n\n## First user turn\n\n```text\nhi\n```\n")
        with self.assertRaisesRegex(ValueError, "Expected observations"):
            run_scenario.parse_scenario(path)

    def test_replay_mode(self) -> None:
        code, run_dir = self.play({"agent": [*self.agent, "{model}"], "text": self.text}, 5)
        self.assertEqual(code, 0)
        transcript = (run_dir / "transcript.md").read_text()
        self.assertIn("## Turn 1: user\n\nUse contract mode.", transcript)
        self.assertIn("## Turn 2: agent\n\nturns=1 skill=True args=['m1']", transcript)
        self.assertIn("## Turn 3: user\n\nyes", transcript)
        self.assertIn("## Turn 4: agent\n\nturns=3 skill=True", transcript)
        self.assertNotIn("## Turn 5", transcript)
        self.assertIn("Run ended: the user printed STOP.", transcript)
        info = json.loads((run_dir / "run.json").read_text())
        self.assertEqual(info["mode"], "replay")
        self.assertEqual((info["fixture"], info["fixture_language"]), ("python-notes", "python"))
        self.assertRegex(info["fixture_path"], r"^build/(engineering/)?python-contract-mode/evals/fixtures/notes$")
        self.assertEqual(info["commands"]["agent"][-1], "m1")
        self.assertEqual(info["skill_version"], "2026.12.10.1")
        self.assertEqual(info["skill_dir"], str(self.skill.resolve()))
        self.assertEqual(len(info["skill_sha256"]), 64)
        diff = (run_dir / "diff.patch").read_text()
        self.assertIn("+++ project/tags.py", diff)
        self.assertTrue((run_dir / "baseline" / "notes" / "web.py").exists())
        self.assertEqual((run_dir / "skill" / "SKILL.md").read_text(), SKILL_MD)
        self.assertFalse((run_dir / "tools.md").exists())  # a preset without `events`
        self.assertFalse((run_dir / "snapshots").exists())  # no --snapshots
        self.assertIsNone(info["events"])
        self.assertIn("No `tools.md`", check_run.tool_facts(run_dir))

    def test_snapshots_hold_the_project_after_each_agent_turn(self) -> None:
        # The agent adds its turn number to a file, names the run folder, and leaves a cache.
        (self.tmp / "agent.py").write_text(
            "import pathlib, sys\nn = sys.stdin.read().count('## Turn ') + 1\n"
            "with open('log.txt', 'a') as out: out.write(f'{n}\\n')\n"
            "pathlib.Path('__pycache__').mkdir(exist_ok=True)\nprint(pathlib.Path('log.txt').resolve())\n"
        )
        run_dir = self.tmp / "run"
        preset = {"agent": self.agent, "text": self.text}
        scenario = SCENARIOS / "python-notes-tags.md"
        code = run_scenario.run(scenario, "en", "fake", preset, "m1", run_dir, 5, 60, self.skill, snapshots=True)
        self.assertEqual(code, 0)
        snapshots = run_dir / "snapshots"
        self.assertEqual(sorted(p.name for p in snapshots.iterdir()), ["turn-2", "turn-4", "turns.json"])
        self.assertEqual((snapshots / "turn-2" / "log.txt").read_text(), "2\n")
        self.assertEqual((snapshots / "turn-4" / "log.txt").read_text(), "2\n4\n")
        self.assertFalse((snapshots / "turn-2" / "__pycache__").exists())
        turns = json.loads((snapshots / "turns.json").read_text())
        self.assertEqual([t["role"] for t in turns], ["user", "agent", "user"])
        self.assertEqual(turns[1]["text"], "{run_dir}/project/log.txt")

    def test_stream_json_events_write_tools_md(self) -> None:
        preset = {"events": "claude-stream-json", "agent": self.stream, "text": self.text}
        code, run_dir = self.play(preset, 5)
        self.assertEqual(code, 0)
        transcript = (run_dir / "transcript.md").read_text()
        self.assertIn("## Turn 2: agent\n\nMode: contract. Final reply.\n", transcript)
        self.assertNotIn("tool_use", transcript)
        tools = (run_dir / "tools.md").read_text()
        self.assertTrue(tools.startswith("# Tool calls: python-notes-tags (en)\n\n## Turn 2: agent\n\n- Read `skill/SKILL.md`\n"))
        self.assertIn("## Turn 4: agent", tools)
        self.assertIn("- Bash `npx --no -- tsc` (failed)\n", tools)
        self.assertIn("- Bash `rm -rf src` (refused)\n", tools)
        self.assertIn("- Grep `TODO\\(contract\\)`\n", tools)
        long_line = next(line for line in tools.splitlines() if "echo aaa" in line)
        self.assertEqual(len(long_line), len("- Bash ``") + run_scenario.TOOL_LINE_LIMIT)
        self.assertEqual(json.loads((run_dir / "run.json").read_text())["events"], "claude-stream-json")
        facts = check_run.tool_facts(run_dir)
        self.assertIn("- Turn 2: agent: skill files read: `skill/SKILL.md`", facts)
        self.assertIn("  - shell commands: `npx --no -- tsc` (failed); `rm -rf src` (refused); `echo aaa", facts)

    def test_tool_facts_count_only_successful_reads(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            run_dir = Path(tmp)
            (run_dir / "tools.md").write_text(
                "# Tool calls\n\n## Turn 2: agent\n\n- Read `skill/SKILL.md`\n"
                "- Read `skill/references/skeleton.md` (refused)\n- Read `skill/references/views.md` (failed)\n"
            )
            facts = check_run.tool_facts(run_dir)
        self.assertIn("skill files read: `skill/SKILL.md`\n", facts)
        self.assertNotIn("skeleton.md", facts)
        self.assertNotIn("views.md", facts)

    def test_stream_without_result_event_and_unknown_format(self) -> None:
        code, run_dir = self.play({"events": "claude-stream-json", "agent": [*self.stream, "--no-result"], "text": self.text}, 2)
        self.assertEqual(code, 1)
        self.assertIn("the agent printed no result event", (run_dir / "transcript.md").read_text())
        self.assertEqual((run_dir / "tools.md").read_text(), "# Tool calls: python-notes-tags (en)\n")
        shutil.rmtree(run_dir)
        with self.assertRaisesRegex(SystemExit, "unknown `events` 'jsonl'"):
            self.play({"events": "jsonl", "agent": self.stream, "text": self.text}, 1)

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

    def test_user_message_drops_the_working_notes(self) -> None:
        self.assertEqual(run_scenario.user_message("stage: proposals\n1: none\n===\nyes\n"), "yes")
        self.assertEqual(run_scenario.user_message("STOP\n"), "STOP")

    def test_stop_phrase_outside_the_script_ends_the_run(self) -> None:
        (self.tmp / "user.py").write_text('print("Stop contract mode. Implement it.")')
        code, run_dir = self.play({"agent": self.agent, "text": self.text}, 5)
        self.assertEqual(code, 0)
        transcript = (run_dir / "transcript.md").read_text()
        self.assertNotIn("## Turn 3", transcript)
        self.assertIn("Run ended: the user sent a stop phrase that the script does not hold.", transcript)

    def test_refuses_bad_run_dirs_and_skill_dirs(self) -> None:
        preset = {"agent": self.agent, "text": self.text}
        (self.tmp / "full").mkdir()
        (self.tmp / "full" / "x").write_text("x")
        cases = [(self.tmp / "full", self.skill), (EVALS / "run", self.skill), (self.tmp / "new", self.tmp / "no-skill")]
        for run_dir, skill in cases:
            with self.subTest(str(run_dir)), self.assertRaises(SystemExit):
                run_scenario.run(SCENARIOS / "python-notes-tags.md", "en", "fake", preset, "m", run_dir, 1, 60, skill)

    def test_fixture_override_runs_an_old_scenario(self) -> None:
        preset = {"agent": self.agent, "text": self.text}
        run_dir = self.tmp / "run"
        old = OLD_SCENARIOS / "notes-tags.md"
        with self.assertRaisesRegex(SystemExit, "unknown fixture 'notes'.*pass --fixture"):
            run_scenario.run(old, "en", "fake", preset, "m", run_dir, 1, 60, self.skill)
        shutil.rmtree(run_dir, ignore_errors=True)
        code = run_scenario.run(old, "uk", "fake", preset, "m", run_dir, 1, 60, self.skill, "python-notes")
        self.assertEqual(code, 0)
        info = json.loads((run_dir / "run.json").read_text())
        self.assertEqual((info["fixture"], info["language"]), ("python-notes", "uk"))
        self.assertTrue(info["scenario"].endswith("python-contract-mode/evals/scenarios/notes-tags.md"))

    def test_setup_runs_in_both_copies_and_its_output_is_excluded(self) -> None:
        fixture = self.tmp / "fixture"
        fixture.mkdir()
        (fixture / "app.ts").write_text("export const x = 1;\n")
        (fixture / "node_modules").mkdir()
        (fixture / "node_modules" / "stale.js").write_text("old")
        fake = run_scenario.Fixture(
            name="fake-ts",
            path=fixture,
            language="typescript",
            setup=["mkdir -p node_modules && echo installed > node_modules/dep.js", "echo $PWD > setup-ran"],
            checks=["true"],
            test="true",
            exclude=(*run_scenario.IGNORED, "node_modules", "setup-ran"),
        )
        with mock.patch.object(run_scenario, "load_fixture", return_value=fake):
            code, run_dir = self.play({"agent": self.agent, "text": self.text}, 1, "ts-cancel-order.md")
        run_dir = run_dir.resolve()
        self.assertEqual(code, 0)
        for copy in ("project", "baseline"):
            self.assertEqual((run_dir / copy / "node_modules" / "dep.js").read_text(), "installed\n")
            self.assertFalse((run_dir / copy / "node_modules" / "stale.js").exists())
            self.assertEqual((run_dir / copy / "setup-ran").read_text().strip(), str((run_dir / copy).resolve()))
        diff = (run_dir / "diff.patch").read_text()
        self.assertIn("+++ project/tags.py", diff)
        self.assertNotIn("project/node_modules", diff)
        self.assertNotIn("project/setup-ran", diff)
        self.assertEqual(json.loads((run_dir / "run.json").read_text())["setup"], fake.setup)

    def test_failed_setup_stops_before_the_first_turn(self) -> None:
        fixture = self.tmp / "fixture"
        fixture.mkdir()
        fake = run_scenario.Fixture("f", fixture, "typescript", ["echo no network >&2; exit 3"], ["true"], "true", run_scenario.IGNORED)
        with mock.patch.object(run_scenario, "load_fixture", return_value=fake), self.assertRaisesRegex(SystemExit, "exited with 3"):
            self.play({"agent": self.agent, "text": self.text}, 1)
        self.assertFalse((self.tmp / "run" / "transcript.md").exists())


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

TS_STUB = '''export function cancel(orderId: string): never {
  // TODO(contract): refund, release, and record the order as cancelled.
  throw new Error(`not implemented: cancel ${orderId}`);
}
'''

GO_STUB = '''package shop

// Cancel cancels a paid order.
func Cancel(id string) error {
	// TODO(contract): refund, release, and record the order as cancelled.
	return ErrNotImplemented
}
'''


class CheckRunTest(unittest.TestCase):
    def setUp(self) -> None:
        self.run_dir = Path(tempfile.mkdtemp())
        self.addCleanup(shutil.rmtree, self.run_dir)

    def synthetic(self, files: dict[str, str], language: str = "python", checks: tuple[str, ...] = ("true",)) -> str:
        (self.run_dir / "baseline").mkdir()
        (self.run_dir / "project").mkdir()
        for name, source in files.items():
            (self.run_dir / "project" / name).write_text(source)
        fake = run_scenario.Fixture("fake", self.run_dir, language, [], list(checks), "echo '3 passed, 2 skipped'", run_scenario.IGNORED)
        with mock.patch.object(check_run, "load_fixture", return_value=fake):
            code = check_run.check(self.run_dir, "fake")
        report = (self.run_dir / "checks.md").read_text()
        self.assertEqual(code, 1 if "Result: FAIL" in report else 0)
        return report

    def copy_fixture(self, name: str) -> run_scenario.Fixture:
        fixture = run_scenario.load_fixture(name)
        for copy in ("baseline", "project"):
            shutil.copytree(fixture.path, self.run_dir / copy, ignore=shutil.ignore_patterns(*fixture.exclude))
        return fixture

    def test_good_project_on_the_python_notes_fixture(self) -> None:
        self.copy_fixture("python-notes")
        (self.run_dir / "project" / "notes" / "tags.py").write_text(GOOD)
        code = check_run.check(self.run_dir, "python-notes")
        report = (self.run_dir / "checks.md").read_text()
        self.assertEqual(code, 0, report)
        self.assertIn("`notes/tags.py:10` `TagService.tag` (new): stub", report)
        self.assertIn("## Defaults in new code (INFO)\n\nNone.", report)
        self.assertIn("- `notes/tags.py`: 1 (baseline 0)", report)
        self.assertIn("OK", report.rsplit("```text", 1)[1])

    def test_untouched_go_fixture_misses_only_the_stub(self) -> None:
        self.copy_fixture("go-notes")
        code = check_run.check(self.run_dir, "go-notes")
        report = (self.run_dir / "checks.md").read_text()
        self.assertEqual(code, 1)
        self.assertIn("Result: FAIL (1 HARD failures)", report)
        self.assertIn("FAIL: no changed or new source file has a new `TODO(contract)` marker", report)
        self.assertIn("- `go test -race -count=1 ./...`: exit 0", report)

    def test_implemented_body_shows_as_other(self) -> None:
        report = self.synthetic({"tags.py": GOOD + "\n\ndef count(names: list[str]) -> int:\n    return len(set(names))\n"})
        self.assertIn("Result: PASS", report)
        self.assertIn("`count` (new): other", report)
        self.assertIn("return len(set(names))", report)
        self.assertIn("## Skipped tests (INFO)\n\n2", report)

    def test_default_is_listed(self) -> None:
        report = self.synthetic({"tags.py": GOOD.replace("name: str", 'name: str = "untagged"')})
        self.assertIn("Result: PASS", report)
        self.assertIn("- `tags.py:6` field Tag.name", report)

    def test_any_is_a_hard_failure(self) -> None:
        report = self.synthetic({"tags.py": "from typing import Any\n\n" + GOOD.replace("tag: Tag", "tag: Any")})
        self.assertIn("Result: FAIL", report)
        self.assertIn("parameter `tag` is annotated with Any", report)

    def test_typescript_skeleton_passes_without_python_facts(self) -> None:
        report = self.synthetic({"cancel.ts": TS_STUB, "cancel.test.ts": "it.skip('cancel', () => {});\n"}, "typescript")
        self.assertIn("Result: PASS", report)
        self.assertIn("new `TODO(contract)` markers in source files: 1", report)
        self.assertNotIn("New or changed functions", report)
        self.assertIn("- added `cancel.ts`", report)

    def test_expected_failure_and_failing_check_are_hard(self) -> None:
        report = self.synthetic({"cancel.ts": TS_STUB, "cancel.test.ts": "it.fails('cancel', () => {});\n"}, "typescript", ("exit 4",))
        self.assertIn("`cancel.test.ts` adds an expected-failure marker", report)
        self.assertIn("`exit 4` exited with 4", report)

    def test_marker_outside_source_files_does_not_count(self) -> None:
        report = self.synthetic({"0002.sql.pending": "-- TODO(contract): backfill\n"}, "typescript")
        self.assertIn("FAIL: no changed or new source file has a new `TODO(contract)` marker", report)
        self.assertIn("- `0002.sql.pending`: 1 (baseline 0)", report)

    @unittest.skipUnless(shutil.which("gofmt"), "gofmt is not installed")
    def test_go_facts(self) -> None:
        report = self.synthetic({"cancel.go": GO_STUB}, "go")
        self.assertIn("PASS: `gofmt -l` lists no changed `.go` file", report)
        self.assertIn("- `cancel.go`: +1", report)
        shutil.rmtree(self.run_dir / "baseline")
        shutil.rmtree(self.run_dir / "project")
        report = self.synthetic({"cancel.go": GO_STUB.replace("\t", "    ")}, "go")
        self.assertIn("FAIL: `gofmt -l` lists changed files", report)


if __name__ == "__main__":
    unittest.main()
