"""Measure how much a user reads and answers in recorded runs.

usage: uv run scripts/reply_metrics.py RUN_DIR [RUN_DIR ...]
       uv run scripts/reply_metrics.py --screen RUN_DIR TURN   (first screen of one reply)

It reads transcript.md of each run and prints one JSON object for each run:
- replies: words of each agent reply until design approval;
- to_all_decisions: words before the user has seen every decision of the reply:
  the end of the digest, or the last proposal heading when there is no digest;
- to_ask: words before the first request to the user;
- repeated_pct: words of lines that an earlier reply already had, in percent;
- answers: user answers after the first request, until design approval;
- numbers: the numbers of the proposals of each reply.
"""

import json
import re
import sys
from pathlib import Path

TURN = re.compile(r"^## Turn (\d+) · (User|Agent)$", re.M)
PROPOSAL = re.compile(r"^#{3} (\d+)\. ", re.M)
DIGEST = re.compile(r"^- \*\*(\d+)\*\* · .*$", re.M)
NEED = re.compile(r"^\W*(Needed from you|Нужно от вас|Потрібно від вас|Від вас потрібно)", re.M)
APPROVED = re.compile(r"stage: approved")
SCREEN_CHARS = 1500  # shortcut: about one laptop screen of chat text, change when a real viewport is measured


def turns(text):
    marks = list(TURN.finditer(text))
    for mark, following in zip(marks, [*marks[1:], None]):
        yield mark[2], text[mark.end() : following.start() if following else len(text)].strip()


def words(text):
    return len(text.split())


def measure(transcript):
    result = {k: [] for k in ("replies", "to_all_decisions", "to_ask", "repeated_pct", "numbers")}
    seen, answers = set(), 0
    for who, text in turns(transcript):
        if who == "User":
            answers += bool(result["replies"])
            continue
        if APPROVED.search(text.partition("\n")[0]):
            break
        headings, digest, need = list(PROPOSAL.finditer(text)), list(DIGEST.finditer(text)), NEED.search(text)
        question = len(text[: text.rstrip().rfind("\n")]) if "\n" in text else 0
        last = digest[-1].end() if digest else headings[-1].end() if headings else (need.end() if need else question)
        first = need.start() if need else headings[0].start() if headings else question
        lines = [line for line in text.splitlines() if line.strip()]
        repeated = sum(words(line) for line in lines if line in seen)
        seen.update(lines)
        result["replies"].append(words(text))
        result["to_all_decisions"].append(words(text[:last]))
        result["to_ask"].append(words(text[:first]))
        result["repeated_pct"].append(round(100 * repeated / words(text)))
        result["numbers"].append(sorted({int(m[1]) for m in (*headings, *digest)}))
    return {**result, "answers": answers}


def main(args):
    if args[0] == "--screen":
        replies = [t for who, t in turns((Path(args[1]) / "transcript.md").read_text()) if who == "Agent"]
        print(replies[int(args[2]) - 1][:SCREEN_CHARS].rsplit("\n", 1)[0])
        return
    for run in args:
        print(json.dumps({"run": Path(run).name, **measure((Path(run) / "transcript.md").read_text())}))


if __name__ == "__main__":
    main(sys.argv[1:])
