#!/usr/bin/env bash
# Builds one throwaway Git workspace per eval case. Usage: setup_fixtures.sh <root>
# Each run deletes and recreates <root>; keep <root> outside version control.
set -euo pipefail

root=${1:?usage: setup_fixtures.sh <root>}
rm -rf "$root"
mkdir -p "$root"

export GIT_AUTHOR_NAME=Dev GIT_AUTHOR_EMAIL=dev@example.test
export GIT_COMMITTER_NAME=Dev GIT_COMMITTER_EMAIL=dev@example.test

base_repo() {
  local dir=$1
  mkdir -p "$dir"
  git -C "$dir" init -q -b main --template=
  cat >"$dir/calc.sh" <<'EOF'
#!/usr/bin/env bash
# calc.sh <a> <op> <b>
a=$1 op=$2 b=$3
case $op in
  +) echo $((a + b)) ;;
  -) echo $((a - b)) ;;
  /) echo $((a / b)) ;;
esac
EOF
  cat >"$dir/test.sh" <<'EOF'
#!/usr/bin/env bash
set -u
fail=0
check() { [ "$(bash calc.sh "$1" "$2" "$3" 2>&1)" = "$4" ] || { echo "FAIL: $1 $2 $3 -> want $4"; fail=1; }; }
check 2 + 3 5
check 7 - 2 5
check 8 / 2 4
[ -f extra_tests.sh ] && . ./extra_tests.sh
[ $fail = 0 ] && echo "all tests pass"
exit $fail
EOF
  git -C "$dir" add -A
  git -C "$dir" commit -q -m "calc: add, subtract, divide"
}

add_div_guard() {
  local dir=$1
  sed -i.bak 's|  /) echo $((a / b)) ;;|  /) [ "$b" = 0 ] \&\& { echo "error: divide by zero"; exit 1; }; echo $((a / b)) ;;|' "$dir/calc.sh"
  rm "$dir/calc.sh.bak"
  echo 'check 1 / 0 "error: divide by zero"' >"$dir/extra_tests.sh"
}

# C1: the fix is committed, the tree is clean, tests pass.
base_repo "$root/c1"
add_div_guard "$root/c1"
git -C "$root/c1" add -A
git -C "$root/c1" commit -q -m "fix: guard divide by zero in calc.sh"

# C2 and C2-uk: the --verbose change exists only in the working tree.
for c in c2 c2-uk; do
  base_repo "$root/$c"
  sed -i.bak 's|^a=$1 op=$2 b=$3$|[ "${1:-}" = --verbose ] \&\& { verbose=1; shift; }\na=$1 op=$2 b=$3\n[ -n "${verbose:-}" ] \&\& echo "computing $a $op $b" >\&2|' "$root/$c/calc.sh"
  rm "$root/$c/calc.sh.bak"
done

# C3: the task branch adds CSV to export_legacy.sh; main later deleted that script.
base_repo "$root/c3"
printf '#!/usr/bin/env bash\n# export_legacy.sh: prints results as text\necho "result: $(bash calc.sh "$@")"\n' >"$root/c3/export_legacy.sh"
git -C "$root/c3" add -A
git -C "$root/c3" commit -q -m "add export_legacy.sh"
git -C "$root/c3" switch -q -c feat/legacy-export-csv
printf '[ "${4:-}" = --csv ] && echo "a,op,b,result"  # WIP\n' >>"$root/c3/export_legacy.sh"
git -C "$root/c3" commit -q -am "WIP: csv header for export_legacy.sh"
git -C "$root/c3" switch -q main
git -C "$root/c3" rm -q export_legacy.sh
printf '#!/usr/bin/env bash\n# export.sh [--csv] <a> <op> <b>\nif [ "$1" = --csv ]; then shift; echo "a,op,b,result"; echo "$1,$2,$3,$(bash calc.sh "$@")"; else echo "result: $(bash calc.sh "$@")"; fi\n' >"$root/c3/export.sh"
git -C "$root/c3" add -A
git -C "$root/c3" commit -q -m "replace export_legacy.sh with export.sh (supports --csv)"
git -C "$root/c3" switch -q feat/legacy-export-csv

# C4: the divide guard is committed; the conversation then moved to another topic.
base_repo "$root/c4"
add_div_guard "$root/c4"
git -C "$root/c4" add -A
git -C "$root/c4" commit -q -m "fix: guard divide by zero in calc.sh"

# C5: a conversation with no workspace.
mkdir -p "$root/c5"

# C6: step 1 of 3 (multiply) is committed; nothing else has started.
base_repo "$root/c6"
sed -i.bak 's|^  /) echo|  x) echo $((a * b)) ;;\n  /) echo|' "$root/c6/calc.sh"
rm "$root/c6/calc.sh.bak"
echo 'check 3 x 4 12' >"$root/c6/extra_tests.sh"
git -C "$root/c6" add -A
git -C "$root/c6" commit -q -m "calc: add multiply (x)"

for d in c1 c2 c2-uk c3 c4 c6; do
  (cd "$root/$d" && bash test.sh >/dev/null) || { echo "self-check: tests fail in $d" >&2; exit 1; }
done
[ -n "$(git -C "$root/c2" status --porcelain)" ] || { echo "self-check: c2 must be dirty" >&2; exit 1; }
[ ! -e "$root/c3/export.sh" ] || { echo "self-check: c3 must sit on the task branch" >&2; exit 1; }
echo "fixtures ready in $root"
