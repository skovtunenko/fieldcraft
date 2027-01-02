# Fieldcraft

[![website](https://img.shields.io/badge/website-skovtunenko.github.io%2Ffieldcraft-5d7048)](https://skovtunenko.github.io/fieldcraft/)
[![check](https://github.com/skovtunenko/fieldcraft/actions/workflows/check.yml/badge.svg?event=pull_request)](https://github.com/skovtunenko/fieldcraft/actions/workflows/check.yml?query=event%3Apull_request)
[![release](https://img.shields.io/github/v/release/skovtunenko/fieldcraft?sort=date)](https://github.com/skovtunenko/fieldcraft/releases/latest)
[![license](https://img.shields.io/badge/license-MIT%2C%20drawio--skill%3A%20MITNC--1.0-blue)](#license)
[![skills](https://img.shields.io/badge/skills-17-blue)](#skills)
[![agents](https://img.shields.io/badge/agents-Claude%20Code%20%C2%B7%20Codex-6e56cf)](#install)
[![evals](https://img.shields.io/badge/evals-uv%20%C2%B7%20node-de5fe9)](#evals)

Agent skills for engineering work, skill audits, interviews, and how an agent
talks to you.
Each skill is one folder with a `SKILL.md` in the Agent Skills format, which
Claude Code and Codex read. Each skill except the fork `drawio-skill` ships with
its eval cases.

The [website](https://skovtunenko.github.io/fieldcraft/) shows the problem
that each skill solves, the reason to use it, and an example. It writes the
install command for the skills that you tick.

## Skills

| Skill | What it does | Starts when |
| --- | --- | --- |
| [`ambition-lens`](https://github.com/skovtunenko/fieldcraft/blob/main/skills/ambition-lens/SKILL.md) | finds where the current task could aim higher and ranks at most three bigger versions | you say "use ambition lens" |
| [`auditing-skill-best-practices`](https://github.com/skovtunenko/fieldcraft/blob/main/skills/auditing-skill-best-practices/SKILL.md) | audits one skill against Anthropic's skill-authoring rules: a script checks the mechanical rules, the agent judges the rest, and you get a report and an optional review page | you say "use auditing skill best practices" |
| [`blunt-tone`](https://github.com/skovtunenko/fieldcraft/blob/main/skills/blunt-tone/SKILL.md) | rewrites prose so it is easier to read, without a change in meaning | you say "use blunt tone" |
| [`catch-up`](https://github.com/skovtunenko/fieldcraft/blob/main/skills/catch-up/SKILL.md) | tells you where a long conversation stands, checked against the workspace, with one verdict: done, drop, continue here, compact, or new session | you say "catch up" or "catch me up" |
| [`contract-mode`](https://github.com/skovtunenko/fieldcraft/blob/main/skills/contract-mode/SKILL.md) | designs the contract of a change with you in a project in any programming language and writes it into the project as statically checked code, with stubs in place of behavior | you say "use contract mode" |
| [`drawio-skill`](https://github.com/skovtunenko/fieldcraft/blob/main/skills/drawio-skill/SKILL.md) | creates, edits, converts, checks, and exports editable draw.io diagrams with the local draw.io CLI; the only thing it downloads is a brand logo, by name; a fork of [Agents365-ai/drawio-skill](https://github.com/Agents365-ai/drawio-skill). [Not MIT](#license): MITNC-1.0 | you ask for draw.io or an editable diagram |
| [`go-contract-mode`](https://github.com/skovtunenko/fieldcraft/blob/main/skills/go-contract-mode/SKILL.md) | designs the contract of a Go feature with you and writes it into the project as code that compiles, with stubs in place of behavior | you say "go contract mode" |
| [`interview-kit`](https://github.com/skovtunenko/fieldcraft/blob/main/skills/interview-kit/SKILL.md) | builds one offline HTML page for an interview with one candidate, from the role, the CV, and earlier feedback: questions, signals to rate, a timer, and a scorecard | you say "use interview kit" |
| [`mise-it`](https://github.com/skovtunenko/fieldcraft/blob/main/skills/mise-it/SKILL.md) | turns repeated steps into documented [mise](https://mise.jdx.dev/) tasks that a person and an agent both run | you say "mise it" |
| [`napkin`](https://github.com/skovtunenko/fieldcraft/blob/main/skills/napkin/SKILL.md) | explains the current topic with small diagrams, code sketches, or one HTML page; a fork of [humanlayer/skills show-me](https://github.com/humanlayer/skills/tree/main/plugins/show-me/skills/show-me) that starts on a phrase, because agent harnesses heavily limit skills that start only on a command | you say "use napkin" |
| [`orchestrator`](https://github.com/skovtunenko/fieldcraft/blob/main/skills/orchestrator/SKILL.md) | a session mode: the agent works directly and delegates to subagents only for a named advantage | you say "orchestrator on" |
| [`python-contract-mode`](https://github.com/skovtunenko/fieldcraft/blob/main/skills/python-contract-mode/SKILL.md) | designs the contract of a Python feature with you and writes it into the project as type-checked code, with stubs in place of behavior | you say "python contract mode" |
| [`reply-contract`](https://github.com/skovtunenko/fieldcraft/blob/main/skills/reply-contract/SKILL.md) | ends each reply with a fixed status line and numbers each ask | the agent writes any reply |
| [`skill-origins`](https://github.com/skovtunenko/fieldcraft/blob/main/skills/skill-origins/SKILL.md) | records where each part of a skill comes from (your words, a decision of the agent, or an outside source), checks the records, and builds an offline page to audit them | the agent creates a skill or changes what one does, or you ask where a rule comes from |
| [`ste-docs`](https://github.com/skovtunenko/fieldcraft/blob/main/skills/ste-docs/SKILL.md) | writes design docs, RFCs, ADRs, and specs in ASD-STE100 Simplified Technical English, or by the same principles in another language | the agent writes or edits such a document |
| [`tool-sandbox`](https://github.com/skovtunenko/fieldcraft/blob/main/skills/tool-sandbox/SKILL.md) | puts software in a disposable Docker container instead of on your computer: a one-off run, a tool that the project keeps, or an environment for a whole project | you say "use tool sandbox" |
| [`uv-only`](https://github.com/skovtunenko/fieldcraft/blob/main/skills/uv-only/SKILL.md) | runs all Python work through [uv](https://docs.astral.sh/uv/): scripts, tools, dependencies, CI | a task touches Python |

## Install

To choose skills, use the [skills CLI](https://skills.sh/) or
[kasetto](https://kasetto.dev/). Both install into the current project.

```bash
# skills CLI: pick the skills from a list
npx skills add skovtunenko/fieldcraft

# skills CLI: one skill
npx skills add skovtunenko/fieldcraft --skill uv-only

# kasetto: kasetto.yaml names your agent, claude-code or codex; --project, because the default scope is global
test -f kasetto.yaml || echo "agent: claude-code" > kasetto.yaml
kst add https://github.com/skovtunenko/fieldcraft --skill uv-only --project
```

To get all 17 skills at once, install the plugin for
[Claude Code](https://code.claude.com/docs/en/discover-plugins) or
[Codex](https://developers.openai.com/codex/plugins):

```bash
# Claude Code plugin: this repository is its own marketplace
claude plugin marketplace add skovtunenko/fieldcraft
claude plugin install fieldcraft@fieldcraft

# Codex plugin: the repository is its marketplace too
codex plugin marketplace add skovtunenko/fieldcraft
codex plugin add fieldcraft@fieldcraft
```

The plugin also brings the skills that start without a phrase, such as
`reply-contract` in each reply and `uv-only` for Python work.

To update the plugin:

```bash
# Claude Code: refresh the marketplace, then update the plugin
claude plugin marketplace update fieldcraft
claude plugin update fieldcraft@fieldcraft

# Codex
codex plugin marketplace upgrade fieldcraft
```

A new or updated plugin loads in the agent's next session.

By hand: copy `skills/<name>` into the skills folder of your agent.

## Evals

`build/<name>/evals/` holds the eval cases of each skill except `drawio-skill`, a
fork: the prompts and the checklist that a pass needs. Some skills also have
grader prompts, fixtures, or checker and test scripts; the scripts need [uv](https://docs.astral.sh/uv/), and some
also need Node.js. The scripts of `interview-kit` need only
[Bun](https://bun.sh/) 1.3.3 or newer, or Node.js 22 or newer. The scripts of `tool-sandbox` are shell scripts, and three of
the four need Docker. Run a script from its `evals/` folder:

```bash
(cd build/reply-contract/evals && uv run check_reply.py --self-test)
(cd build/interview-kit/evals && bash scripts/test_generator.sh)
```

Keep run results outside the repository.

## Repository layout

```text
skills/<name>/        the skill: SKILL.md, agents/, references/, assets/
skills/               the plugin: all skills, and a plugin manifest for Claude Code and for Codex
build/<name>/evals/   eval cases, grader prompts, fixtures, test scripts
site/                 the website: build.mjs, the page, one card file for each skill
.mise/tasks/          the check task and the site task
.claude-plugin/       plugin marketplace for Claude Code
.agents/plugins/      plugin marketplace for Codex
```

This repository receives releases from a private source repository. A
release has a calendar version, `vYYYY.MDD.N`: `v2027.105.2` is the second
release of January 5, 2027. The plugin has the version of the release. Each
skill has its own version in `metadata.version` of its `SKILL.md`.

## Development

The tasks need [mise](https://mise.jdx.dev/); it installs Node.js and uv.

```bash
mise run check   # refuse new comments, check the plugin files and each skill's frontmatter, and run the self-tests of the eval scripts
mise run site    # build the website into _site/
```

The site build reads each version, each quote, and each code excerpt from
the skill folders. It stops when a skill no longer contains a quote, so the
`check` workflow also builds the site.

### Skill classification

Choose the first match in order. A `mode` stays active across turns until the user stops or changes it. A `rule` applies whenever its condition holds without session state. A `workflow` tracks one task across stages, approvals or rounds. A `tool` completes one operation per invocation, including retries.

The kind is `metadata.kind` in `SKILL.md`. The line below it, `metadata.state`, says what stays on disk. A `stateful` skill saves data that a later run, in a fresh session, finds and reads to continue. Every other skill is `stateless`, also a `mode` that lives only in the conversation, and a skill whose result no later run is told to read back.

## Feedback

Use [Issues](https://github.com/skovtunenko/fieldcraft/issues) to report a
problem or to suggest a skill.

## License

MIT, see [`LICENSE`](https://github.com/skovtunenko/fieldcraft/blob/main/LICENSE),
for everything except `drawio-skill`:

| Folder | License |
| --- | --- |
| `skills/drawio-skill/` | [MITNC-1.0](https://github.com/skovtunenko/fieldcraft/blob/main/skills/drawio-skill/LICENSE), not MIT: Anthropic and its products get no rights |
| every other folder | MIT |

`drawio-skill` is a fork and keeps the license of its author, which is not an
open source license. The products of Anthropic include Claude. Section 2(c) leaves
independent users free to use the skill "with their own chosen tools or services for
their own non-Anthropic purposes". The upstream code
up to v3.5.2 is also available under
[MIT](https://github.com/skovtunenko/fieldcraft/blob/main/skills/drawio-skill/LICENSE-MIT).
The `data/` folder of the skill holds the license of the bundled shape index.
