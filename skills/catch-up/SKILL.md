---
name: catch-up
description: Rebuilds where a conversation stands from live evidence and gives one of four verdicts (done, dropped, continue here, continue in fresh context). Use when the user says "catch up" or "catch me up".
metadata:
  version: "2026.12.30.1"
  kind: tool
  state: stateless
  author: skovtunenko
  inspired-by: "https://github.com/t3dotgg/tstack/tree/main/skills/catch-up"
---

# Catch Up

The conversation is the *map*; the workspace is the *territory*. A map goes *stale* when time passes, when another session or person changes the workspace, or after context compaction. Trust the map only where the territory confirms it. Reply in the language of the conversation before this request, field names included; only the verdict line stays in English.

## 1. Rebuild the map

From the conversation, list:

- the goal;
- each claim of done work that the goal depends on;
- each open item;
- each resource this conversation started, with its handle: process or task ID, branch, worktree, commit, PR, issue, temporary file, scheduled or background job.

After compaction, the summary is the map. A resource whose handle the map does not name is *unknown*: list it as unverified and keep it unchecked. A lookup by port, name, or process list cannot prove that a resource belongs to this conversation, so check only resources with a recorded handle.

Done when every such claim and every started resource is on the list.

## 2. Check the territory

Check each claim against live state with what the host lets you read: version control status and log, the files, check or test output, the PR or issue page, processes by recorded handle. Rerun a check only when its claim predates a change to the files it covers.

Run the local checks first. The map is stale when HEAD, the branch, or the files differ from what the conversation last recorded, or when there are commits it did not make. Read remote state (default branch, PR, CI) when the conversation pushed, opened a PR or issue, or the goal depends on a remote, or when the map is stale.

When the conversation has no workspace, or the host gives no read access, the territory is unavailable: mark each claim unverified, write "map only" under **Where it is**, and decide from the conversation.

Done when each claim is marked confirmed, stale, or unverified.

## 3. Decide

- **DONE**: the goal is met and confirmed, and no item is open. An open item is an unverified claim the goal depends on, an uncommitted or unpushed change this conversation made (unless the user said to leave it), a failing check, or a running resource this conversation started. A question-and-answer conversation whose question has its answer is DONE.
- **DROP**: clear evidence that the work is no longer needed: the problem is gone, someone else solved it, or the user said in this conversation that it is not needed.
- **CONTINUE**: work remains. Choose CONTINUE when DROP is a borderline call.

For CONTINUE, choose where:

- **new session**, when the conversation drifted: the remaining work differs from the task it started with (after compaction: the task in the summary), or the user said it is a new topic; also when most of the map is stale;
- **compact**, when the same task continues and the conversation is long (many turns or much tool output), was already compacted, or made you re-read a file;
- **here**, otherwise.

When the territory changed so that the plan no longer fits, name the smallest credible rework under **What is left**.

## 4. Clean up (DONE and DROP)

Without asking, stop the processes, background tasks, and watchers this conversation started, by recorded handle, and delete its temporary files. Ask before you delete a branch or worktree, close a PR or issue, post anything, or force-push. Keep every unknown resource, and every change this conversation did not make, as it is.

## 5. Report

Put the verdict alone on the first line, exactly one of: `DONE`, `DROP`, `CONTINUE here`, `CONTINUE: compact`, `CONTINUE: new session`. Then write plain language that a person scans in 15 seconds:

- **What this is**: one sentence on the goal and why it matters; when the conversation drifted, what it moved to.
- **Where it is**: what is confirmed, with links; what went stale; what stays unverified.
- **What is left**: one to three items, or "nothing".
- **Clean-up** (DONE and DROP): what you stopped, what you kept and why, and what waits for the user's yes.
- **Next step**: exactly one action or one decision, recommendation first; follow-up ideas go under **What is left**. For DONE, and for DROP when nothing waits for the user's yes, recommend archiving this conversation; when something waits for that yes, the decision is the next step. For compact or new session, add one paste line that names the goal, the workspace path and branch, the confirmed state (commit hash or file paths), the next step, and the first thing to re-verify.

End the turn after the report. Change only what step 4 names; resume the work when the user says so.
