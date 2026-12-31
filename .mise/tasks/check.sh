#!/usr/bin/env bash
#MISE description="Check for new comments, the plugin files and the frontmatter of each skill, and run the self-tests of the eval scripts"

set -euo pipefail

node .mise/scripts/check_comments.mjs
node .mise/scripts/check_plugins.mjs

# The skills CLI and kasetto read name and description; each skill also carries a quoted metadata.version.
status=0
count=0
for file in skills/*/SKILL.md; do
  [ -e "$file" ] || break
  count=$((count + 1))
  awk -v file="$file" -v dir="$(basename "$(dirname "$file")")" '
    NR == 1 { if ($0 != "---") exit; next }
    $0 == "---" { closed = 1; exit }
    /^[^ \t]/ { desc = 0; meta = 0 }
    /^name:/ { name = $2; gsub(/"/, "", name) }
    /^description:/ { v = $0; sub(/^description:[ \t]*/, "", v); if (v != "" && v !~ /^[>|][-+]?$/) has_desc = 1; else desc = 1 }
    desc && /^[ \t]+[^ \t]/ { has_desc = 1 }
    /^metadata:/ { meta = 1 }
    meta && /^[ \t]+version:[ \t]*"[^"]+"[ \t]*$/ { version = 1 }
    END {
      if (!closed) { print file ": no YAML frontmatter"; exit 1 }
      if (name != dir) { print file ": name \"" name "\" must match the folder \"" dir "\""; bad = 1 }
      if (!has_desc) { print file ": description is missing or empty"; bad = 1 }
      if (!version) { print file ": metadata.version is missing or not a quoted string"; bad = 1 }
      exit bad
    }
  ' "$file" || status=1
done

if [ "$count" -eq 0 ]; then
  echo "No skills/*/SKILL.md found" >&2
  exit 1
fi
[ "$status" -eq 0 ] || exit "$status"
echo "$count skills passed"

uv run --quiet --script build/reply-contract/evals/check_reply.py --self-test
uv run --quiet --script build/ste-docs/evals/check_ste.py --self-test
uv run --quiet --script build/ste-docs/evals/check_cases.py --self-test
bash build/interview-helper-builder/evals/scripts/test_generator.sh
audit=build/auditing-skill-best-practices/evals/scripts
for test in check_mechanical render_review_page render_report stale_scope source_hashes; do
  uv run --quiet --script "$audit/test_$test.py"
done
node "$audit/test_review_page_logic.cjs"
sh build/tool-sandbox/evals/scripts/test-check.sh
