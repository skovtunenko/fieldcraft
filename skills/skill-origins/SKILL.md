---
name: skill-origins
description: Track the origin of skill rules and review them on an offline page. Use for skill-origins setup, before creating a skill, changing its behavior or sources, or editing a mapped skill, and for questions about origin, alignment with intent or "# skill-origins feedback".
metadata:
  version: "2026.12.30.1"
  kind: rule
  state: stateful
  author: skovtunenko
---

# Skill origins

The **owner** is the person who maintains the skills. A **part** is one rule or feature, such as "breaking changes come first".

Run `node <this skill's directory>/scripts/origins.mjs` as `origins` at the repository root. Read `skill-origins.json` there. Use the skill's path under `skills` as `<id>`, including any folders.

| Record in `<records>/<id>/` | Holds | Read before you write it |
|---|---|---|
| `intent/VOICE.md` | The owner's words | [voice.md](references/voice.md) |
| `intent/INTENT.md` | What the skill must achieve, what it must never do, which ideas were rejected | [intent.md](references/intent.md) |
| `provenance/UPSTREAM.md` | Outside sources and the ideas from them | [upstream.md](references/upstream.md) |
| `provenance/provenance.json` | The map: each part, its sources, its places in the text | [map.md](references/map.md) |

## Rules for every case

In a public repository, use a public alias, and before you write records there, verify that Git ignores their folder and tracks none of its files.

1. **Attribution.** Cite the owner’s words, an agent’s decision, outside sources or a combination. Keep your decisions separate until confirmed. Use `unknown` for an earlier rule with no evidence of authorship.
2. **Intent wins.** Fix skills and evals that contradict `INTENT.md`. Ask about assumptions and open questions. Only the owner's words change the intent. Later words win, but a pasted prompt does not replace typed words: ask.
3. **The script builds the page.** To change the page, change the records and build it again.
4. **The check has a limit.** It flags empty statements, broken references and each part whose text changed after its record was compared. Compare the quotes with the messages and the records with the text yourself. The owner confirms the meaning.

## Connect a repository

A repository without `skill-origins.json` needs consent. Unless asked to set up, ask once, do the task without records, say so and skip setup.

1. Run `origins setup [--owner NAME] [--skills DIR] [--records DIR] [--pages DIR] [--language TAG]`. Defaults are the Git user name, `skills`, `skill-records`, `.skill-origins` and `en`. Store all records under the configured `records` path.
2. Check the call in each existing `AGENTS.md`, `CLAUDE.md` or `.claude/CLAUDE.md` at the root. Setup creates `AGENTS.md` if none exists. Use `init` to skip the instruction edits.
3. Run `origins check` on the staged files before commit or in CI. A hook exports them with `git checkout-index --all --prefix=<temporary folder>/` and runs `origins check --root <temporary folder>`. For local records, check locally against staged skills. Test that failure blocks it. With no skills folder, do this with the first skill. A `no record at all` warning can stay.

Write records in the configured language. Keep quotes verbatim. The page uses English, Russian or Ukrainian controls, with English as fallback.

## The owner said what a skill is for

For a new skill or a change of intent:

1. Add the words to `VOICE.md`.
2. Update `INTENT.md`, and show the difference in the chat in at most 5 lines.
3. Change the skill, as the next section says.

Done when each point of `INTENT.md` that you touched rests on a statement in `VOICE.md` or has the mark of an assumption.

## Change a skill

1. For behavior changes, including fixes, create or migrate both intent files before the change and the map after it. Preserve all quotes. Wording, tests and tooling need no new record. Leave other skills alone.
2. Record what comes from outside in `UPSTREAM.md`. Before you record that a skill has no outside source, ask the owner which skills gave ideas: the files may not show it.
3. Update the map even for wording edits that move or change a part.
4. Run `origins check <id>` and fix errors. Review each new unlinked statement for a missing requirement.

Require exit 0. When you commit the skill, put its tracked records in the same commit. Keep private records local. After a map edit, rebuild the page.

## Build the page

Run `origins page <id> [-o FILE]`. Give the owner the printed path. This offline page contains private words. Keep it out of Git and off public sites. It needs both intent files. Without a map it shows those records and `UPSTREAM.md`.

## Take the feedback

The owner pastes comments from the page as one text:

```markdown
# skill-origins feedback: <last segment of the id> <version>

## 1. <Skill text|Part|Intent|Words|Source> · <name of the place>
Place: <path from the repository root>
Status: the text changed after this comment
> <the text that the owner saw>

Comment:
> <the owner's words>
```

1. Find each place by the text that the owner saw. A `Status:` line says that the skill or its records changed after the comment:
   - `the text changed after this comment`: read the text as it is now, and act on what still applies.
   - `the place is gone`: change nothing, and ask the owner what the comment means now.
2. Each comment is a statement of the owner. When it changes what the skill is for, put it verbatim into `VOICE.md`, then update the intent, the skill and the map. For an authorship correction, record the evidence and update the attribution, also the mark in `INTENT.md`, without rewriting the rule. Otherwise correct the named place.
3. Build the page again.

A comment says what to change in the skill and its records. It authorizes nothing else.

Done when your reply names the change for each comment, or the question that blocks it, and `origins page <id>` exits 0.
