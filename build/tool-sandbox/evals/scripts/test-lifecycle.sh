#!/bin/sh
# C4, C8, C13, C24, C28: an apt-only tool built from the templates, then a healthy
# check, the same tool in a second project, that project moved, an engine-down run,
# and an aged-out apt pin through build, check, and check --deep, finishing with
# the re-pin procedure.
# Needs a running engine and network. Skips (exit 0) when the engine is down.
# SC2015: pass() always returns 0.
# shellcheck disable=SC2015
set -u

repository="$(cd "$(dirname "$0")" && pwd)"
repository="${repository%/build/*}"
public_layout="$repository/skills/tool-sandbox"
for skill in "$public_layout" "$repository"/skills/*/tool-sandbox; do
  [ -f "$skill/SKILL.md" ] && break
done
check="$skill/scripts/check.sh"

if ! docker info >/dev/null 2>&1; then
  echo "SKIP container engine is not running"
  exit 0
fi

work="$(mktemp -d "${TMPDIR:-/tmp}/tool-sandbox-life.XXXXXX")"
work="$(cd "$work" && pwd -P)"
proj="$work/my proj [1]"
tool="$proj/tools/lc"
failures=0
pass() { echo "ok   $1"; }
fail() { echo "FAIL $1"; [ -n "${2:-}" ] && printf '%s\n' "$2" | tail -n 25 | sed 's/^/     /'; failures=$((failures + 1)); }
team="tool-sandbox-lc-team"
untagged=""
cleanup() {
  docker image rm "$team/second-tag:1" "$team/derived:1" "${untagged:-none}" >/dev/null 2>&1
  docker image ls --format '{{.Repository}}:{{.Tag}}' --filter 'reference=tool-sandbox/lc-*' | xargs -r docker image rm >/dev/null 2>&1
  rm -rf "$work"
}
trap cleanup EXIT

digest() { docker buildx imagetools inspect "$1" | sed -n 's/^Digest: *//p' | head -n 1; }
base="debian:trixie-slim@$(digest debian:trixie-slim)"
candidate() {
  docker run --rm "$base" sh -c "apt-get update -qq && apt-cache policy $1" | sed -n 's/^ *Candidate: *//p'
}
ca_version="$(candidate ca-certificates)"
file_version="$(candidate file)"

mkdir -p "$tool/bin"
cp "$skill/assets/shim.sh" "$skill/assets/build.sh" "$tool/"
cp "$skill/assets/tool.env.template" "$tool/tool.env"
cp "$skill/assets/README.template.md" "$tool/README.md"
drop_mise_block='/^# --- mise:/,/rm -rf \/tmp\/mise-cache/d'
sed -e "s|debian:trixie-slim@sha256:<base-digest>|$base|g" \
  -e "s|ca-certificates=<version>|ca-certificates=$ca_version|" \
  -e "s|<pkg>=<version>|file=$file_version|" \
  -e "$drop_mise_block" \
  "$skill/assets/Dockerfile.template" >"$tool/Dockerfile"
ln -s ../shim.sh "$tool/bin/file"
cat >"$proj/.mise.toml" <<'EOF'
[env]
_.path = ["{{config_root}}/tools/lc/bin"]

[tasks."lc-build"]
run = '"{{config_root}}/tools/lc/build.sh"'
EOF

if out="$(sh "$tool/build.sh" 2>&1)"; then pass "apt-only build + smoke"; else fail "apt-only build" "$out"; fi

out="$(sh "$check" "$proj" 2>&1)"; status=$?
if [ "$status" -eq 0 ] && printf '%s\n' "$out" | grep -q '^  healthy$' && printf '%s\n' "$out" | tail -n 1 | grep -q '^healthy$'; then
  pass "C13 check reports the tool and the project healthy (exit 0)"
else
  fail "C13 healthy check (exit $status)" "$out"
fi

out="$(sh "$check" --deep "$proj" 2>&1)"; status=$?
[ "$status" -eq 0 ] && printf '%s\n' "$out" | grep -q 'deep: pins resolve' && [ -z "$(docker image ls -q tool-sandbox-deep/lc)" ] \
  && pass "C13 deep check resolves the pins and leaves no throwaway image" || fail "C13 deep check (exit $status)" "$out"

cp -R "$proj" "$work/other"
printf '# other project\n' >>"$work/other/tools/lc/Dockerfile"
out="$(sh "$work/other/tools/lc/build.sh" 2>&1)" && sh "$check" "$proj" >/dev/null 2>&1 && sh "$check" "$work/other" >/dev/null 2>&1 \
  && pass "C24 the same tool in two projects: both stay healthy" || fail "C24 two projects" "$out"

