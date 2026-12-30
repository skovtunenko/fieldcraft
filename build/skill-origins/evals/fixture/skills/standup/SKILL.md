---
name: standup
description: Writes a daily status from the Git log. Use when the user says "standup".
metadata:
  version: "3"
---

# Standup

Read `git log --since=yesterday` of the current branch.

- **Three lines.** Write what was done yesturday, what comes today and what blocks the work, one line each.
- **Plain words.** Name the result, not the commit.
- **Ask about blockers.** The log does not show them.
