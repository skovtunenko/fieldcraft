# provenance.json: the map

`<records>/<id>/provenance/provenance.json` names the parts of the skill, their sources and their places in the text. It refers to `VOICE.md` and `UPSTREAM.md` and repeats nothing from them. The owner reads it on the page: write `title`, `label`, `means`, `role`, `note`, `what`, `changed`, `where` and `why` in the `language` of the settings.

## Fields

`files` and `units` are required.

- **`units`**: the parts. All their fields are required, except `changed` and `lines`; `upstream` and `voice` may be empty lists.
  - `id`: a short name of the part, different for each one. `title`: 46 characters at most.
  - `status`: `adopted` (taken as it is), `adapted` (taken and changed), `own` (no outside source), or `unknown` (author unknown).
  - `from`: the sources. `owner` is the owner and needs a `voice`. `own` is a decision of the agent. For `unknown`, use only `{"source":"unknown"}` and leave `voice` and `upstream` empty. An outside source has its `id` from `sources`. When the owner and the agent both shaped the part, name both.
  - `voice`: full headings of `VOICE.md`, without `## `. Name a statement only when it is about this part.
  - `upstream`: the start of a row of "Ideas" in `UPSTREAM.md`, long enough to fit only that row. The row is `adopted` or `adapted`, and each such row needs a part.
  - `what`: what the part is, or what the source had. It says whose each piece of the text is: what the owner wanted, what the agent added or chose, and which words are older, of an unknown author. `changed`: what is different here; empty for `own` or `unknown`.
  - `compared`: the fingerprint of the text at the places when the record was last compared with it. Leave it out of a new part: `check` fails and prints it beside the record and the text. Compare them, correct the record, then copy the value.
  - `in`: the places. `where` names the place by its content, not by its number, which the next new rule makes wrong, and `find` is a text that only one line of the file has. A heading takes its whole section, a list item takes its text up to the next item, `lines` takes that many lines, and any other text takes its line. Show the lines that do what the part says, not only the first line of a function.
- **`files`**: each file of the skill as `id` (its path in the skill folder), `role` and `base`. `base` is the original of a copied file: `source` with either `path` (in this repository) or `git` (`<commit>:<path>`). Otherwise it is `null`. Each file needs a part.
- **`skip`**: folders or files that the map leaves out, each as a `path` and a `why`. Use it for vendored code, icons and generated files. A folder ends with `/`; a file is its full path.
- **`sources`**: outside sources only, each with `id`, `kind`, `name`, `upstreamRow` and `note`. `name` is the name in the rows of "Ideas"; the parts with an idea from several sources name all of them. `upstreamRow` is a text that only the row of this source in "Sources" has, in its first two cells (`Source | Path`). For two sources from one repository, use the path.
- **`kinds`**: at most three groups of outside sources, each with `id`, `label` and `means`. Each one has a colour on the page.
- **`notTaken`**: one entry for each `rejected` or `candidate` idea, with `upstream`, `title` and `why`.
- **`mark`**: the word that marks our changes in a copied script. Each line with it needs a part.

A skill with no outside source leaves out `kinds`, `sources` and `notTaken`, and has no `UPSTREAM.md`.

In a Markdown file, each `##` section and each list item that starts with bold text needs a part. The page shows any other text without a part as text with no recorded origin. This is no error: add a part when the text decides something.

## After a change of the skill

1. Add a new section, rule or marked line to the part that it belongs to, or add a part.
2. `check` names each part whose text changed. Compare its record with the text, correct `title`, `what`, `changed`, `from` and `voice` where they are wrong, then set `compared` to the printed value. The check cannot see a wrong record with a fresh `compared`.

## Example

The skill has one file, `SKILL.md`, with two rules: `- **One line for each change.** Start it with the area in brackets.` and `- **Breaking changes first.** Say what the user must do.` The records are the examples of the other references.

```json
{
  "kinds": [
    { "id": "skill", "label": "another skill", "means": "Ideas from a skill of another author." }
  ],
  "sources": [
    { "id": "changelog", "kind": "skill", "name": "changelog-skill", "upstreamRow": "example/changelog-skill", "note": "The form of a line." }
  ],
  "files": [
    { "id": "SKILL.md", "role": "The whole skill.", "base": null }
  ],
  "units": [
    {
      "id": "one-line",
      "title": "One line for each change",
      "status": "adapted",
      "from": [{ "source": "owner" }, { "source": "changelog" }],
      "upstream": ["Start each line with the area"],
      "voice": ["2026-03-02: one line for each change"],
      "what": "The owner wants one line for each change. The source starts the line with the area.",
      "changed": "The area stands in brackets.",
      "compared": "8f8390b19c62",
      "in": [{ "file": "SKILL.md", "where": "the rule on one line", "find": "- **One line for each change.**" }]
    },
    {
      "id": "breaking-first",
      "title": "Breaking changes come first",
      "status": "own",
      "from": [{ "source": "owner" }, { "source": "own" }],
      "upstream": [],
      "voice": ["2026-03-04: breaking changes first"],
      "what": "The owner wants breaking changes first. The agent added what the user must do.",
      "changed": "",
      "compared": "36a46a547d55",
      "in": [{ "file": "SKILL.md", "where": "the rule on breaking changes", "find": "- **Breaking changes first.**" }]
    }
  ],
  "notTaken": [
    { "upstream": "Group the changes by author", "title": "Groups by author", "why": "The reader looks for a change, not for a person." }
  ]
}
```
