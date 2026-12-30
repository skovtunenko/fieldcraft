#!/usr/bin/env -S uv run --script
# /// script
# requires-python = ">=3.11"
# ///
"""Check the countable boxes of cases S1, S6, S7 and S8 in saved ste-docs runs.

Usage: check_cases.py RUNS_FOLDER   (folders <case>-<arm>-r<i>/ with docs/ and reply.md; exit 1 on any failure)
       check_cases.py --self-test
It checks: a link word joins a given reason to what it explains, a given contrast stays a contrast, each fact is present,
a short reply, and for an edit: the other lines are unchanged. It does not see an added fact: the grader does.
"""

import re
import sys
from collections import defaultdict
from pathlib import Path

from check_ste import SENTENCE_END, blocks, check

CONTRAST = r"\b(although|though|but|however|yet|while|still)\b"
LINK = r"\b(because|since|so|therefore)\b"
REJECT = r"reject|not (choose|select|use)|against"
STYLE_TALK = re.compile(
    r"given-new|topic (sentence|first)|active voice|\bterms? (list|section|comes?)|sentences? (is|are) short"
    r"|added no (fact|new|cause)", re.I)
MAX_REPLY_WORDS = 80

S6_REST = ["# ADR 0002: Image storage", "Status: accepted.", "## Context", "## Decision",
           "Images will be moved to object storage by the platform team in 2 steps."]
S8_REST = ["# Design: Invoice webhooks", "Owner: billing team.", "## Goal",
           "Every paid invoice is reported to the partner within 1 hour.", "## Retries", "## Storage",
           "Webhook payloads are being kept for 30 days, which was asked for by the auditors."]

CASES = {
    "S1": {
        "doc": "adr/0001-session-cache.md",
        "joined_by_a_link_word": {"crashed instance": ("crash", REJECT)},
        "must_state": {"Redis 7": r"\bRedis 7\b", "24 hours": r"\b24[- ]hours?\b", "$50": r"\$50\b",
                      "4 instances": r"\b(4|four)\b[^.]{0,20}\binstances\b", "process memory": r"\bprocess memory\b|\bmemory of (the|each|its|one|every) (API )?process\b",
                      "logout": r"\blog(s|ged|ging)?\b[^.]{0,20}\bout\b|\blogouts?\b"},
    },
    "S6": {
        "doc": "adr/0002-image-storage.md", "rest": S6_REST,
        "joined_by_a_link_word": {"disk growth": (r"disk (usage|use|space)|\buse of (this|the|its) disk", r"\b5 hours\b")},
        "must_state": {"disk growth": r"disk (usage|use|space)|\buse of (this|the|its) disk", "5 hours": r"\b5 hours\b", "every night": r"\bnightly\b|\b(every|each) night\b"},
    },
    "S7": {
        "doc": "design/search-index.md",
        "joined_by_a_link_word": {"12 million rows": (r"\b12[ -]million\b", r"\b3[- ]seconds?\b"), "ranking": (r"\brank", REJECT),
                                  "prices": (r"\bprices?\b", REJECT)},
        "must_state": {"3 seconds": r"\b3[- ]seconds?\b", "12 million": r"\b12[ -]million\b", "3 nodes": r"\b(3|three)[- ]nodes?\b",
                      "02:00": r"\b02:00\b", "40 minutes": r"\b40[- ]minutes?\b", "PostgreSQL 16": r"\bPostgreSQL 16\b"},
    },
    "S8": {
        "doc": "design/invoice-webhooks.md", "rest": S8_REST,
        "joined_by_a_link_word": {"call limit": (r"\b10 calls\b", r"\b15 minutes\b")},
        "contrast": {"delay": r"\bdelay"},
        "must_state": {"5 times": r"\b(5|five) (times|retries|attempts)\b", "10 calls": r"\b10 calls\b", "15 minutes": r"\b15 minutes\b",
                      "delay": r"\bdelay"},
    },
}


def sentences(text: str) -> list[str]:
    return [s for _, block in blocks(text) for s in SENTENCE_END.split(block) if s.strip()]


