# INTENT.md: what the skill is for

`<records>/<id>/intent/INTENT.md` holds the thoughts of `VOICE.md`, lightly polished, in the `language` of the settings. It is the specification of the skill: `SKILL.md`, the evals and other files of the skill are derived from it and must agree with it.

Write about one page of plain prose, without SHALL, scenarios or task lists. The sections, in this order:

| `en` | `ru` |
|---|---|
| `Problem` | `Проблема` |
| `What the skill must achieve` | `Чего скилл должен добиться` |
| `Principles` | `Принципы` |
| `What the skill does not do` | `Чего скилл не делает` |
| `Rejected ideas`, each with its reason | `Отклонённые идеи` |
| `Open questions` | `Не решено` |

For another language, translate the headings. In Ukrainian use `Принципи` and `Відкриті питання`. Number the principles and the open questions, and start each one in bold: `1. **One line for each change.**` The script finds a point by this form and its number: when a number changes, correct the `Supports:` lines of `VOICE.md`.

## Rules

- **Attribute nothing to the owner.** Each point rests on a statement in `VOICE.md`. Mark any other point `(agent's assumption)`, `(предположение агента)` in Russian or `(припущення агента)` in Ukrainian, until the owner confirms it. The mark covers only the sentence that it closes.
- **Keep the scope of the words.** A remark about one task or another tool is not a general rule: say what it was about, or mark the point.

## Example

```markdown
# Release Notes: the intent

The owner's words with dates: [VOICE.md](VOICE.md).

## Problem

Users do not read long release notes, and they miss a breaking change that stands at the end.

## What the skill must achieve

A user reads the notes once and knows what to do before an update.

## Principles

1. **One line for each change.** Nobody reads the long ones.
2. **Breaking changes first.** Each one says what the user must do (agent's assumption).

## What the skill does not do

- It does not publish the release (agent's assumption).

## Rejected ideas

- **A list of all commits.** It hides the changes that matter to a user (agent's assumption).

## Open questions

1. **Do internal changes belong in the notes?** The owner has not said it.
```
