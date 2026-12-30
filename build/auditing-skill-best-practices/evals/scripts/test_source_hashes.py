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
import threading
import unittest
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from unittest import mock

SKILL_MD_IN_PUBLIC_OR_PRIVATE_LAYOUT = "skills/**/auditing-skill-best-practices/SKILL.md"
ROOT = next(p for p in Path(__file__).resolve().parents if (p / "skills").is_dir())
SKILL = next(ROOT.glob(SKILL_MD_IN_PUBLIC_OR_PRIVATE_LAYOUT)).parent
SCRIPT = SKILL / "scripts/source_hashes.py"
sys.dont_write_bytecode = True
sys.path.insert(0, str(SCRIPT.parent))
import source_hashes  # noqa: E402

HEAD = "Intro\n\n| File | URL | Mode | sha256 |\n| --- | --- | --- | --- |\n"
ZERO = "0" * 64


def cli(*args):
    return subprocess.run(["uv", "run", "--quiet", "--script", str(SCRIPT), *map(str, args)],
                          capture_output=True, text=True)


class SourceHashesTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.dir = Path(self.tmp.name)
        self.files = self.dir / "files"
        self.files.mkdir()
        self.table = self.dir / "table.md"
        (self.files / "a.md").write_text("# Article\n")
        (self.files / "page.html").write_text(
            "<html><script>var n=1</script><article id='h_1'><p>Skill  name</p></article></html>")
        (self.files / "raw.html").write_text("<html>whatever</html>")
        self.table.write_text(
            HEAD
            + f"| `a.md` | <https://example.com/a.md> | bytes | {ZERO} |\n"
            + f"| `page.html` | <https://example.com/page> | text | {ZERO} |\n"
            + "| `raw.html` | <https://example.com/raw> | none | — |\n")
        with_live_hashes = cli(self.files, "--offline", "--print-table", "--table", self.table)
        self.assertEqual(with_live_hashes.returncode, 0, with_live_hashes.stderr)
        self.table.write_text("Intro\n\n" + with_live_hashes.stdout)

    def tearDown(self):
        self.tmp.cleanup()

    def run_json(self):
        done = cli(self.files, "--offline", "--table", self.table)
        self.assertEqual(done.returncode, 0, done.stderr)
        return json.loads(done.stdout)

    def test_round_trip_is_unchanged(self):
        out = self.run_json()
        self.assertTrue(out["all_unchanged"])
        self.assertEqual(out["unchanged"], ["a.md", "page.html"])
        self.assertEqual([s["status"] for s in out["sources"]], ["unchanged", "unchanged", "fetched"])

    def test_changed_bytes(self):
        (self.files / "a.md").write_text("# Article\n\nNew rule.\n")
        out = self.run_json()
        self.assertFalse(out["all_unchanged"])
        self.assertEqual(out["changed"], ["a.md"])

    def test_text_mode_ignores_markup_but_not_text_or_ids(self):
        (self.files / "page.html").write_text(
            "<html><script>var n=2</script><div class='x'><article id='h_1'>\n<p class='y'>Skill name</p>"
            "</article></div></html>")
        self.assertTrue(self.run_json()["all_unchanged"])
        (self.files / "page.html").write_text("<article id='h_1'><p>Skill title</p></article>")
        self.assertEqual(self.run_json()["changed"], ["page.html"])
        (self.files / "page.html").write_text("<article id='h_2'><p>Skill name</p></article>")
        self.assertEqual(self.run_json()["changed"], ["page.html"])

    def test_missing_or_empty_file_is_unreachable_never_unchanged(self):
        (self.files / "a.md").unlink()
        (self.files / "page.html").write_text("  \n")
        out = self.run_json()
        self.assertFalse(out["all_unchanged"])
        self.assertEqual(out["unreachable"], ["a.md", "page.html"])
        self.assertTrue(all(s["error"] for s in out["sources"] if s["status"] == "unreachable"))
        with_unreadable_rows = cli(self.files, "--offline", "--print-table", "--table", self.table)
        self.assertEqual("Intro\n\n" + with_unreadable_rows.stdout, self.table.read_text())

    def test_bad_input_exits_2(self):
        for text in ("no table here\n",
                     HEAD,
                     HEAD + "| `a.md` | <http://example.com/a.md> | bytes | " + ZERO + " |\n",
                     HEAD + "| `../a.md` | <https://example.com/a.md> | bytes | " + ZERO + " |\n",
                     HEAD + "| `a.md` | <https://example.com/a.md> | bytes | abc |\n",
                     HEAD + "| `a.md` | <https://example.com/a.md> | none | " + ZERO + " |\n",
                     HEAD + "| `a.md` | <https://example.com/a.md> | md5 | " + ZERO + " |\n"):
            self.table.write_text(text)
            done = cli(self.files, "--offline", "--table", self.table)
            self.assertEqual(done.returncode, 2, text)
            self.assertIn("source_hashes:", done.stderr)
        self.assertEqual(cli().returncode, 2)
        self.assertEqual(cli(self.files, "--bogus").returncode, 2)

    def test_shipped_table_parses_and_names_the_article_first(self):
        done = cli(self.dir / "empty", "--offline")
        self.assertEqual(done.returncode, 0, done.stderr)
        out = json.loads(done.stdout)
        self.assertFalse(out["all_unchanged"])
        self.assertEqual(out["sources"][0]["file"], "best-practices.md")
        self.assertEqual(len(out["unreachable"]), len(out["sources"]))
        names_in_refresh_md = ("best-practices.html", "claude-code-skills.md")
        for name in names_in_refresh_md:
            self.assertIn(name, [s["file"] for s in out["sources"]])


