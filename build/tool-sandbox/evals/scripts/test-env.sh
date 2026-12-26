#!/bin/sh
# C20: fills the shipped Compose template for each network choice and parses
# it. With a running engine it also builds a tiny environment, proves the
# isolation from inside, and proves that removal leaves nothing.
# The parse part needs no engine. The engine part skips when the engine is down.
# SC2015: pass() always returns 0.
# shellcheck disable=SC2015
set -u

repository="$(cd "$(dirname "$0")" && pwd)"
repository="${repository%/build/*}"
public_layout="$repository/skills/tool-sandbox"
for skill in "$public_layout" "$repository"/skills/*/tool-sandbox; do
  [ -f "$skill/SKILL.md" ] && break
done
template="$skill/assets/compose.template.yaml"
work="$(mktemp -d "${TMPDIR:-/tmp}/tool-sandbox-env.XXXXXX")"
work="$(cd "$work" && pwd -P)"
name="sandbox-envtest-$$"
failures=0
pass() { echo "ok   $1"; }
fail() { echo "FAIL $1"; [ -n "${2:-}" ] && printf '%s\n' "$2" | tail -n 25 | sed 's/^/     /'; failures=$((failures + 1)); }
cleanup() {
  [ -f "$work/none/sandbox/compose.yaml" ] && docker info >/dev/null 2>&1 &&
    docker compose -f "$work/none/sandbox/compose.yaml" down --rmi local --volumes --remove-orphans >/dev/null 2>&1
  rm -rf "$work"
}
trap cleanup EXIT

make_project_with_network() {
  mkdir -p "$work/$1/sandbox"
  printf 'FROM debian:trixie-slim\nWORKDIR /work\nRUN mkdir -p /work/deps && echo built > /work/deps/marker\n' >"$work/$1/sandbox/Dockerfile"
  sed -e "s/sandbox-<project>/$name/" \
    -e 's|# - <deps>:/work/<deps-dir>|- deps:/work/deps|' \
    -e 's|^# volumes:|volumes:|' -e 's|^#   <deps>:|  deps:|' "$template" >"$work/$1/sandbox/compose.yaml"
  case "$1" in
    none) sed -i.bak -e 's|^    # network_mode: none.*|    network_mode: none|' "$work/$1/sandbox/compose.yaml" ;;
    internal) sed -i.bak -e 's|^    # networks: \[internal\].*|    networks: [internal]|' \
      -e 's|^# networks:.*|networks:|' -e 's|^#   internal:|  internal:|' -e 's|^#     internal: true|    internal: true|' "$work/$1/sandbox/compose.yaml" ;;
    open) sed -i.bak -e 's|^    # ports: .*|    ports: ["127.0.0.1:18080:18080"]|' "$work/$1/sandbox/compose.yaml" ;;
  esac
}

for choice in none internal open; do
  make_project_with_network "$choice"
  out="$(docker compose -f "$work/$choice/sandbox/compose.yaml" config 2>&1)" &&
    pass "template parses: $choice" || fail "template parses: $choice" "$out"
done
docker compose -f "$work/open/sandbox/compose.yaml" config | grep 'host_ip: 127.0.0.1' >/dev/null &&
  pass "open publishes on 127.0.0.1 only" || fail "open publishes on 127.0.0.1 only"
head -n 1 "$template" | grep -qx '# managed-by: tool-sandbox' && pass "marker on line 1" || fail "marker on line 1"

if ! docker info >/dev/null 2>&1; then
  echo "SKIP engine part: container engine is not running"
  [ "$failures" -eq 0 ]; exit
fi

c="docker compose -f $work/none/sandbox/compose.yaml"
out="$($c build 2>&1 && $c up -d 2>&1)" && pass "build and start" || fail "build and start" "$out"
[ "$($c exec -T app cat /work/deps/marker 2>&1)" = built ] &&
  pass "named volume keeps the dependencies under the project mount" || fail "named volume keeps the dependencies"
$c exec -T app sh -c 'echo x > /work/from-container' && [ -f "$work/none/from-container" ] &&
  pass "project is mounted read-write" || fail "project is mounted read-write"
$c exec -T app sh -c 'test ! -e /var/run/docker.sock && test ! -d /Users && test ! -d "$1"' sh "$HOME" &&
  pass "no Docker socket and no host home inside" || fail "no Docker socket and no host home inside"
[ "$($c exec -T app sh -c 'ls /sys/class/net | grep -vx lo | wc -l' | tr -d ' ')" = 0 ] &&
  pass "network none: loopback only" || fail "network none: loopback only"
[ -n "$(docker image ls -q --filter label=com.docker.compose.project="$name")" ] &&
  pass "built image carries the project label" || fail "built image carries the project label"
$c exec -T app sh -c 'echo x > /work/sandbox/planted' 2>/dev/null &&
  fail "sandbox/ is read-only inside" || pass "sandbox/ is read-only inside"
$c down --rmi local --volumes --remove-orphans >/dev/null 2>&1
[ -z "$(docker compose ls -a -q --filter "name=^$name\$")" ] && pass "no Compose project left" || fail "no Compose project left"
[ -z "$(docker volume ls -q --filter label=com.docker.compose.project="$name")" ] && pass "no volume left" || fail "no volume left"
[ -z "$(docker image ls -q --filter label=com.docker.compose.project="$name")" ] && pass "no image left" || fail "no image left"

[ "$failures" -eq 0 ]
