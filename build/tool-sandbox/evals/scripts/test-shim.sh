#!/bin/sh
# Builds a real fixture tool from the shipped templates and proves the
# isolation contract from inside the container: jq through mise, file through
# apt, plus sh exposed only so the test can probe the sandbox.
#
# Needs a running engine, network for the build and `mise lock`, and host mise.
# Skips (exit 0) when the engine is down.
# SC2015: pass() always returns 0. SC2016: the probes expand inside the container.
# shellcheck disable=SC2015,SC2016
set -u

repository="$(cd "$(dirname "$0")" && pwd)"
repository="${repository%/build/*}"
public_layout="$repository/skills/tool-sandbox"
for skill in "$public_layout" "$repository"/skills/*/tool-sandbox; do
  [ -f "$skill/SKILL.md" ] && break
done
mise_version_that_reads_the_lock="$(mise --version | awk '{print $1}')"
mise_version="${MISE_IMAGE_VERSION:-$mise_version_that_reads_the_lock}"
jq_version="1.8.1"

if ! docker info >/dev/null 2>&1; then
  echo "SKIP container engine is not running"
  exit 0
fi

work="$(mktemp -d "${TMPDIR:-/tmp}/tool-sandbox-shim.XXXXXX")"
work="$(cd "$work" && pwd -P)"
proj="$work/my proj [1] *"
tool="$proj/tools/demo"
failures=0
pass() { echo "ok   $1"; }
fail() { echo "FAIL $1"; [ -n "${2:-}" ] && printf '%s\n' "$2" | sed 's/^/     /'; failures=$((failures + 1)); }
volume="tool-sandbox-shim-$$"
cleanup() {
  docker volume rm "$volume" >/dev/null 2>&1
  docker image ls --format '{{.Repository}}:{{.Tag}}' --filter 'reference=tool-sandbox/demo-*' | xargs -r docker image rm >/dev/null 2>&1
  rm -rf "$work"
}
trap cleanup EXIT

digest() { docker buildx imagetools inspect "$1" | sed -n 's/^Digest: *//p' | head -n 1; }
base="debian:trixie-slim@$(digest debian:trixie-slim)"
mise_image="ghcr.io/jdx/mise:$mise_version@$(digest "ghcr.io/jdx/mise:$mise_version")"
policy="$(docker run --rm "$base" sh -c 'apt-get update -qq && apt-cache policy ca-certificates file')"
candidate() { printf '%s\n' "$policy" | sed -n "/^$1:/,/Candidate/s/^ *Candidate: *//p"; }
ca_version="$(candidate ca-certificates)"
file_version="$(candidate file)"

mkdir -p "$tool/bin" "$work/my tmp" "$work/a secret"
cp "$skill/assets/shim.sh" "$skill/assets/build.sh" "$tool/"
cp "$skill/assets/tool.env.template" "$tool/tool.env"
printf 'SMOKE=sh -c true\n' >>"$tool/tool.env"
cp "$skill/assets/README.template.md" "$tool/README.md"
sed -e "s|debian:trixie-slim@sha256:<base-digest>|$base|g" \
  -e "s|ca-certificates=<version>|ca-certificates=$ca_version|" \
  -e "s|<pkg>=<version>|file=$file_version|" \
  -e "s|ghcr.io/jdx/mise:<mise-version>@sha256:<mise-digest>|$mise_image|" \
  -e "s|for cmd in <cmd> ...;|for cmd in jq;|" \
  "$skill/assets/Dockerfile.template" >"$tool/Dockerfile"
printf '[tools]\n"aqua:jqlang/jq" = "%s"\n' "$jq_version" >"$tool/mise.toml"
for c in jq file sh; do ln -s ../shim.sh "$tool/bin/$c"; done
echo "top secret" >"$work/a secret/key"

if out="$(sh "$tool/build.sh" --lock 2>&1)"; then pass "mise.lock generated for linux-x64 and linux-arm64"; else fail "lock" "$out"; fi
grep -q 'platforms.linux-arm64' "$tool/mise.lock" && grep -q 'platforms.linux-x64' "$tool/mise.lock" \
  || fail "lock lacks a Linux platform" "$(cat "$tool/mise.lock" 2>/dev/null)"

