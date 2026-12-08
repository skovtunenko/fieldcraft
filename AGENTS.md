# Fieldcraft: where each kind of information lives

Each fact has one place. Put a new fact in its place, and change a fact there.

| Place | Holds | Why it is apart |
| --- | --- | --- |
| `skills/<name>/` | What the agent needs at run time. | An installer copies this folder alone, so a path that leaves the folder breaks the installed skill. |
| `build/<name>/` | What a maintainer needs to change the skill: eval cases, grader prompts, fixtures, test scripts. | It is never installed, so it costs the user of the skill nothing. Run results stay outside the repository. |
| `site/skills/<name>.mjs` | The card of the skill on the website: the problem, the reason to use the skill, one example. | These are words for a person who decides whether to install. The build reads each other fact from `skills/<name>/` and stops on a difference, so a change to a skill can need a change to its card. |
| `README.md` | One row for each skill. | The row repeats the description in short form. Change both together. |

## The description of a skill

The description of each installed skill is in the context of the agent on every turn. Write one sentence that says what the skill is for, then how it starts: `Use when the user says "use <name>".` A skill that applies with no phrase names its condition in place of the phrase. Each skill is model-invoked: the site build stops on `disable-model-invocation`.

## Releases

Each release replaces the whole tree of `main` with an export from a private source repository. A change that exists only here is lost at the next release, so send it as an issue or a pull request, and the maintainer applies it to the source.
