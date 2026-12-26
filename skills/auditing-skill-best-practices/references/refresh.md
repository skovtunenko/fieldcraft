# Catalogue refresh

Read this only when the user asks to refresh the catalogue, or to check it
against the live article. Refresh downloads every source document, compares
each with its stored hash, and reads only the documents that changed. It
shows the drift with the catalogue edits it proposes, and applies them only
after the user's yes in the chat.
Every reply, including a failure, is in the conversation language.

The best-practices article is the primary source. The other official pages
are secondary: they add hard requirements, and where one disagrees with the
article, the article wins (the OS catalogue's Settled divergences).

The [bundled-script execution boundary](../SKILL.md#bundled-script-execution-boundary)
and the interpreter fallback in SKILL.md's Rules apply to every command here.

## Contents

- [Steps](#steps)
- [Report template](#report-template)
- [Proposed edits](#proposed-edits)
- [Apply after a yes](#apply-after-a-yes)

## Steps

Copy this checklist into your task list and tick items off. It is your own
tracking; the reply is the drift report alone. Steps 2 to 6 each run
only for a changed source, as step 1 decides; step 9 runs only after a yes.

```text
- [ ] 1. Sources fetched and hashes compared
- [ ] 2. Article: live headings listed
- [ ] 3. Article: headings and anchors compared
- [ ] 4. Article: rules compared
- [ ] 5. Skills page: OS-04 fields compared
- [ ] 6. Other changed pages: OS rules compared
- [ ] 7. Drift report assembled
- [ ] 8. Drift report checked and sent
- [ ] 9. Approved edits applied and verified
```

1. Fetch every source and compare it with [source-hashes.md](source-hashes.md):

   ```bash
   uv run --script <skill>/scripts/source_hashes.py "$TMPDIR/skill-sources"
   ```

   It creates the folder, saves each source under its File name, and prints
   JSON: `all_unchanged`, the file lists `changed`, `unreachable`,
   `unchanged`, and per source `status`, live `sha256`, and `error`. Status
   `fetched` marks a file saved for a later step and never compared; leave
   it out of every count. Exit 2 is a usage or table error, explained on
   stderr. Then:

   - `all_unchanged` is true? Nothing differs. Skip steps 2 to 6 and go to
     step 7 for the no-drift report.
   - A file is `unreachable`? Run the command once more. Still unreachable:
     download that URL into the same folder under the same File name with
     any tool that saves the raw bytes, then rerun the command with
     `--offline` added. A web fetch tool that summarises or reformats a page
     does not give raw bytes; do not use it here. A source that stays
     unreachable is reported as not checked, with its error, never as
     unchanged. When `best-practices.md` stays unreachable, report that and
     stop.
   - `best-practices.md` is `changed`? Do steps 2 to 4.
   - `claude-code-skills.md` is `changed`? Do steps 5 and 6 for it.
   - Any other file is `changed`? Do step 6 for it.
2. List the article's headings and their anchors:

   ```bash
   uv run --script <skill>/scripts/headings.py "$TMPDIR/skill-sources/best-practices.md"
   uv run --script <skill>/scripts/headings.py --ids "$TMPDIR/skill-sources/best-practices.html"
   ```

   The first prints `H<level> <heading>` per H2 to H4 heading outside code
   fences; the second, `H<level> <id>` per H2 to H4 element with a slug id,
   in page order. Exit 0 means success; exit 2 reports usage or
   unreadable-input details on stderr. If the helper stays unavailable, list
   the headings and ids by hand in the same format. When
   `best-practices.html` is unreachable, report the anchors as not checked,
   with the error, and continue.
3. Compare the headings with the table in
   [article-headings.md](article-headings.md). Classify each difference as
   **added**, **removed**, **renamed** (same position and substance, new
   wording), or **moved**. Then check anchors: every value in the table's
   Anchor column and every `#<anchor>` in the Source lines of
   [best-practices-rules.md](best-practices-rules.md) must appear in the live
   id list. Report each one that does not as **anchor changed**, with the
   live id of the same heading when there is one.
4. For every section, compare its recommendations, limits, and wording
   strength (must, should, consider) with the catalogue rules that cite that
   section. Classify each difference as a **new rule**, a **changed rule** (new
   limit, level, or scope), or a **dropped rule**. The skill keeps no copy
   of the earlier article, only its hash: an article that changed without
   touching a heading, anchor, or rule is reported as changed with no rule
   difference.
5. In `claude-code-skills.md`, list the Field column of the table under the
   "Frontmatter reference" heading. Each field missing from OS-04's Rule
   line, or listed there but gone from the table, makes OS-04 a **changed
   rule**. When the file is unreachable, report OS-04 as not checked, with
   the error.
6. For each other changed page, find the rules in
   [other-official-sources.md](other-official-sources.md) whose Source lines
   name it. For each such rule:

   - check that every cited `#<anchor>` still matches a heading of the page
     (list a Markdown page's headings with `headings.py`), and that a cited
     `#L<line>` still holds the check the rule describes;
   - compare the rule's Rule, Why, Pass when, and Fail when lines with what
     the page now states. A different limit, scope, or host behaviour makes
     it a **changed rule**. When the cited section no longer states the
     requirement, search the rest of the page and every other page in the
     rule's Source line. Found elsewhere: a **changed rule** with corrected
     Source links. Stated on none of them: a **dropped rule**; name the
     places you searched. A page that is not checked never drops a rule.

   Propose a **new rule** only for a hard requirement that the page states
   and no rule covers; advice stays out, as the catalogue's Snapshot section
   defines. Where the changed page disagrees with the article, propose no
   rule against the article; add the case to Settled divergences instead. A
   page that changed without touching any cited rule is reported as changed
   with no rule difference.
7. Assemble the report in the user's conversation language, using the
   [Report template](#report-template) (headings and prose translated; rule
   IDs and heading quotes unchanged). When any source changed, print the
   table for the report's last section:

   ```bash
   uv run --script <skill>/scripts/source_hashes.py "$TMPDIR/skill-sources" --offline --print-table
   ```

8. Check the report: each count equals the rows of its table; every new ID is
   unused, including by retired rules, and above the highest ID of its
   catalogue; every changed rule keeps its ID; every proposal carries all the
   fields and updates listed below. Fix any mismatch and check again before
   sending. When the report proposes edits, end it with one question: apply
   them to `<copy>`? Then wait. `<copy>` is the source copy that the user
   names, else this skill's own folder; for an installed folder, add that the
   next install or update of the skill replaces the edits.
9. After a yes in the chat, follow [Apply after a yes](#apply-after-a-yes).
   Without one, change no file.

## Report template

```markdown
# Snapshot drift: <snapshot date> vs live (<fetch date>)

Sources: <n> unchanged, <n> changed, <n> not checked
Headings: <n> added, <n> removed, <n> renamed, <n> moved, <n> anchors changed
Rules: <n> new, <n> changed, <n> dropped

## Source changes
| Source | Status | Rules that cite it |

## Heading changes
| Change | Snapshot heading | Live heading | Position |

## Rule changes
| Change | Rule | What changed | Proposed catalogue edit |

## Source hashes
<the printed table>
```

Position is the heading's row number in the live order. `<snapshot date>` is the Snapshot date line of
[best-practices-rules.md](best-practices-rules.md#snapshot); `<fetch date>`
is today's date.

When nothing differs, keep the title and the three count lines with zeros,
replace the sections with one line, "No drift since <snapshot date>"
(translated), and propose nothing. When a source was not checked, list it
under Source changes with its error even if nothing else differs.

## Proposed edits

Proposed edits follow the catalogue's own conventions:

- A new rule takes the next unused ID, with type, level, applies-to, Section
  or Hosts, Source (the live anchor of each cited section), pass condition,
  fail condition, and fix. Make it mechanical only when a script can decide
  it without false positives; otherwise judgment.
- A changed rule keeps its ID; show the old and new text of the changed line.
- A dropped rule moves to **Retired rules** with the date and reason; its ID
  is never reused.
- Every report with a changed source, even one with no heading or rule
  difference, also proposes an update of each place that holds a snapshot
  value:
  - the table in `source-hashes.md`, replaced by the printed table, and the
    snapshot date of both catalogues, set to the fetch date only when no source
    is unchecked (the printed table keeps the stored hash of an unchecked
    source);
  - the changed catalogue's Snapshot section: rule count, type and level
    counts, and the mechanical-rule list;
  - the catalogue's contents list and section headings, which carry ID ranges;
  - the heading table, its Anchor column, and its rule column in
    `article-headings.md`;
  - every Source line that holds a changed anchor;
  - the rule set in `scripts/check_mechanical.py`, for any new or retired
    mechanical rule, and its `EVALUATION_RULES` list, for any new or retired
    rule that applies to evaluation material;
  - for a retired rule that the checker can report under `not_applicable`: that
    entry in `scripts/check_mechanical.py`, its reason in `SKILL.md` Audit
    step 1, and its `na_` label in `assets/labels.json`;
  - for a changed OS-04, its Rule line in `other-official-sources.md` and
    `KNOWN_KEYS` in `scripts/check_mechanical.py`, with the same fields.

  `SKILL.md` and its report template hold no rule count, ID range, or date;
  they read these from the catalogue at run time. A proposal keeps it that
  way. Derive the proposals from the catalogues and the fetched documents,
  never from a script's source.

## Apply after a yes

1. Make exactly the edits the user approved, in `<copy>`, and nothing else.
   Open a script only for an approved edit that names it. When the user takes
   only some edits, keep the stored hash of every source with a refused edit
   and both snapshot dates, so that the next refresh shows the rest again.
2. Verify with the scripts of `<copy>`, and fix a failure before you report:

   ```bash
   uv run --script <copy>/scripts/source_hashes.py "$TMPDIR/skill-sources" --offline
   uv run --script <copy>/scripts/judgment_rules.py <copy> > "$TMPDIR/rules.txt"
   ```

   The first lists under `changed` only sources whose hash you kept. The
   second exits 0, and `rules.txt` holds the new and changed judgment rules.
3. Reply with the files changed, the IDs of the new, changed, and retired
   rules, and the snapshot date now in force.

When `<copy>` cannot be written, change nothing, say so, and ask for a source
copy to edit.
