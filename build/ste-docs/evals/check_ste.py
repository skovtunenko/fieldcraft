#!/usr/bin/env -S uv run --script
# /// script
# requires-python = ">=3.11"
# ///
"""Check the countable STE rules of ste-docs on a Markdown document.

Usage: check_ste.py DOC.md...   (exit 1 on any violation)
       check_ste.py --self-test
Limits: 20 words per sentence in numbered steps, 25 elsewhere (20 in a Russian document);
6 sentences per paragraph; no claim of compliance with a standard.
Prints sentence statistics so a with-skill run can be compared to a baseline.
"""

import re
import sys
from typing import Literal

Kind = Literal["step", "bullet", "paragraph"]
STEP = re.compile(r"^\s*\d+[.)]\s+")
BULLET = re.compile(r"^\s*[-*+]\s+")
COMPLIANCE = re.compile(r"STE[- ]compliant|compliant with (ASD-)?STE|(соответств|відповіда)\w* (требованиям |вимогам )?(ASD-)?(STE|УТР|ГОСТ Р 58049)", re.I)
RUSSIAN_NOT_UKRAINIAN = re.compile(r"[ыэъё]", re.I)
ABBREVIATIONS_INSIDE_A_SENTENCE = ("e.g.", "i.e.", "vs.", "cf.", "approx.", "т. е.", "т.е.", "т. к.", "т.к.", "напр.")
INSIDE_A_TWO_PART_RUSSIAN_ABBREVIATION = r"(?<!\bт\.(?=\s\w\.))"
SENTENCE_END = re.compile(r"(?<=[.!?])" + "".join(rf"(?<!\b{re.escape(a)})" for a in ABBREVIATIONS_INSIDE_A_SENTENCE) + INSIDE_A_TWO_PART_RUSSIAN_ABBREVIATION + r"\s+", re.I)


def blocks(text: str) -> list[tuple[Kind, str]]:
    text = re.sub(r"\A---\n.*?\n---\n", "", text, flags=re.S)
    text = re.sub(r"^(```|~~~).*?^\1", "", text, flags=re.S | re.M)
    text = re.sub(r"`[^`]*`", "CODE", text)
    result: list[tuple[Kind, str]] = []
    paragraph: list[str] = []

    def flush() -> None:
        if paragraph:
            result.append(("paragraph", " ".join(paragraph)))
            paragraph.clear()

    for line in text.splitlines():
        stripped = line.strip()
        if not stripped or stripped.startswith(("#", "|", ">", "<!--")):
            flush()
        elif STEP.match(line):
            flush()
            item = STEP.sub("", line)
            opens_with_the_bold_label_of_an_option = item.startswith("**")
            result.append(("bullet" if opens_with_the_bold_label_of_an_option else "step", item))
        elif BULLET.match(line):
            flush()
            result.append(("bullet", BULLET.sub("", line)))
        elif result and result[-1][0] != "paragraph" and not paragraph and line.startswith(" "):
            kind, item_so_far = result.pop()
            result.append((kind, f"{item_so_far} {stripped}"))
        else:
            paragraph.append(stripped)
    flush()
    return result


def check(text: str) -> tuple[list[str], dict]:
    errors: list[str] = []
    lengths: list[int] = []
    prose = blocks(text)
    russian = any(RUSSIAN_NOT_UKRAINIAN.search(block) for _, block in prose)
    for kind, block in prose:
        sentences = [s for s in SENTENCE_END.split(block) if s.strip()]
        for sentence in sentences:
            is_question = sentence.endswith("?")
            limit = 20 if russian or (kind == "step" and not is_question) else 25
            words = len(sentence.split())
            lengths.append(words)
            if words > limit:
                errors.append(f"{kind} sentence has {words} words (max {limit}): {sentence[:70]}…")
        if kind == "paragraph" and len(sentences) > 6:
            errors.append(f"paragraph has {len(sentences)} sentences (max 6): {block[:70]}…")
    if COMPLIANCE.search(text):
        errors.append("claims compliance with a standard; the skill allows only 'STE style'")
    stats = {
        "sentences": len(lengths),
        "max_words": max(lengths, default=0),
        "mean_words": round(sum(lengths) / len(lengths), 1) if lengths else 0,
    }
    return errors, stats


def self_test() -> None:
    good = "---\ntitle: x\n---\n# ADR\n\nThe cache stores results. It uses Redis.\n\n1. Stop the service.\n2. Start the service.\n\n```text\n" + "word " * 40 + "\n```\n"
    errors, stats = check(good)
    assert errors == [] and stats["sentences"] == 4, (errors, stats)
    long_step = "1. " + "word " * 21 + "end."
    assert "step sentence has 22" in check(long_step)[0][0]
    assert check("1. **Buy a service.** " + "word " * 20 + "end.")[0] == [], "labelled option, 25-word limit"
    assert check("1. " + "word " * 21 + "end?")[0] == [], "numbered question, 25-word limit"
    long_desc = "- " + "word " * 25 + "end."
    assert "bullet sentence has 26" in check(long_desc)[0][0]
    assert check("- " + "word " * 24 + "end.")[0] == []
    seven = " ".join(["One short sentence."] * 7)
    assert "7 sentences" in check(seven)[0][0]
    six = "Pick a queue, e.g. Redis, i.e. a store. " + " ".join(["One short sentence."] * 5)
    assert check(six)[0] == [], "an abbreviation starts no new sentence"
    assert "has 26 words" in check("word " * 13 + "e.g. " + "word " * 11 + "end.")[0][0], "an abbreviation does not split a long sentence"
    for abbreviation in ("e.g.", "i.e.", "vs.", "cf.", "approx.", "т. е.", "т.е.", "т. к.", "т.к.", "напр.", "и т. д.,", "и т. п.,"):
        assert check(f"Это кэш, {abbreviation} память. " + "Да, это так. " * 5)[0] == [], f"{abbreviation} starts no new sentence"
    for unit in ("ширина 5 см.", "вес 5 т."):
        assert check("слово " * 12 + unit + " Глубина " + "слово " * 8 + "это.")[0] == [], f"{unit} ends a sentence"
    assert check("This document is STE-compliant.")[0]
    assert "has 22 words (max 20)" in check("Мы " + "слово " * 20 + "были.")[0][0], "Russian description, 20-word limit"
    assert check("Ми " + "слово " * 20 + "є.")[0] == [], "Ukrainian description, 25-word limit"
    assert check("Документ соответствует требованиям ГОСТ Р 58049-2017.")[0]
    wrapped = "- short start\n  " + "word " * 30 + "end."
    assert check(wrapped)[0], "continuation lines belong to the list item"
    print("check_ste self-test: ok")


def main(argv: list[str]) -> int:
    if argv == ["--self-test"]:
        self_test()
        return 0
    if not argv:
        print(__doc__, file=sys.stderr)
        return 2
    failed = 0
    for path in argv:
        errors, stats = check(open(path, encoding="utf-8").read())
        print(f"{'PASS' if not errors else 'FAIL'} {path} {stats}")
        for error in errors:
            print(f"  - {error}")
        failed += bool(errors)
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
