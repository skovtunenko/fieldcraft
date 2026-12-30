#!/bin/sh
# Inventory and drift check for tool-sandbox tools in a project.
#
#   check.sh [--deep] [project-root]
#   check.sh --help
#
# Prints every tools/<name>/ as TOOL (managed) or UNMANAGED, the pins and
# commands of each managed tool, and one PROBLEM line per defect followed by
# its fix. Then one LEFTOVER line per image on this machine that carries the
# label of its build directory and that no managed tool there uses now,
# followed by the command that removes it. Changes no project files and deletes no such image. --deep also rebuilds
# each image without cache into a throwaway tag, which downloads packages, to
# prove the pins still resolve. Exit status: 0 healthy, 1 problems found,
# 2 usage error.
set -u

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

misused() {
  echo "error: $1" >&2
  echo "usage: check.sh [--deep] [project-root]" >&2
  exit 2
}
deep=0
project=""
while [ $# -gt 0 ]; do
  case "$1" in
    --deep) deep=1 ;;
    -h | --help) sed -n '2,/^set -u/s/^# \{0,1\}//p' "$0"; exit 0 ;;
    -*) misused "unknown flag $1; valid flags: --deep, --help" ;;
    *) [ -z "$project" ] || misused "one project at a time; extra: $1"; project="$1" ;;
  esac
  shift
done
root="$(cd "${project:-.}" 2>/dev/null && pwd)" || misused "no folder $project"
assets="$(cd "$(dirname "$0")/../assets" && pwd)"
marker="# managed-by: tool-sandbox"

problems=0
problem() {
  echo "  PROBLEM $1"
  echo "    fix: $2"
  problems=$((problems + 1))
}

config=""
for f in "$root/.mise.toml" "$root/mise.toml"; do
  if [ -f "$f" ]; then config="$f"; break; fi
done

engine=0
docker info >/dev/null 2>&1 && engine=1

