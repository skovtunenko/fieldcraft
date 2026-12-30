#!/usr/bin/env -S uv run --script
# /// script
# requires-python = ">=3.10"
# dependencies = []
# ///

import json
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

SKILL_MD_IN_PUBLIC_OR_PRIVATE_LAYOUT = "skills/**/auditing-skill-best-practices/SKILL.md"
ROOT = next(p for p in Path(__file__).resolve().parents if (p / "skills").is_dir())
SKILL = next(ROOT.glob(SKILL_MD_IN_PUBLIC_OR_PRIVATE_LAYOUT)).parent
SCRIPTS = SKILL / "scripts"
sys.dont_write_bytecode = True
sys.path.insert(0, str(SCRIPTS))
import stale_scope  # noqa: E402

SAMPLE = Path(__file__).resolve().parents[1] / "fixtures/review/findings-violating.json"


class ScopeTest(unittest.TestCase):
    def test_audited_worktree_to_card(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory).resolve()
            target = root / "target"
            target.mkdir()

            def git(*args):
                return subprocess.run(["git", *args], cwd=root, check=True, capture_output=True)

            def write(name, text):
                path = target / name
                path.parent.mkdir(parents=True, exist_ok=True)
                path.write_text(text)

            def cli(script, *args):
                return subprocess.run(["uv", "run", "--quiet", "--script", str(SCRIPTS / script), *map(str, args)],
                                      env={**os.environ, "TMPDIR": str(root)}, capture_output=True, text=True, check=True)

            git("init", "-b", "main")
            write("SKILL.md", "Run scripts\\fill_form.py.\n")
            write("references/basics.md", "Initial\n")
            write("references/doc2.md", "Unchanged\n")
            write("scripts/fill_form.py", "# Not executed\n")
            write("scripts/unused_helper.py", "# Unchanged\n")
            write("old.md", "Renamed content\n" * 10)
            write("deleted.md", "Remove me\n")
            git("add", "target")
            git("-c", "user.name=Test", "-c", "user.email=test@example.org", "commit", "-m", "fixture")
            write("references/basics.md", "Already dirty at audit\n")
            write("untracked.md", "Already untracked at audit\n")
            data = json.loads(SAMPLE.read_text())
            data["target"] = str(target)
            data["rules"][0]["evidence"] = "scripts/fill_form.py:1"
            data["rules"][1]["evidence"] = "A quote without a file"
            data["rules"][2]["evidence"] = "references/doc2.md:1"
            findings = root / "prior.json"
            findings.write_text(json.dumps(data))
            stdout = json.loads(cli("render_report.py", findings).stdout)
            self.assertEqual(set(stdout), {"counts", "findings", "report"})
            self.assertEqual(json.loads(findings.read_text()), data)
            self.assertTrue(findings.with_suffix(".scope.json").is_file())
            self.assertEqual(json.loads(cli("stale_scope.py", target, findings).stdout)["read"], [])

            write("SKILL.md", "Run scripts/fill_form.py.\n")
            write("references/basics.md", "Already dirty at audit\nSee [missing](missing-notes.md).\n")
            write("added.md", "New\n")
            (target / "deleted.md").unlink()
            (target / "old.md").rename(target / "new.md")
            staged, unstaged = "SKILL.md", "references/basics.md"
            git("add", f"target/{staged}")
            result = cli("stale_scope.py", target, findings)
            self.assertEqual(result.stderr, "")
            self.assertEqual(len(result.stdout.splitlines()), 1)
            card = json.loads(result.stdout)
            self.assertEqual(card["changed"], [staged, unstaged])
            self.assertEqual(card["added"], ["added.md"])
            self.assertEqual(card["deleted"], ["deleted.md"])
            self.assertEqual(card["renamed"], [{"from": "old.md", "to": "new.md"}])
            self.assertIn("scripts/fill_form.py", card["cited"])
            self.assertIn("references/missing-notes.md", card["cited"])
            self.assertIn(data["rules"][0]["id"], card["rules"])
            self.assertNotIn(data["rules"][1]["id"], card["rules"])
            self.assertNotIn(data["rules"][2]["id"], card["rules"])
            self.assertEqual(card["read"], ["SKILL.md", "added.md", "new.md", "references/basics.md", "scripts/fill_form.py"])
            saved = findings.with_suffix(".scope.json").read_bytes()
            cli("render_report.py", findings)
            self.assertEqual(findings.with_suffix(".scope.json").read_bytes(), saved)
            self.assertEqual(json.loads(cli("stale_scope.py", target, root / "absent.json").stdout)["fallback"], "full")
            findings.with_suffix(".scope.json").unlink()
            self.assertEqual(json.loads(cli("stale_scope.py", target, findings).stdout)["fallback"], "full")

    def test_a_cited_file_name_with_a_space_is_found_whole(self):
        self.assertIn("field notes.md", stale_scope.cited_paths("field notes.md:1", "", {"field notes.md"}))

    def test_a_citation_added_to_a_file_whose_name_git_quotes_resolves_beside_that_file(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory).resolve()
            subprocess.run(["git", "init", "--quiet", str(root)], check=True)
            quoted_by_git = root / "target" / "références" / 'field "notes".md'
            quoted_by_git.parent.mkdir(parents=True)
            quoted_by_git.write_text("Old\n")
            findings = root / "prior.json"
            findings.write_text(json.dumps({"target": str(root / "target"), "rules": []}))
            stale_scope.save_baseline(root / "target", findings)
            quoted_by_git.write_text("See missing.md\n")
            self.assertEqual(stale_scope.card(root / "target", findings)["cited"], ["références/missing.md"])


if __name__ == "__main__":
    unittest.main()
