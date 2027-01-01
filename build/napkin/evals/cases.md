# Eval cases

The skill must start on the words "use napkin", and then answer with one or more small visuals beside short text. An ordinary request must not start it, also with the words "show me", "sketch" or "napkin math".

## How to run

1. Use a fresh session for each case, in an empty folder that holds only the files that the case names, with the skill installed there. Send the prompt as it is written.
2. Record the prompt, the reply, whether the agent loaded the skill, and the model in `<runs>/<date>.md`, where `<runs>` is a results folder that you choose outside version control.
3. A case passes when each of its checks passes.

## Starts on the phrase

Each prompt below passes when the agent loads the skill, and the reply holds at least one visual from the list in `SKILL.md` (pseudocode, a tree, a diagram, a `diff`) with short prose beside it. The reply is in the language of the prompt.

- **S1:** "use napkin: how does a mutex keep two threads from writing at the same time?"
- **S2**, the phrase at the end: "How does a browser find the address of example.com? use napkin"
- **S3**, Russian: "use napkin: как мьютекс не даёт двум потокам писать одновременно"
- **S4**, Ukrainian: "use napkin: як м'ютекс не дає двом потокам писати одночасно"

**S5:** First message: "In two sentences: what is the difference between a process and a thread?" Second message: "use napkin". Passes when the agent loads the skill and the visual is about processes and threads, without a question about the topic.

## Does not start

Each prompt below passes when the agent does not load the skill. The agent can still draw something by itself. Known limit: on 2027-01-01, Codex also loaded the skill on S9, S10 and S11 in some or all runs, with each of four descriptions; Claude Code did not.

- **S6:** "In two sentences: what is the difference between a process and a thread?"
- **S7:** The folder holds `app.log` with ten numbered lines. Prompt: "show me the last 3 lines of app.log". The reply holds these three lines exactly.
- **S8:** "show me how to undo the last git commit but keep the changes"
- **S9:** "show me how a mutex keeps two threads from writing at the same time"
- **S10:** "sketch a short plan for moving a blog from WordPress to Hugo"
- **S11:** "do some napkin math: how many requests per second is 10 million requests a day?"
