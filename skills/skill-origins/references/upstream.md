# UPSTREAM.md: outside sources

`<records>/<id>/provenance/UPSTREAM.md` says which version of each source was read and what was taken from it. Record a source in the commit that takes the idea. When one of the owner's own skills passes on an idea from outside, name the outside source.

The file has three sections, and other prose, such as an update procedure, can stand between them.

## Sources

One row per source, with the columns of the example.

- **Source** starts with a link `[owner/repo](https://github.com/owner/repo)`, or with `This repository`. After the link, `` , release `v1.2.0` `` or `` , branch `next` `` says that the skill follows releases or that branch.
- **Path** is in backticks. A file that was copied from it follows in parentheses.
- **Commit** is the full hash in backticks. Only a source without a repository has `none: <why>`; when it is a web page, **Source** starts with its link, `[name](https://…)`. A source that is gone or moved keeps its row, with `` `<commit>`, closed <date> ``; the new path gets a row of its own.
- **Commit date** starts with `YYYY-MM-DD` or says `not known`.
- **License** and **Reviewed** are never empty. **Reviewed** gives the date and the depth of the review.

## Ideas

One row per idea.

- **Source** is the `name` of the source in `provenance.json`. Without a map, it is a text from the Source or the Path cell of its row in "Sources". Commas separate several sources.
- **Status** is `candidate` (not in the skill yet), `adopted` (taken as it is), `adapted` (taken and changed) or `rejected`.
- **Our change, or the reason** says what is different here. A `rejected` idea always has its reason.

## Reviews

One line per review: the date, the commit range as `` `old..new` ``, the source and the decision. The first review has no range.

## Form of both tables

One table without blank lines. Each line starts and ends with `|`, and a `|` inside a cell is written `\|`.

## Example

```markdown
# Upstream log

## Sources

| Source | Path | Commit | Commit date | License | Reviewed |
|---|---|---|---|---|---|
| [example/changelog-skill](https://github.com/example/changelog-skill) | `SKILL.md` | `0123456789abcdef0123456789abcdef01234567` | 2026-02-11 | MIT | 2026-03-02, full text |

## Ideas

| Idea | Source | Status | Our change, or the reason |
|---|---|---|---|
| Start each line with the area | changelog-skill | adapted | The area stands in brackets |
| Group the changes by author | changelog-skill | rejected | The reader looks for a change, not for a person |

## Reviews

- 2026-03-02: example/changelog-skill, first review: one idea adapted, one rejected.
```
