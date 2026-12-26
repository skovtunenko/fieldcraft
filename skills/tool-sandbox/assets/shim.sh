#!/bin/sh
# managed-by: tool-sandbox
# Runs the command named like the bin/ link that called it, inside this tool's
# pinned image. Keep this file byte-identical to the tool-sandbox asset;
# per-tool settings live in tool.env next to it.
#
# Disposable and immutable by default: --rm, read-only root filesystem, no
# network, scratch writes in RAM-backed tmpfs. Only the working directory and
# the caller's temp root are visible, each at its real path; widen per call with
# TOOL_MOUNTS="/path/one:/path/two", separated like PATH.
set -e

path_without_managed_tools() (
  set -f
  IFS=:
  kept=""
  for dir in $PATH; do
    [ -f "${dir:-$PWD}/../shim.sh" ] || kept="$kept:$dir"
  done
  printf '%s' "${kept#:}"
)
PATH="$(path_without_managed_tools)"

case "$(basename "$(dirname "$0")")" in
  bin) ;;
  *) echo "tool-sandbox: call a command through tools/<name>/bin/, not the shim itself" >&2; exit 2 ;;
esac

tool_dir="$(cd "$(dirname "$0")/.." && pwd)"
name="$(basename "$tool_dir")"
cmd="$(basename "$0")"

image="$(sh "$tool_dir/build.sh" --hash "$tool_dir")" || exit 125
if ! docker image inspect "$image" >/dev/null 2>&1; then
  if ! docker info >/dev/null 2>&1; then
    echo "tool-sandbox: container engine is not running; start the one this machine has (docker context ls names it)" >&2
  else
    echo "tool-sandbox: image for current definition missing: run mise run $name-build" >&2
  fi
  exit 125
fi

set -- "$image" "$cmd" "$@"

caller="$(id -u):$(id -g)"
tmpfs_of_the_caller() {
  printf '%s:uid=%s,gid=%s' "${1%%:*}" "${caller%:*}" "${caller#*:}"
  case "$1" in *:?*) printf ',%s' "${1#*:}" ;; esac
}

network=none
stdin=on
set -f
while IFS= read -r line || [ -n "$line" ]; do
  case "$line" in
    NETWORK=*) network="${line#NETWORK=}" ;;
    STDIN=*) stdin="${line#STDIN=}" ;;
    TMPFS=/*) set -- --tmpfs "$(tmpfs_of_the_caller "${line#TMPFS=}")" "$@" ;;
    PASS_ENV=*)
      for var in ${line#PASS_ENV=}; do
        case "$var" in
          *[!A-Za-z0-9_]* | [0-9]*) echo "tool-sandbox: bad PASS_ENV name '$var'" >&2; exit 2 ;;
        esac
        set -- -e "$var" "$@"
      done
      ;;
  esac
done <"$tool_dir/tool.env"
case "$network" in
  none | bridge) ;;
  *) echo "tool-sandbox: NETWORK must be none or bridge, got '$network'" >&2; exit 2 ;;
esac
case "$stdin" in
  on) set -- -i "$@" ;;
  off) ;;
  *) echo "tool-sandbox: STDIN must be on or off, got '$stdin'" >&2; exit 2 ;;
esac

tmp="${TMPDIR:-/tmp}"
tmp="${tmp%/}"

[ -d "$tmp" ] || tmp="$PWD"
mounted=":"
IFS=:
for dir in "$PWD" "$tmp" ${TOOL_MOUNTS:-}; do
  [ -n "$dir" ] || continue
  case "$dir" in
    *:*) echo "tool-sandbox: Docker cannot mount a path that holds a colon: $dir" >&2; exit 2 ;;
    /*) ;;
    *) echo "tool-sandbox: TOOL_MOUNTS and TMPDIR need absolute paths, got '$dir'" >&2; exit 2 ;;
  esac
  [ -d "$dir" ] || { echo "tool-sandbox: TOOL_MOUNTS names no directory: $dir (separate paths with a colon)" >&2; exit 2; }
  symlink_free="$( (cd "$dir" && pwd -P) 2>/dev/null || printf '%s' "$dir")"
  for at in "$dir" "$symlink_free"; do
    case "$mounted" in
      *":$at:"*) ;;
      *) mounted="$mounted$at:"; set -- -v "$at:$at" "$@" ;;
    esac
  done
done

case "$mounted" in
  *":/tmp:"*) ;;
  *) set -- --tmpfs /tmp:size=256m,mode=1777 "$@" ;;
esac

case "$caller" in 0:*) set -- --cap-add DAC_OVERRIDE "$@" ;; esac
if [ -t 0 ] && [ -t 1 ]; then set -- -t "$@"; fi

exec docker run --rm \
  --pull never \
  --read-only \
  --network "$network" \
  --security-opt no-new-privileges \
  --cap-drop ALL \
  --user "$caller" \
  --tmpfs /home/tool:size=512m,mode=1777 \
  --tmpfs /run:size=16m,mode=1777 \
  -e HOME=/home/tool \
  -w "$PWD" \
  "$@"
