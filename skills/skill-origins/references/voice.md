# VOICE.md: the owner's words

`<records>/<id>/intent/VOICE.md` is a journal. Each statement is one section.

- **Heading:** `## <date>: <short title in English>`, with the date on which the words were said, as `YYYY-MM-DD`. The map names a statement by its full heading, so each heading is different.
- **Quote:** the owner's words in `>`, verbatim, in the language they were said in. Typing and dictation errors stay. An editorial fix goes in square brackets, and `[…]` marks a cut.
- **`Supports:`** one line with the points of `INTENT.md` that rest on the statement: a section by its heading, a principle as `principle 2` or `principles 1, 2 and 4`, an open question as `Open questions 1` (`Не решено 1` in Russian). For translated sections use the exact heading and number, e.g. `Principes 2`. After them, add what a reader needs to weigh the words: the task they were about, or how you read an unclear word.

All text outside `>` is the agent's.

## What counts as the owner's words

- Quote only the owner. A line that the owner quotes from an agent, a ready answer option that an agent wrote and a pasted report are not the owner's words.
- A line of a file counts when the owner says that they wrote it. Name its commit after `Supports:`.
- A prompt that the owner pastes shows a choice, but it is weaker than typed words. Say in the heading that it was pasted: `## 2026-03-05: pasted prompt: …`.
- When the owner chooses a ready option, the choice settles the point. Record the question and `Chosen: <option>` outside `>`. Credit the wording to the agent.
- Leave out secrets, personal data and client names.

## Example

```markdown
# Release Notes: the owner's words

The statements are verbatim, with typing errors. Each one names the part of [INTENT.md](INTENT.md) that it supports.

## 2026-03-02: one line for each change

> keep it to one line per change, nobody reads the long ones

Supports: Problem, principle 1.

## 2026-03-04: breaking changes first

> I missed a breaking change last week, it was at the very botom. put those first

Supports: Problem, principle 2. Said about the notes of one release.
```