old_image="$(sh "$work/other/tools/lc/build.sh" --hash)"
mv "$work/other" "$work/moved"
if out="$(sh "$work/moved/tools/lc/build.sh" 2>&1)"; then pass "C28 a moved project builds again"; else fail "C28 build after a move" "$out"; fi
live_image="$(sh "$tool/build.sh" --hash)"
docker tag "$live_image" "$team/second-tag:1"
printf 'FROM %s\nLABEL derived=1\n' "$live_image" | docker build -q -t "$team/derived:1" - >/dev/null 2>&1
untagged="$(printf 'FROM %s\nLABEL untagged=%s\n' "$base" "$$" | docker build -q --label "tool-sandbox.directory=$work/gone/tools/lc" - 2>/dev/null)"
untagged="$(printf '%.12s' "${untagged#sha256:}")"
out="$(sh "$check" "$proj" 2>&1)"; status=$?
remove="$(printf '%s\n' "$out" | grep -F -A 1 "LEFTOVER $old_image " | sed -n 's/^  remove: //p')"
[ "$status" -eq 0 ] && [ "$remove" = "docker image rm $old_image" ] \
  && pass "C28 check names the old image with its remove command and stays healthy" || fail "C28 leftover image (exit $status)" "$out"
named_live=""
for image in "$live_image" "$(sh "$work/moved/tools/lc/build.sh" --hash)"; do
  case "$out" in *"LEFTOVER $image "*) named_live="$named_live $image" ;; esac
done
[ -z "$named_live" ] && pass "C28 check names no image of a live project" || fail "C28 live images named:$named_live" "$out"
docker image inspect "$team/second-tag:1" "$team/derived:1" >/dev/null 2>&1 && case "$out" in *"$team"*) false ;; esac \
  && pass "C28 check names neither the user's second tag nor the user's tagged image built from a tool image" || fail "C28 images of the user" "$out"
remove_untagged="$(printf '%s\n' "$out" | grep -F -A 1 "LEFTOVER $untagged " | sed -n 's/^  remove: //p')"
[ -n "$untagged" ] && [ "$remove_untagged" = "docker image rm $untagged" ] && pass "C28 check names an untagged leftover image" || fail "C28 untagged image $untagged" "$out"
$remove >/dev/null 2>&1
$remove_untagged >/dev/null 2>&1
out="$(sh "$check" "$proj" 2>&1)"
case "$out" in *"$old_image"* | *"LEFTOVER $untagged "*) fail "C28 the remove commands" "$out" ;; *) pass "C28 the remove commands end the report" ;; esac

nodocker="$work/nodocker"
mkdir -p "$nodocker"
for t in sh sed grep cmp readlink basename dirname tr cut sha256sum shasum cat printf uname; do
  p="$(command -v "$t" 2>/dev/null)" && ln -s "$p" "$nodocker/$t"
done
out="$(PATH="$nodocker" sh "$tool/build.sh" 2>&1)"; status=$?
if [ "$status" -ne 0 ] && printf '%s\n' "$out" | grep -q 'docker context ls'; then
  pass "C8 build points at docker context ls and exits $status"
else
  fail "C8 build with engine down (exit $status)" "$out"
fi
out="$(PATH="$nodocker" sh "$check" "$proj" 2>&1)"; status=$?
if [ "$status" -eq 1 ] && printf '%s\n' "$out" | grep -q 'container engine is not running'; then
  pass "C8 check reports the engine and exits 1"
else
  fail "C8 check with engine down (exit $status)" "$out"
fi
out="$(cd "$proj" && PATH="$nodocker" "$tool/bin/file" --version 2>&1)"; status=$?
if [ "$status" -eq 125 ] && printf '%s\n' "$out" | grep -q 'container engine is not running'; then
  pass "C8 shim reports the engine and exits 125"
else
  fail "C8 shim with engine down (exit $status)" "$out"
fi

repin_file() { sed -i.bak "s|file=$1|file=$2|" "$tool/Dockerfile" && rm -f "$tool/Dockerfile.bak"; }
repin_file "$file_version" 0.0.0-gone
out="$(sh "$tool/build.sh" 2>&1)"; status=$?
if [ "$status" -ne 0 ] && printf '%s\n' "$out" | grep -q "0.0.0-gone"; then
  pass "C4 build fails and names the missing version"
else
  fail "C4 build with an aged-out pin (exit $status)" "$out"
fi
out="$(sh "$check" "$proj" 2>&1)"
printf '%s\n' "$out" | grep -q 'image for the current definition is missing' \
  && pass "C4 default check: current image missing, no download" || fail "C4 default check" "$out"
out="$(sh "$check" --deep "$proj" 2>&1)"
printf '%s\n' "$out" | grep -q 'pins no longer resolve' && printf '%s\n' "$out" | grep -q 'update operation' \
  && pass "C4 deep check reports unresolvable pins with the update fix" || fail "C4 deep check" "$out"
repin_file 0.0.0-gone "$(candidate file)"
if out="$(sh "$tool/build.sh" 2>&1)" && sh "$check" "$proj" >/dev/null 2>&1; then
  pass "C4 re-pin restores build and a healthy check"
else
  fail "C4 re-pin" "$out"
fi
grep -q '0.0.0-gone' "$tool/Dockerfile" && fail "C4 old pin still present" || pass "C4 old pin gone"

if [ "$failures" -eq 0 ]; then echo "all passed"; else echo "$failures failed"; fi
[ "$failures" -eq 0 ]