BODY = b"# Article\n" * 100


class Source(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    truncated_answers_left = 0

    def log_message(self, *args):
        pass

    def do_GET(self):
        truncated = Source.truncated_answers_left > 0
        Source.truncated_answers_left -= truncated
        sent = BODY[:len(BODY) // 2] if truncated else BODY
        self.send_response(200)
        if self.path == "/chunked":
            self.send_header("Transfer-Encoding", "chunked")
            self.end_headers()
            self.wfile.write(b"%x\r\n%s\r\n" % (len(sent), sent) + (b"" if truncated else b"0\r\n\r\n"))
        else:
            self.send_header("Content-Length", str(len(BODY)))
            self.end_headers()
            self.wfile.write(sent)
        self.close_connection = True


class FetchTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.server = ThreadingHTTPServer(("127.0.0.1", 0), Source)
        cls.url = f"http://127.0.0.1:{cls.server.server_port}"
        threading.Thread(target=cls.server.serve_forever, kwargs={"poll_interval": 0.01}, daemon=True).start()

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()
        cls.server.server_close()

    def setUp(self):
        Source.truncated_answers_left = 0
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.bin = Path(temp.name)
        path = mock.patch.dict(os.environ, {"PATH": str(self.bin), "NO_PROXY": "127.0.0.1", "no_proxy": "127.0.0.1"})
        self.path_with_system_curl = os.environ["PATH"]
        path.start()
        self.addCleanup(path.stop)

    def fetch_with_curl_only(self):
        with mock.patch.dict(os.environ, {"PATH": self.path_with_system_curl}), \
                mock.patch.object(source_hashes.urllib.request, "urlopen", side_effect=OSError("curl gave no body")):
            return source_hashes.fetch(self.url)

    def test_curl_answers_first(self):
        self.assertEqual(self.fetch_with_curl_only(), BODY)

    def test_urllib_answers_when_curl_is_absent_or_fails(self):
        self.assertEqual(source_hashes.fetch(self.url), BODY)
        failing_curl = self.bin / "curl"
        failing_curl.write_text('#!/bin/sh\necho partial\nfor word; do\n[ "$option" = -o ] && echo partial >"$word"\n'
                                'option=$word\ndone\nexit 18\n')
        failing_curl.chmod(0o755)
        self.assertEqual(source_hashes.fetch(self.url), BODY)

    def test_curl_retry_replaces_a_truncated_body(self):
        Source.truncated_answers_left = 1
        self.assertEqual(self.fetch_with_curl_only(), BODY)
        self.assertEqual(Source.truncated_answers_left, 0)

    def test_urllib_reports_a_truncated_body_and_never_returns_it(self):
        for path in ("/", "/chunked"):
            with self.subTest(path=path):
                self.assertEqual(source_hashes.fetch(self.url + path), BODY)
                Source.truncated_answers_left = 3
                with self.assertRaisesRegex(RuntimeError, "IncompleteRead"):
                    source_hashes.fetch(self.url + path)


if __name__ == "__main__":
    unittest.main()