found=0
managed=0
for tool_dir in "$root"/tools/*/; do
  [ -d "$tool_dir" ] || continue
  tool_dir="${tool_dir%/}"
  name="$(basename "$tool_dir")"
  found=1

  if [ "$(sed -n 2p "$tool_dir/shim.sh" 2>/dev/null)" != "$marker" ]; then
    echo "UNMANAGED $name (left alone; adopt it only on explicit request)"
    continue
  fi

  echo "TOOL $name"
  managed=$((managed + 1))
  before=$problems
  cmds="$(for l in "$tool_dir"/bin/*; do [ -e "$l" ] || [ -L "$l" ] && basename "$l"; done | tr '\n' ' ')"
  echo "  commands: ${cmds:-none}"
  sed -n 's/^FROM \(.*\)$/  base: \1/p; s/^COPY --from=\([^ ]*\) .*mise.*$/  mise: \1/p' "$tool_dir/Dockerfile" 2>/dev/null
  if [ -f "$tool_dir/mise.toml" ]; then
    sed -n '/^\[tools\]/,/^\[/{/^"[^"]*" *= *"[^"]*"/s/^/  mise package: /p;}' "$tool_dir/mise.toml"
  fi
  grep -v '^[[:space:]]*#' "$tool_dir/Dockerfile" 2>/dev/null | grep -oE '[a-z0-9][a-z0-9.+-]*=[0-9][^ \\]*' | sed 's/^/  apt package: /'

  for f in shim.sh build.sh; do
    if ! cmp -s "$tool_dir/$f" "$assets/$f"; then
      problem "$f differs from the shipped asset (drift)" "run the tool-sandbox update operation to realign $name"
    fi
  done
  for f in Dockerfile tool.env README.md; do
    [ -f "$tool_dir/$f" ] || problem "$f is missing" "restore tools/$name/$f from the tool-sandbox templates"
  done
  if [ -f "$tool_dir/mise.toml" ] && [ ! -f "$tool_dir/mise.lock" ]; then
    problem "mise.toml has no mise.lock" "tools/$name/build.sh --lock"
  fi
  for l in "$tool_dir"/bin/*; do
    [ -e "$l" ] || [ -L "$l" ] || { problem "bin/ has no commands" "link each command: ln -s ../shim.sh tools/$name/bin/<cmd>"; break; }
    [ "$(readlink "$l")" = "../shim.sh" ] || problem "bin/$(basename "$l") is not a link to ../shim.sh" "ln -sf ../shim.sh tools/$name/bin/$(basename "$l")"
  done

  if [ -z "$config" ]; then
    problem "no .mise.toml in the project" "create .mise.toml with the PATH entry and the $name-build task"
  else
    grep -qF "tools/$name/bin" "$config" || problem "PATH entry missing from $(basename "$config")" "add \"{{config_root}}/tools/$name/bin\" to [env] _.path"
    grep -qF "$name-build" "$config" || problem "task $name-build missing from $(basename "$config")" "add [tasks.\"$name-build\"] run = '\"{{config_root}}/tools/$name/build.sh\"'"
  fi

  if [ "$engine" -eq 0 ]; then
    problem "container engine is not running; image and smoke checks skipped" "start the engine this machine has (docker context ls names it) and rerun the check"
    continue
  fi
  if ! image="$(sh "$assets/build.sh" --hash "$tool_dir")"; then
    problem "the image name cannot be computed; image and smoke checks skipped" "fix the error above and rerun the check"
    continue
  fi
  if ! docker image inspect "$image" >/dev/null 2>&1; then
    problem "image for the current definition is missing ($image)" "mise run $name-build"
  elif ! out="$(sh "$assets/build.sh" --smoke "$tool_dir" 2>&1)"; then
    printf '%s\n' "$out" | sed 's/^/  /'
    problem "smoke check failed" "fix the failing command above, then mise run $name-build"
  else
    echo "  image: $image (present, smoke ok)"
  fi

  if [ "$deep" -eq 1 ]; then
    if out="$(sh "$assets/build.sh" --deep "$tool_dir" 2>&1)"; then
      echo "  deep: pins resolve"
    else
      printf '%s\n' "$out" | tail -n 15 | sed 's/^/    /'
      problem "no-cache rebuild failed: the pins no longer resolve, or the lines above name another cause" "run the tool-sandbox update operation for $name"
    fi
  fi
  [ "$problems" -eq "$before" ] && echo "  healthy"
done

may_still_use() {
  nearest="$1"
  until [ -e "$nearest" ]; do nearest="$(dirname "$nearest")"; done
  if [ -d "$nearest" ] && [ ! -x "$nearest" ]; then return 0; fi
  [ -f "$1/shim.sh" ] || return 1
  current="$(sh "$assets/build.sh" --hash "$1" 2>/dev/null)" || return 0
  [ "${current%:*}" = "$2" ]
}

directory_label="tool-sandbox.directory"
if [ "$engine" -eq 1 ]; then
  docker image ls -a --filter "label=$directory_label" --format '{{.ID}} {{.Repository}} {{.Tag}}' | while read -r id repository tag; do
    case "$repository" in tool-sandbox/* | tool-sandbox-deep/* | "<none>") ;; *) continue ;; esac
    directory="$(docker image inspect --format "{{index .Config.Labels \"$directory_label\"}}" "$id" 2>/dev/null)" || continue
    may_still_use "$directory" "$repository" && continue
    if [ "$tag" = "<none>" ]; then image="$id"; else image="$repository:$tag"; fi
    echo "LEFTOVER $image (built from $directory, where no managed tool uses it now)"
    echo "  remove: docker image rm $image"
  done
fi

[ "$found" -eq 1 ] || echo "no tools/ directories in $root"
if [ "$problems" -eq 0 ] && [ "$managed" -eq 0 ]; then
  echo "no managed tools"
  exit 0
fi
if [ "$problems" -eq 0 ]; then
  echo "healthy"
  exit 0
fi
echo "$problems problem(s)"
exit 1