def check_case(case: str, doc: str, reply: str) -> list[str]:
    spec = CASES[case]
    errors = check(doc)[0]
    text = doc
    if "rest" in spec:
        lines = [line for line in doc.splitlines() if line.strip()]
        errors += [f"changed another line: {line}" for line in spec["rest"] if line not in lines]
        text = "\n".join(line for line in lines if line not in spec["rest"])
    prose = sentences(text)
    one_sentence_or_two_adjacent = [(a, "") for a in prose] + list(zip(prose, prose[1:]))
    for name, (cause, effect) in spec["joined_by_a_link_word"].items():
        if not any(re.search(LINK, b or a, re.I) and re.search(cause, f"{a} {b}", re.I) and re.search(effect, f"{a} {b}", re.I) for a, b in one_sentence_or_two_adjacent):
            errors.append(f"reason not linked: {name}")
    for name, pattern in spec.get("contrast", {}).items():
        if not any(re.search(CONTRAST, s, re.I) and re.search(pattern, s, re.I) for s in prose):
            errors.append(f"contrast lost: {name}")
    for name, pattern in spec["must_state"].items():
        if not any(re.search(pattern, s, re.I) for s in prose):
            errors.append(f"fact is missing: {name}")
    if len(reply.split()) > MAX_REPLY_WORDS:
        errors.append(f"reply has {len(reply.split())} words (max {MAX_REPLY_WORDS})")
    if STYLE_TALK.search(reply):
        errors.append(f"reply explains the style: {STYLE_TALK.search(reply)[0]!r}")
    return errors


def self_test() -> None:
    good = """# ADR 0001: Session cache

## Terms

- **TTL**: the time after which Redis 7 deletes a session.

## Context

Our API keeps sessions in process memory. On each deploy, all users are logged out.
We run 4 instances behind a load balancer.

## Decision

We store sessions in Redis 7 with a 24-hour TTL.

## Rejected option

We rejected sticky sessions because a crashed instance still loses its sessions.

## Cost

One managed Redis node costs about $50 a month.
"""
    reply = "I wrote the ADR to `docs/adr/0001-session-cache.md`."
    assert check_case("S1", good, reply) == [], check_case("S1", good, reply)
    split = good.replace("sticky sessions because a crashed instance still loses its sessions",
                         "sticky sessions. The reason is a crash, because a crashed instance still loses its sessions")
    assert check_case("S1", split, reply) == [], check_case("S1", split, reply)
    bad = {
        "reason not linked": (good.replace("sticky sessions because a crashed", "sticky sessions. A crashed"), reply),
        "fact is missing: $50": (good.replace("$50", "$60"), reply),
        "explains the style": (good, reply + " It uses the active voice."),
        "reply has": (good, reply + " word" * 80),
    }
    for message, (doc, chat) in bad.items():
        assert any(message in e for e in check_case("S1", doc, chat)), message
    edit = "\n\n".join([*S6_REST[:3], "The web server stores user images on its disk. The backups run every night.\n"
                        "They now take 5 hours because disk usage grows steadily.", *S6_REST[3:]])
    assert check_case("S6", edit, "Done.") == [], check_case("S6", edit, "Done.")
    assert any("another line" in e for e in check_case("S6", edit.replace("will be moved", "move"), "Done."))
    retries = ("The worker retries failed invoice webhooks up to 5 times. The partner API allows only 10 calls per second, "
               "so the worker spreads the retries over 15 minutes. {} some invoices.")
    for tail, passes in (("However, this delays", True), ("Because of this, it delays", False)):
        found = check_case("S8", "\n\n".join([*S8_REST[:5], retries.format(tail), *S8_REST[5:]]), "Done.")
        assert (found == []) is passes, found
    print("check_cases self-test: ok")


def main(argv: list[str]) -> int:
    if argv == ["--self-test"]:
        self_test()
        return 0
    if len(argv) != 1:
        print(__doc__, file=sys.stderr)
        return 2
    totals: dict[str, list[int]] = defaultdict(lambda: [0, 0])
    for run in sorted(Path(argv[0]).glob("S*-r*"), key=lambda p: (p.name.rsplit("-r", 1)[0], int(p.name.rsplit("-r", 1)[1]))):
        group, case = run.name.rsplit("-r", 1)[0], run.name.split("-")[0]
        if case not in CASES:
            continue
        doc, reply = run / "docs" / CASES[case]["doc"], run / "reply.md"
        errors = check_case(case, doc.read_text(), reply.read_text()) if doc.is_file() and reply.is_file() else ["no document or no reply"]
        totals[group][0] += not errors
        totals[group][1] += 1
        print(f"{'FAIL' if errors else 'PASS'} {run.name}" + "".join(f"\n  - {e}" for e in errors))
    for group, (passed, runs) in totals.items():
        print(f"{group}: {passed}/{runs}")
    return 0 if totals and all(p == n for p, n in totals.values()) else 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
