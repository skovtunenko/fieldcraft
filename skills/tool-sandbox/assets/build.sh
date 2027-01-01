#!/bin/sh
# managed-by: tool-sandbox
# Builds and verifies this tool's image. Keep this file byte-identical to the
# tool-sandbox asset; per-tool settings live in tool.env next to it.
#
#   build.sh              build + tag + prune old tags + smoke every command
#   build.sh --smoke      smoke every command against the current image
#   build.sh --hash       print the image reference for the current definition
#   build.sh --deep       prove that the pins resolve: rebuild without cache
#                         into a throwaway tag
#   build.sh --lock       regenerate mise.lock for linux-x64 and linux-arm64
#
# An optional second argument names the tool directory; it defaults to the
# directory holding this file.
set -eu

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

mode="${1:-build}"
tool_dir="${2:-}"
[ -n "$tool_dir" ] || tool_dir="$(dirname "$0")"
tool_dir="$(cd "$tool_dir" && pwd -P)"
name="$(basename "$tool_dir")"

sha12() {
  if command -v sha256sum >/dev/null 2>&1; then digest="$(sha256sum)"; else digest="$(shasum -a 256)"; fi \
    || { echo "❌ sha256sum or shasum failed, so the image has no name" >&2; return 1; }
  printf '%.12s' "$digest"
}

repo="tool-sandbox/$name-$(printf '%s' "$tool_dir" | sha12)"
image_inputs="Dockerfile mise.toml mise.lock"

existing_inputs_in() {
  for input in $image_inputs; do
    if [ -e "$1/$input" ] || [ -L "$1/$input" ]; then printf '%s\n' "$input"; fi
  done
}

print_definition_in() {
  for input in $(existing_inputs_in "$1"); do
    printf '== %s\n' "$input"
    cat "$1/$input" || return 1
  done
}

image_of_definition_in() {
  definition="$(print_definition_in "$1" && printf .)" \
    || { echo "❌ cannot read the Dockerfile, mise.toml or mise.lock in $tool_dir, so the image has no name" >&2; return 1; }
  tag="$(printf '%s' "${definition%.}" | sha12)"
  printf '%s:%s\n' "$repo" "$tag"
}

only_names_outside_the_layout() {
  while IFS= read -r entry; do
    case "$entry" in
      Dockerfile | mise.toml | mise.lock | tool.env | shim.sh | build.sh | bin | README.md) ;;
      .DS_Store | ._* | *~ | .*.sw? | .\#* | \#*\#) ;;
      *) printf ' [%s]' "$entry" ;;
    esac
  done
}

refuse_files_that_the_image_would_lack() {
  entries="$(ls -A "$tool_dir")" || return 1
  lacking="$(printf '%s\n' "$entries" | only_names_outside_the_layout)"
  [ -n "$lacking" ] || return 0
  echo "❌ nothing was built: $tool_dir also holds$lacking, and the image gets only the Dockerfile, mise.toml and mise.lock. Move them out of this folder. Content that the image needs goes into the Dockerfile as base64: COPY <<EOF /file.b64, then RUN base64 -d /file.b64 >/path/in/image" >&2
  return 1
}

copy_inputs_to_context() {
  context="$(mktemp -d "${TMPDIR:-/tmp}/tool-sandbox-build.XXXXXX")"
  trap 'rm -rf "$context"' EXIT
  for input in $(existing_inputs_in "$tool_dir"); do cp -p "$tool_dir/$input" "$context/"; done
}

dockerfile_that_names_the_caller() {
  cat "$context/Dockerfile"
  printf '\nUSER 0\nRUN grep -q "^[^:]*:[^:]*:%s:" /etc/passwd || echo "tool:x:%s:%s::/home/tool:/bin/sh" >>/etc/passwd\n' \
    "$(id -u)" "$(id -u)" "$(id -g)"
}

build_context() {
  dockerfile_that_names_the_caller | docker build --label "tool-sandbox.directory=$tool_dir" -f - "$@" "$context"
}

smoke_args() {
  while IFS= read -r line || [ -n "$line" ]; do
    case "$line" in
      "SMOKE=$1") return 0 ;;
      "SMOKE=$1 "*) printf '%s\n' "${line#"SMOKE=$1 "}"; return 0 ;;
    esac
  done <"$tool_dir/tool.env"
  printf '%s\n' --version
}

smoke() {
  failed=0
  for link in "$tool_dir"/bin/*; do
    [ -e "$link" ] || { echo "❌ no commands in $tool_dir/bin"; return 1; }
    cmd="$(basename "$link")"
    args="$(smoke_args "$cmd")"
    # shellcheck disable=SC2086  # SMOKE arguments are word-split on purpose
    if out="$("$link" $args 2>&1 </dev/null)"; then
      echo "✅ $cmd $args"
    else
      echo "❌ $cmd $args"
      printf '%s\n' "$out" | tail -n 20 | sed 's/^/   /'
      failed=1
    fi
  done
  return "$failed"
}

lock_without_project_or_user_config() (
  scratch="$(mktemp -d "${TMPDIR:-/tmp}/tool-sandbox-lock.XXXXXX")"
  trap 'rm -rf "$scratch"' EXIT
  : >"$scratch/empty.toml"
  cd "$tool_dir"
  MISE_CEILING_PATHS="$(dirname "$tool_dir")" \
    MISE_GLOBAL_CONFIG_FILE="$scratch/empty.toml" \
    MISE_CONFIG_DIR="$scratch" \
    MISE_STATE_DIR="$scratch/state" \
    MISE_CACHE_DIR="$scratch/cache" \
    MISE_TRUSTED_CONFIG_PATHS="$tool_dir" \
    mise lock --platform linux-x64,linux-arm64
)

engine_up() {
  docker info >/dev/null 2>&1 && return 0
  echo "❌ container engine is not running. Start the engine this machine has; docker context ls names it." >&2
  return 1
}

case "$mode" in
  --hash)
    image_of_definition_in "$tool_dir"
    ;;
  --smoke)
    smoke
    ;;
  --lock)
    [ -f "$tool_dir/mise.toml" ] || { echo "❌ no mise.toml in $tool_dir" >&2; exit 1; }
    lock_without_project_or_user_config
    echo "✅ $tool_dir/mise.lock"
    ;;
  --deep)
    engine_up
    refuse_files_that_the_image_would_lack
    copy_inputs_to_context
    probe="tool-sandbox-deep/$name:probe"
    deep_status=0
    build_context --no-cache -t "$probe" || deep_status=1
    docker image rm "$probe" >/dev/null 2>&1 || true
    exit "$deep_status"
    ;;
  build)
    engine_up
    echo "✅ container engine"
    refuse_files_that_the_image_would_lack
    copy_inputs_to_context
    image="$(image_of_definition_in "$context")"
    build_context -t "$image"
    echo "✅ built $image"
    docker image ls --format '{{.Repository}}:{{.Tag}}' "$repo" | while IFS= read -r ref; do
      if [ "$ref" != "$image" ]; then
        docker image rm "$ref" >/dev/null
        echo "✅ pruned $ref"
      fi
    done
    smoke
    ;;
  *)
    echo "usage: build.sh [--hash|--smoke|--lock|--deep] [tool-dir]" >&2
    exit 2
    ;;
esac
