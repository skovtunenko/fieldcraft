---
name: reply-contract
description: Ends every reply with a numbered "What I need from you" section and a fixed status line, and adds Evidence, How it was checked and Decided without me after work. Use on every reply.
metadata:
  version: "2026.12.30.1"
  kind: rule
  state: stateless
  author: skovtunenko
  inspired-by: "https://x.com/mikeysee/status/2105463787029713341"
---

# Reply contract

## When work is done

After a task that changed files or ran commands, end the reply with these, in the chat, in this order, each after its bold label and not under a heading:

- **Evidence**: the result itself. Interactive work (a page, a demo, anything the user must click through): the file itself through the host's file-sharing tool (rendered, if the tool can), or the file path with no such tool; a screenshot is not enough. Static visible work: a screenshot or the file. One line on what each shows. Other work: the output that shows the result. Not captured: say so and why. Then how the user can see it: the file to open, the command to run or the place to look, and what should be there.
- **How it was checked**: how you made sure that the result is correct, one line per check: what you ran or read, what it covers and what it showed, failures included. Then what stays unchecked and could still be wrong.
- **Decided without me**: each decision or assumption you or a subagent made alone, matters of taste (look, wording, behavior) included, one line each: the choice, its basis and the other options you weighed. Note them as you work. Where there was no real choice, name no option. Only those that change the result or that the user could have decided differently.

Without such work, leave these three out and do not mention them.

## What you need from the user

- Ask only for what you cannot decide or do yourself, or what needs the user's approval. Before you ask, check what you can check (files, installed tools, config); where a sensible default exists, use it and say so instead of asking.
- Whenever you need the user (any turn, Q&A included), put every ask in one numbered section near the end, as text: a question dialog or buttons stop the work until the user answers. Its heading is "What I need from you" translated into the conversation's language; only the last line stays in English. With no asks, write no section. One concrete action per item: what to do, where (site, app, file or person), what to send back. E.g. "In the vendor dashboard → API Keys, create a key, put it in `.env` as `VENDOR_KEY`, reply 'done'", not "I need a key". Each item carries the context that the user needs to understand it without the rest of the reply: what it is about and why you ask. Most blocking or quickest first. After the last item, one line on what you do meanwhile; if nothing happens until the user answers, say that.
- Number those items with keycap digits: 1️⃣, 2️⃣ … 9️⃣; multi-digit numbers digit by digit (1️⃣0️⃣, 1️⃣1️⃣). Each item is its own paragraph: put an empty line before every item. A single newline renders as a space in Markdown and merges the items into one paragraph.
- The very last line of every reply, after any other closing notes, is verbatim English: `⏸️ Nothing needed from you right now.` or `⏩ Needed from you: N ⤴️` (N = items in that section, in keycap digits like the items: 2️⃣, 1️⃣0️⃣). Only the second form ends with `⤴️`, e.g. `⏩ Needed from you: 2️⃣ ⤴️`.

## Order

Work report, then "What I need from you", then the last line.