mv "$tool/mise.lock" "$work/lock.before"
user_mise="$work/user mise"; mkdir -p "$user_mise/state" "$user_mise/cache"
printf 'min_version = "2099.1.1"\n' >"$user_mise/config.toml"
printf 'override_config_filenames = ["other.toml"]\n' >"$user_mise/miserc.toml"
printf '[env]\n_.path = ["{{config_root}}/tools/demo/bin"]\n' >"$proj/.mise.toml"
out="$(MISE_CONFIG_DIR="$user_mise" MISE_GLOBAL_CONFIG_FILE="$user_mise/config.toml" MISE_STATE_DIR="$user_mise/state" MISE_CACHE_DIR="$user_mise/cache" \
  sh "$tool/build.sh" --lock 2>&1)"; status=$?
written="$(find "$user_mise/state" "$user_mise/cache" -type f)"
[ "$status" -eq 0 ] && [ -z "$written" ] && cmp -s "$tool/mise.lock" "$work/lock.before" \
  && pass "lock ignores the mise config of the project and of the user, and writes nothing to the user's mise" \
  || fail "lock isolation (exit $status)" "$out $written"

if out="$(sh "$tool/build.sh" 2>&1)"; then pass "build + smoke"; else fail "build + smoke" "$(printf '%s\n' "$out" | tail -n 30)"; fi
image="$(sh "$tool/build.sh" --hash)"

call_from_project() { cmd="$1"; shift; (cd "$proj" && TMPDIR="$work/my tmp" "$tool/bin/$cmd" "$@" 2>&1); }

out="$(call_from_project jq --version)"
[ "$out" = "jq-$jq_version" ] && pass "jq from mise: $out" || fail "jq version" "$out"
out="$(call_from_project file --version)"
case "$out" in file-*) pass "file from apt: $(printf '%s' "$out" | head -n 1)" ;; *) fail "file version" "$out" ;; esac
out="$(printf '{"a":1}' | (cd "$proj" && TMPDIR="$work/my tmp" "$tool/bin/jq" .a))"
[ "$out" = "1" ] && pass "stdin reaches the container" || fail "stdin" "$out"

out="$(call_from_project sh -c 'ls /sys/class/net')"
[ "$out" = "lo" ] && pass "no network: only loopback" || fail "network isolation" "$out"
out="$(call_from_project sh -c 'touch /probe 2>&1 && echo WROTE')"
case "$out" in *WROTE*) fail "root filesystem is writable" "$out" ;; *) pass "root filesystem is read-only" ;; esac
call_from_project sh -c 'echo made-here > "$PWD/out.txt"' >/dev/null
[ "$(cat "$proj/out.txt" 2>/dev/null)" = "made-here" ] && pass "working directory is writable from inside" \
  || fail "working directory not writable"
out="$(call_from_project sh -c "cat '$work/a secret/key' 2>&1 || echo HIDDEN")"
case "$out" in *HIDDEN*) pass "paths outside \$PWD and \$TMPDIR are invisible" ;; *) fail "secret visible" "$out" ;; esac
out="$(cd "$proj" && TMPDIR="$work/my tmp" TOOL_MOUNTS="$work/a secret" "$tool/bin/sh" -c "cat '$work/a secret/key'" 2>&1)"
[ "$out" = "top secret" ] && pass "TOOL_MOUNTS widens one call" || fail "TOOL_MOUNTS" "$out"
out="$(call_from_project sh -c 'id -u; grep -E "Cap(Eff|Bnd)" /proc/self/status | tr -d "[:space:]"')"
[ "$out" = "$(printf '%s\nCapEff:0000000000000000CapBnd:0000000000000000' "$(id -u)")" ] && pass "the tool runs as the caller and can have no capabilities" || fail "rights inside" "$out"
out="$(call_from_project sh -c 'stat -c %u out.txt')"
[ "$out" = "$(id -u)" ] && [ -n "$(find "$proj/out.txt" -user "$(id -u)")" ] \
  && pass "a file that the tool writes belongs to the caller, inside and on the host" || fail "owner of a written file" "$out $(ls -ln "$proj/out.txt")"
