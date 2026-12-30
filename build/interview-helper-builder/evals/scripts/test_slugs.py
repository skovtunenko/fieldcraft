#!/usr/bin/env -S uv run --script
# /// script
# requires-python = ">=3.9"
# dependencies = []
# ///
import json
import re
import subprocess
import unittest

from test_background import SKILL, spec
from generate_interview_helper import QUESTION_REF, slug, validate_spec

TEMPLATE = (SKILL / "assets" / "interview-helper-template.html").read_text(encoding="utf-8")
JS = re.search(r"^function simpleSlug\(.*$", TEMPLATE, re.M)[0]
JS_QUESTION_REF = re.search(r"QREF=(/.+?/),", TEMPLATE)[1]
OLD = lambda v: re.sub(r"^-|-$", "", re.sub(r"[^a-z0-9]+", "-", str(v or "interview").lower())) or "interview"

ENGLISH = ["Owns the rollback decision", "Names a metric, e.g. p99 < 200ms", "Blames the team; no 'I' statements",
           "Why?", "Uses 3 retries & backoff", "  Leading and trailing  ", "A--B__C", "", "---"]
MIXED = ENGLISH + ["Почему так?", "Что бы вы изменили?", "ПОЧЕМУ ТАК", "café", "café", "日本語のテキスト", "中文 测试",
                   "🔥 only emoji 🔥", "🔥", "Ünïcödé 123", "ǅ", "İstanbul", "ΟΔΥΣΣΕΥΣ", "हिन्दी पाठ", "x²y", "٣٤٥"]


def with_signals(kind, texts):
    value = spec()
    q = value["sections"][0]["questions"][0]
    if kind == "followups":
        q["followups"] = texts
    else:
        q[kind] = texts + [f"Other {i}" for i in range(8 - len(texts))]
    return value


class SlugTests(unittest.TestCase):
    def test_ascii_keys_match_the_old_regex(self):
        for text in ENGLISH:
            self.assertEqual(slug(text), OLD(text), text)

    def test_non_latin_texts_get_distinct_slugs(self):
        self.assertNotEqual(slug("Почему так?"), slug("Что бы вы изменили?"))
        self.assertNotIn(slug("日本語のテキスト"), ("interview", ""))

    def test_collisions_are_rejected_per_question(self):
        cases = {"followups": ["Why?", "Why!"], "positives": ["Clear owner", "clear  owner!"],
                 "negatives": ["Blames others", "Blames others?"]}
        for kind, texts in cases.items():
            value = with_signals(kind, texts)
            if kind == "negatives":
                value["sections"][0]["questions"][0]["negatives"] = texts + [f"Other {i}" for i in range(4)]
            with self.subTest(kind=kind), self.assertRaises(SystemExit) as ctx:
                validate_spec(value)
            msg = str(ctx.exception)
            self.assertIn("q1", msg)
            self.assertIn(texts[0], msg)
            self.assertIn(texts[1], msg)
        validate_spec(with_signals("followups", ["Почему так?", "Что бы вы изменили?"]))

    def test_js_and_python_agree(self):
        script = JS + ";console.log(JSON.stringify(" + json.dumps(MIXED) + ".map(simpleSlug)))"
        out = subprocess.run(["node", "-e", script], capture_output=True, text=True, check=True).stdout
        for text, js in zip(MIXED, json.loads(out)):
            self.assertEqual(slug(text), js, repr(text))

    def test_js_and_python_read_the_same_question_index_from_an_ask(self):
        asks = ["How did it end? → 1.1", "→2.10", "A → 1.1 then → 2.1", "Why → 1.1?", "→ 1.1  ", "→ 1.1\n", "→ q one", "No arrow 1.1", "→", ""]
        script = f"const QREF={JS_QUESTION_REF};console.log(JSON.stringify({json.dumps(asks)}.map(a=>a.match(QREF)?.[1]??null)))"
        out = subprocess.run(["node", "-e", script], capture_output=True, text=True, check=True).stdout
        for ask, js in zip(asks, json.loads(out)):
            ref = QUESTION_REF.search(ask)
            self.assertEqual(ref and ref.group(1), js, repr(ask))
        self.assertEqual(json.loads(out)[:3], ["1.1", "2.10", "2.1"])


if __name__ == "__main__":
    unittest.main()
