# Fieldcraft: where each kind of information lives

Each fact has one place. Put a new fact in its place, and change a fact there.

| Place | Holds | Why it is apart |
| --- | --- | --- |
| `skills/<name>/` | What the agent needs at run time. | An installer copies this folder alone, so a path that leaves the folder breaks the installed skill. |
| `build/<name>/` | What a maintainer needs to change the skill: eval cases, grader prompts, fixtures, test scripts. | It is never installed, so it costs the user of the skill nothing. Run results stay outside the repository. |
| `site/skills/<name>.mjs` | The card of the skill on the website: the problem, the reason to use the skill, one example. | These are words for a person who decides whether to install. The build reads each other fact from `skills/<name>/` and stops on a difference, so a change to a skill can need a change to its card. |
| `README.md` | One row for each skill. | The row repeats the description in short form. Change both together. |

## Skill classification

For each new or changed skill, set exactly one `metadata.kind` in the
`SKILL.md` frontmatter. Write it below the version, with two spaces and
an unquoted value. Choose the first matching behavior.

| Kind | Section | When to use it |
| --- | --- | --- |
| `mode` | Session modes | After activation the behavior persists across turns until the user stops it or changes its scope. It can contain a workflow. |
| `rule` | Rules | The same constraint applies whenever its condition is met, without a separate session state. |
| `workflow` | Workflows | One task carries state through stages, approvals or repeated rounds until completion. |
| `tool` | Tools | Each invocation performs one bounded operation. Internal steps and retries end with that operation. |

Classify by what persists. A start phrase or an automatic trigger tells
the agent when to start. For example, `mise-it` selects an operation for
one request, so it is a tool. Contract Mode stays active after design
approval, so it is a session mode.

The site builds sections and card labels from this field. Keep the start condition in the card module.

## The description of a skill

The description of each installed skill is in the context of the agent on every turn. Write one sentence that says what the skill is for, then how it starts: `Use when the user says "use <name>".` A skill that applies with no phrase names its condition in place of the phrase. Each skill is model-invoked: the site build stops on `disable-model-invocation`.

## Releases

Each release replaces the whole tree of `main` with an export from a private source repository. A change that exists only here is lost at the next release, so send it as an issue or a pull request, and the maintainer applies it to the source.