printf 'TMPFS=/var/cache:size=1m\nTMPFS=/colon:\nTMPFS=/private:mode=700\n' >>"$tool/tool.env"
out="$(call_from_project sh -c 'for dir in /tmp /run "$HOME" /var/cache /colon /private; do echo x >"$dir/probe" && echo "$dir"; done; stat -c %a /private')"
[ "$out" = "$(printf '/tmp\n/run\n/home/tool\n/var/cache\n/colon\n/private\n700')" ] && pass "/tmp, /run, HOME and each TMPFS path are writable on the read-only root, and mode=700 stays" || fail "scratch paths" "$out"
docker run --rm -v "$volume:/foreign" "$base" sh -c 'echo before >/foreign/file && chown -R 1234:1234 /foreign && chmod 700 /foreign && chmod 600 /foreign/file'
root_caller="$work/root caller"; mkdir "$root_caller"
printf '#!/bin/sh\necho 0\n' >"$root_caller/id"
printf '#!/bin/sh\n[ "$1" = run ] || exec "%s" "$@"\nshift\nexec "%s" run -v "%s:/foreign" "$@"\n' "$(command -v docker)" "$(command -v docker)" "$volume" >"$root_caller/docker"
chmod +x "$root_caller/id" "$root_caller/docker"
out="$(PATH="$root_caller:$PATH"; call_from_project sh -c 'id -u; stat -c %u /foreign/file; echo after >>/foreign/file; cat /foreign/file; touch /foreign/new && echo created; grep CapEff /proc/self/status | tr -d "[:space:]"')"
[ "$out" = "$(printf '0\n1234\nbefore\nafter\ncreated\nCapEff:0000000000000002')" ] && pass "a root caller reads and writes files of another owner, with that one capability" || fail "root caller" "$out"
out="$(call_from_project sh -c 'readlink -f "$(command -v jq)"')"
case "$out" in
  /opt/mise/installs/*) pass "jq runs from its install dir, mise not on the call path" ;;
  *) fail "jq resolves through mise" "$out" ;;
esac
left="$(docker ps -a --filter "ancestor=$image" -q | wc -l | tr -d ' ')"
[ "$left" = "0" ] && pass "no containers left behind" || fail "containers left: $left"

printf 'STDIN=off\n' >>"$tool/tool.env"
out="$(echo leaked | (cd "$proj" && TMPDIR="$work/my tmp" "$tool/bin/sh" -c 'cat; echo end') 2>&1)"
[ "$out" = "end" ] && pass "STDIN=off keeps host stdin out" || fail "STDIN=off" "$out"

printf '# edit\n' >>"$tool/mise.toml"
out="$(call_from_project jq --version)"; status=$?
case "$out" in
  *"image for current definition missing: run mise run demo-build"*) pass "stale definition refused (exit $status)" ;;
  *) fail "stale image used after mise.toml edit" "$out" ;;
esac

copying="$proj/tools/demo-copying"; mkdir -p "$copying/bin"
cp "$skill/assets/shim.sh" "$skill/assets/build.sh" "$copying/"
: >"$copying/tool.env"
ln -s ../shim.sh "$copying/bin/od"
printf 'FROM %s\n' "$base" >"$copying/Dockerfile"
out="$(sh "$copying/build.sh" 2>&1)" || fail "tool without a fourth file" "$out"
old_image="$(sh "$copying/build.sh" --hash)"
mkdir "$copying/fonts"; printf '\377\376\000\001' >"$copying/fonts/a.ttf"; echo rule >"$copying/a.rules"
while IFS= read -r instruction; do
  printf 'FROM %s\n%s\n' "$base" "$instruction" >"$copying/Dockerfile"
  out="$(sh "$copying/build.sh" 2>&1)"; status=$?
  [ "$status" -ne 0 ] && printf '%s\n' "$out" | grep -qF 'also holds [a.rules] [fonts]' && docker image inspect "$old_image" >/dev/null 2>&1 \
    && pass "a fourth file stops the build and the old image stays: $instruction" || fail "$instruction (exit $status)" "$out"
done <<'EOF'
COPY fonts /etc/fonts
COPY . /context
COPY *.rules /context/
RUN --mount=type=bind,target=/b cp -r /b /context
EOF
rm -r "$copying/fonts" "$copying/a.rules"
printf 'FROM %s\nCOPY <<END /file.b64\n%s\nEND\nRUN base64 -d /file.b64 >/way-out\n' "$base" "$(printf '\377\376\000\001' | base64)" >"$copying/Dockerfile"
out="$(sh "$copying/build.sh" 2>&1)" || fail "content inside the Dockerfile" "$out"
out="$(cd "$proj" && TMPDIR="$work/my tmp" "$copying/bin/od" -An -tx1 /way-out 2>&1)"
[ "$out" = " ff fe 00 01" ] && pass "the way out of the message keeps each byte of a binary file" || fail "binary content" "$out"

if [ "$failures" -eq 0 ]; then echo "all passed"; else echo "$failures failed"; fi
[ "$failures" -eq 0 ]
