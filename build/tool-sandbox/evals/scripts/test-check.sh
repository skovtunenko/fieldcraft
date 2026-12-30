#!/bin/sh
set -u

repository="$(cd "$(dirname "$0")" && pwd)"
repository="${repository%/build/*}"
public_layout="$repository/skills/tool-sandbox"
for skill in "$public_layout" "$repository"/skills/*/tool-sandbox; do
  [ -f "$skill/SKILL.md" ] && break
done
check="$skill/scripts/check.sh"
work="$(mktemp -d "${TMPDIR:-/tmp}/tool-sandbox-test.XXXXXX")"
work="$(cd "$work" && pwd -P)"
trap 'rm -rf "$work"' EXIT

nodocker="$work/nodocker"
mkdir -p "$nodocker"
for t in sh sed grep cmp readlink basename dirname tr cut sha256sum shasum cat printf; do
  p="$(command -v "$t" 2>/dev/null)" && ln -s "$p" "$nodocker/$t"
done

failures=0
pass() { echo "ok   $1"; }
fail() { echo "FAIL $1"; printf '%s\n' "$2" | sed 's/^/     /'; failures=$((failures + 1)); }

make_project_with_a_managed_tool() {
  p="$work/$1"
  mkdir -p "$p/tools/demo/bin"
  cp "$skill/assets/shim.sh" "$skill/assets/build.sh" "$p/tools/demo/"
  cp "$skill/assets/tool.env.template" "$p/tools/demo/tool.env"
  printf 'FROM debian:trixie-slim@sha256:abc\nRUN apt-get install -y file=1:5.46-5\n' >"$p/tools/demo/Dockerfile"
  printf '# demo\n' >"$p/tools/demo/README.md"
  ln -s ../shim.sh "$p/tools/demo/bin/file"
  cat >"$p/.mise.toml" <<'EOF'
[env]
_.path = ["{{config_root}}/tools/demo/bin"]

[tasks."demo-build"]
run = '"{{config_root}}/tools/demo/build.sh"'
EOF
  printf '%s\n' "$p"
}

run() { PATH="$nodocker" sh "$check" "$1" 2>&1; }

p="$(make_project_with_a_managed_tool healthy)"
out="$(run "$p")"
n="$(printf '%s\n' "$out" | grep -c 'PROBLEM')"
if [ "$n" -eq 1 ] && printf '%s\n' "$out" | grep -q 'container engine is not running' \
  && printf '%s\n' "$out" | grep -q 'apt package: file=1:5.46-5' \
  && printf '%s\n' "$out" | grep -q 'commands: file'; then
  pass "healthy project: only the engine problem, inventory printed"
else
  fail "healthy project" "$out"
fi

p="$(make_project_with_a_managed_tool drift)"
printf '# local edit\n' >>"$p/tools/demo/shim.sh"
cp -p "$p/tools/demo/shim.sh" "$work/shim.before"
out="$(run "$p")"
if printf '%s\n' "$out" | grep -q 'shim.sh differs from the shipped asset' && cmp -s "$p/tools/demo/shim.sh" "$work/shim.before"; then
  pass "drifted shim reported, file unchanged"
else
  fail "drifted shim" "$out"
fi

p="$(make_project_with_a_managed_tool nopath)"
sed -i.bak '/_.path/d' "$p/.mise.toml"
out="$(run "$p")"
if printf '%s\n' "$out" | grep -q 'PATH entry missing'; then pass "missing PATH entry reported"; else fail "missing PATH entry" "$out"; fi

p="$(make_project_with_a_managed_tool notask)"
sed -i.bak '/demo-build/,$d' "$p/.mise.toml"
out="$(run "$p")"
if printf '%s\n' "$out" | grep -q 'task demo-build missing'; then pass "missing task reported"; else fail "missing task" "$out"; fi

p="$(make_project_with_a_managed_tool unmanaged)"
mkdir -p "$p/tools/office/bin"
printf '#!/bin/sh\n# hand-made\n' >"$p/tools/office/bin/soffice"
out="$(run "$p")"
if printf '%s\n' "$out" | grep -q 'UNMANAGED office' \
  && ! printf '%s\n' "$out" | grep -q 'TOOL office'; then
  pass "unmanaged tool listed and left alone"
else
  fail "unmanaged tool" "$out"
fi

p="$(make_project_with_a_managed_tool nolock)"
printf '[tools]\n"aqua:jqlang/jq" = "1.8.1"\n' >"$p/tools/demo/mise.toml"
out="$(run "$p")"
if printf '%s\n' "$out" | grep -q 'mise package: "aqua:jqlang/jq" = "1.8.1"' \
  && printf '%s\n' "$out" | grep -q 'mise.toml has no mise.lock'; then
  pass "mise package inventoried, missing lock reported"
else
  fail "missing lock" "$out"
fi

p="$(make_project_with_a_managed_tool one)"; q="$(make_project_with_a_managed_tool two)"; ln -s "$p" "$work/link"
hash_of() { PATH="$nodocker" sh "$1/tools/demo/build.sh" --hash; }
a="$(hash_of "$p")"; b="$(hash_of "$q")"
if [ "${a%:*}" != "${b%:*}" ] && [ "${a#*:}" = "${b#*:}" ] && [ "$a" = "$(hash_of "$work/link")" ]; then
  pass "same tool in two projects: own image name each, the same through a symlink"
else
  fail "image names of two projects" "$a $b $(hash_of "$work/link")"
fi

p="$(make_project_with_a_managed_tool definition)"; tool="$p/tools/demo"
printf '[tools]\n"aqua:jqlang/jq" = "1.8.1"\n' >"$tool/mise.toml"
printf '# lock\n\n' >"$tool/mise.lock"
tag_of() { image="$(hash_of "$1")"; printf '%s' "${image#*:}"; }
last_tag="$(tag_of "$p")"
if [ "$last_tag" = 95b39a156b7f ]; then pass "a known definition keeps its tag, so older images stay in use"; else fail "tag of a known definition" "$last_tag"; fi
unnoticed=""
for input in Dockerfile mise.toml mise.lock; do
  echo '# edit' >>"$tool/$input"
  [ "$(tag_of "$p")" != "$last_tag" ] || unnoticed="$unnoticed [$input]"
  last_tag="$(tag_of "$p")"
done
if [ -z "$unnoticed" ]; then pass "an edit of the Dockerfile, mise.toml or mise.lock changes the tag"; else fail "unnoticed edits:$unnoticed" "$last_tag"; fi

with_docker="$work/with-docker"; mkdir "$with_docker"
cp -R "$nodocker/." "$with_docker/"
for t in ls mktemp cp rm tail id; do ln -s "$(command -v "$t")" "$with_docker/$t"; done
cat >"$with_docker/docker" <<EOF
#!/bin/sh
case "\$1 \$2" in
  "build "*)
    for context; do :; done
    { ls -A "\$context"; cat "\$context/Dockerfile"; } >"$work/context"
    exit "\$(cat "$work/build-status")" ;;
  "image inspect") [ "\$3" != --format ] || sed -n "s/^\$5 [^ ]* [^ ]* //p" "$work/images" ;;
  "image ls")
    case " \$* " in
      *" -a "*) cut -d ' ' -f 1-3 "$work/images" ;;
      *" --filter "*) cut -d ' ' -f 1-3 "$work/images" | grep -v '<none>' ;;
    esac ;;
  "run "*) echo ran >>"$work/image-ran" ;;
esac
EOF
chmod +x "$with_docker/docker"
echo 0 >"$work/build-status"
: >"$work/images"
call() { (cd "$p" && PATH="$with_docker" TMPDIR="$work" sh "$@" 2>&1); }

for leftover in .DS_Store ._Dockerfile .Dockerfile.swp README.md~ '.#tool.env' '#tool.env#'; do echo x >"$tool/$leftover"; done
mv "$tool/Dockerfile" "$p/real Dockerfile"; ln -s "../../real Dockerfile" "$tool/Dockerfile"
want="$(printf 'Dockerfile\nmise.lock\nmise.toml\n'; cat "$p/real Dockerfile")"
call "$tool/build.sh" >/dev/null
if [ "$(cat "$work/context")" = "$want" ]; then pass "docker build sees exactly the Dockerfile, mise.toml and mise.lock, and files of an editor or of Finder do not stop it"; else fail "build context" "$(cat "$work/context")"; fi
echo none >"$work/context"
call "$check" --deep "$p" >/dev/null
if [ "$(cat "$work/context")" = "$want" ]; then pass "check --deep builds from the same three files"; else fail "context of --deep" "$(cat "$work/context")"; fi
last_tag="$(tag_of "$p")"
echo '# edit' >>"$p/real Dockerfile"
if [ "$(tag_of "$p")" != "$last_tag" ]; then pass "an edit behind a symlinked Dockerfile changes the tag"; else fail "symlinked Dockerfile" "$last_tag"; fi
echo 1 >"$work/build-status"
out="$(call "$tool/build.sh")"; status=$?
if [ "$status" -eq 1 ] && ! printf '%s\n' "$out" | grep -q '✅ built'; then pass "a failed build stops with exit 1"; else fail "a failed build (exit $status)" "$out"; fi
out="$(call "$check" --deep "$p")"
if printf '%s\n' "$out" | grep -q 'pins no longer resolve'; then pass "check --deep reports a failed rebuild"; else fail "failed --deep" "$out"; fi
echo 0 >"$work/build-status"
if [ -z "$(ls -d "$work"/tool-sandbox-build.* 2>/dev/null)" ]; then pass "a build leaves no scratch folder"; else fail "scratch folder" "$(ls -d "$work"/tool-sandbox-build.*)"; fi

mkdir "$tool/fonts"
echo font >"$tool/fonts/a.ttf"
echo hidden >"$tool/.hidden"
echo note >"$tool/my notes"
echo none >"$work/context"
out="$(call "$tool/build.sh")"; status=$?
deep="$(call "$check" --deep "$p")"
unnamed=""
for entry in fonts .hidden "my notes"; do
  for text in "$out" "$deep"; do case "$text" in *"[$entry]"*) ;; *) unnamed="$unnamed [$entry]" ;; esac; done
done
if [ "$status" -eq 1 ] && [ -z "$unnamed" ] && [ "$(cat "$work/context")" = none ] && printf '%s\n' "$deep" | grep -q 'PROBLEM no-cache rebuild failed'; then
  pass "a file outside the layout is named by the build and by check --deep, and docker build does not start"
else
  fail "files outside the layout (exit $status), not named:$unnamed" "$out $deep $(cat "$work/context")"
fi
rm -r "$tool/fonts" "$tool/.hidden" "$tool/my notes"

refuses_without_an_image_name() {
  for shell in "$(command -v sh)" "$(command -v bash || command -v sh)"; do
    out="$(PATH="$2" "$shell" "$tool/build.sh" --hash 2>&1)"; status=$?
    if [ "$status" -eq 0 ] || [ -z "$out" ] || printf '%s\n' "$out" | grep -q '^tool-sandbox/'; then fail "--hash with $1 (exit $status)" "$out"; return; fi
  done
  rm -f "$work/image-ran"
  out="$(cd "$p" && PATH="$2" "$tool/bin/file" 2>&1)"; status=$?
  if [ "$status" -eq 0 ] || [ -e "$work/image-ran" ]; then fail "call with $1 (exit $status)" "$out"; return; fi
  pass "no image name and no run with $1"
}
path_without() {
  reduced_path="$(mktemp -d "$work/without.XXXXXX")"
  cp -R "$with_docker/." "$reduced_path/"
  for t in "$@"; do rm -f "$reduced_path/$t"; done
  printf '%s\n' "$reduced_path"
}
refuses_without_an_image_name "a missing cat" "$(path_without cat)"
refuses_without_an_image_name "a missing basename" "$(path_without basename)"
refuses_without_an_image_name "a missing dirname" "$(path_without dirname)"
refuses_without_an_image_name "missing sha256sum and shasum" "$(path_without sha256sum shasum)"
failing_sha="$(path_without sha256sum)"
# shellcheck disable=SC2016
printf '#!/bin/sh\nread -r first\ncase "$first" in "== "*) exit 1 ;; esac\necho 0123456789abcdef\n' >"$failing_sha/sha256sum"; chmod +x "$failing_sha/sha256sum"
refuses_without_an_image_name "a checksum that fails for the definition" "$failing_sha"
rm "$tool/Dockerfile"; ln -s nowhere "$tool/Dockerfile"
refuses_without_an_image_name "an unreadable Dockerfile" "$with_docker"
rm "$tool/Dockerfile"; ln -s "../../real Dockerfile" "$tool/Dockerfile"
rm "$tool/mise.lock"; ln -s nowhere "$tool/mise.lock"
refuses_without_an_image_name "an unreadable mise.lock" "$with_docker"
(cd "$p" && PATH="$with_docker" "$tool/bin/file") >/dev/null 2>&1; status=$?
if [ "$status" -eq 125 ]; then pass "a call without an image name exits 125, like a missing image"; else fail "exit of a call without an image name" "$status"; fi
out="$(call "$check" "$p")"; status=$?
if [ "$status" -eq 1 ] && printf '%s\n' "$out" | grep -q 'image name cannot be computed' && ! printf '%s\n' "$out" | grep -qE 'smoke ok|healthy$'; then
  pass "check reports a tool whose image name cannot be computed"
else
  fail "check with an unreadable mise.lock (exit $status)" "$out"
fi

live="$(make_project_with_a_managed_tool live)"
unreadable="$(make_project_with_a_managed_tool unreadable)"; ln -s nowhere "$unreadable/tools/demo/mise.lock"
closed="$(make_project_with_a_managed_tool closed)"; under_closed="$(make_project_with_a_managed_tool under/closed)"
moved="$(make_project_with_a_managed_tool moved)"; mv "$moved" "$work/moved here"; ln -s "$work/moved here" "$moved"
repository_of() { image="$(hash_of "$1")"; printf '%s' "${image%:*}"; }
cat >"$work/images" <<EOF
id1 $(repository_of "$live") 1 $live/tools/demo
id2 $(repository_of "$work/moved here") 2 $work/moved here/tools/demo
id3 tool-sandbox/demo-unreadable 3 $unreadable/tools/demo
id4 tool-sandbox/demo-moved 4 $moved/tools/demo
id5 tool-sandbox/demo-deleted 5 $work/deleted [1]/tools/demo
id6 <none> <none> $work/deleted [1]/tools/demo
id7 $(repository_of "$closed") 7 $closed/tools/demo
id8 $(repository_of "$under_closed") 8 $under_closed/tools/demo
id9 team/second-tag 9 $live/tools/demo
id10 team/derived 10 $work/deleted [1]/tools/demo
EOF
chmod 000 "$closed/tools/demo" "$work/under"
out="$(p="$live"; call "$check" "$live" | grep -A 1 '^LEFTOVER')"
chmod 755 "$closed/tools/demo" "$work/under"
want="LEFTOVER tool-sandbox/demo-moved:4 (built from $moved/tools/demo, where no managed tool uses it now)
  remove: docker image rm tool-sandbox/demo-moved:4
LEFTOVER tool-sandbox/demo-deleted:5 (built from $work/deleted [1]/tools/demo, where no managed tool uses it now)
  remove: docker image rm tool-sandbox/demo-deleted:5
LEFTOVER id6 (built from $work/deleted [1]/tools/demo, where no managed tool uses it now)
  remove: docker image rm id6"
if [ "$out" = "$want" ]; then pass "check names the images of moved and deleted tools, also untagged ones, and no other image"; else fail "leftover images" "$out"; fi
does_not_name() { if printf '%s\n' "$out" | grep -qF "$2"; then fail "$1" "$out"; else pass "$1"; fi; }
does_not_name "check leaves out the image of a tool folder that nobody can enter" "$closed/tools/demo"
does_not_name "check leaves out the image of a tool below a folder that nobody can enter" "$under_closed/tools/demo"
does_not_name "check leaves out a tag that the user gave to a tool image" team/second-tag
does_not_name "check leaves out a tagged image that the user built from a tool image" team/derived

p="$(make_project_with_a_managed_tool "my proj [1] *")"; mkdir -p "$p/a b" "$work/my tmp" "$work/two words" "$work/fake"
# shellcheck disable=SC2016  # the text of the fake docker
printf '%s\n' '#!/bin/sh' '[ "$1" = run ] || exit 0' 'printf "<%s>\n" "$@"' >"$work/fake/docker"; chmod +x "$work/fake/docker"
printf 'TMPFS=/op t:size=1m\nPASS_ENV=ONE TWO\n' >>"$p/tools/demo/tool.env"
shim() { (cd "$p/a b" && PATH="$work/fake:$PATH" TMPDIR="$work/my tmp" TOOL_MOUNTS="$1" "$p/tools/demo/bin/file" "x  y" '*' '' 2>&1); }
out="$(shim "$work/two words:$work/fake")"
missing=""
for want in "$p/a b:$p/a b" "$work/my tmp:$work/my tmp" "$work/two words:$work/two words" "$work/fake:$work/fake" "/op t:uid=$(id -u),gid=$(id -g),size=1m" ONE TWO "$p/a b"; do
  printf '%s\n' "$out" | grep -qxF "<$want>" || missing="$missing [$want]"
done
if [ -z "$missing" ] && [ "$(printf '%s\n' "$out" | tail -n 4)" = "$(printf '<%s>\n' file "x  y" '*' '')" ]; then
  pass "shim keeps each path and each argument whole"
else
  fail "shim arguments, missing:$missing" "$out"
fi
out="$(shim "$work/two words $work/fake")"; status=$?
if [ "$status" -eq 2 ] && printf '%s\n' "$out" | grep -q 'names no directory'; then pass "a wrong TOOL_MOUNTS stops the call"; else fail "wrong TOOL_MOUNTS (exit $status)" "$out"; fi
mkdir "$p/a b/rel"; out="$(shim rel)"; status=$?
if [ "$status" -eq 2 ] && printf '%s\n' "$out" | grep -q 'absolute'; then pass "a relative TOOL_MOUNTS stops the call"; else fail "relative TOOL_MOUNTS (exit $status)" "$out"; fi
printf 'PASS_ENV=ON*\n' >>"$p/tools/demo/tool.env"; touch "$p/a b/ONLY"; out="$(shim "")"; status=$?
if [ "$status" -eq 2 ] && printf '%s\n' "$out" | grep -qF "'ON*'"; then pass "a glob in PASS_ENV is no name of a file"; else fail "glob in PASS_ENV (exit $status)" "$out"; fi

p="$(make_project_with_a_managed_tool call)"; ln -s "$work/my tmp" "$work/tmp link"
docker_arguments() { (cd "$p" && PATH="$work/fake:$PATH" TMPDIR="$1" "$p/tools/demo/bin/file" 2>&1); }
lists() { printf '%s\n' "$out" | grep -qF "$1"; }
lists_option() { printf '%s\n' "$out" | grep -xF -A 1 "<$1>" | grep -qxF "<$2>"; }

printf 'TMPFS=/plain\nTMPFS=/colon:\nTMPFS=/closed:mode=700\n' >>"$p/tools/demo/tool.env"
out="$(docker_arguments "$work/tmp link")"
if lists "<$work/tmp link:$work/tmp link>" && lists "<$work/my tmp:$work/my tmp>"; then
  pass "a symlinked directory is mounted at its own path and at its real path"
else
  fail "symlinked TMPDIR" "$out"
fi
if lists_option --cap-drop ALL; then pass "the shim drops all capabilities"; else fail "capabilities" "$out"; fi
if lists_option --user "$(id -u):$(id -g)"; then pass "the shim passes the caller as the user"; else fail "user" "$out"; fi
owned="uid=$(id -u),gid=$(id -g)"
if lists_option --tmpfs "/plain:$owned" && lists_option --tmpfs "/colon:$owned" && lists_option --tmpfs "/closed:$owned,mode=700"; then pass "a TMPFS path belongs to that user and keeps its own options"; else fail "owner of a TMPFS path" "$out"; fi
if lists '</tmp:size='; then pass "/tmp is RAM when the host /tmp is not mounted"; else fail "RAM for /tmp" "$out"; fi
out="$(docker_arguments /tmp)"
if lists '</tmp:/tmp>' && ! lists '</tmp:size='; then pass "a mounted host /tmp gets no second mount"; else fail "mounted /tmp" "$out"; fi
call_as_user() {
  mkdir "$work/user-$1"; printf '#!/bin/sh\necho %s\n' "$1" >"$work/user-$1/id"; chmod +x "$work/user-$1/id"
  out="$(cd "$p" && PATH="$work/user-$1:$work/fake:$PATH" "$p/tools/demo/bin/file" 2>&1)"
}
call_as_user 0
if lists_option --user 0:0 && lists_option --cap-drop ALL && lists_option --cap-add DAC_OVERRIDE; then pass "a root caller keeps only the right to use files of other owners"; else fail "root caller" "$out"; fi
call_as_user 1000
if lists_option --user 1000:1000 && ! lists '<--cap-add>'; then pass "any other caller gets no capability"; else fail "caller 1000" "$out"; fi

# shellcheck disable=SC2016
printf 'touch "%s/ran"\nTMPFS=/x$(touch "%s/ran")\nSMOKE=file $(touch "%s/ran") ; touch "%s/ran"\n' "$work" "$work" "$work" "$work" >>"$p/tools/demo/tool.env"
out="$(docker_arguments "$work/my tmp"; PATH="$work/fake:$PATH" sh "$p/tools/demo/build.sh" --smoke 2>&1)"
if lists '<run>' && lists '✅ file' && [ ! -e "$work/ran" ]; then pass "a command in tool.env never runs"; else fail "tool.env ran a command" "$out"; fi

p="$(make_project_with_a_managed_tool own)"; want="$(hash_of "$p")"
for c in cat cut tr sed grep basename dirname readlink id; do
  # shellcheck disable=SC2016
  printf '#!/bin/sh\necho "$0" >>"%s/taken"\n' "$work" >"$p/tools/demo/bin/$c"; chmod +x "$p/tools/demo/bin/$c"
done
got="$(PATH="$p/tools/demo/bin:$nodocker" sh "$p/tools/demo/build.sh" --hash)"
(cd "$p" && PATH="$p/tools/demo/bin:$work/fake:$PATH" "$p/tools/demo/bin/file" x) >/dev/null 2>&1
PATH="$p/tools/demo/bin:$nodocker" sh "$check" "$p" >/dev/null 2>&1
hash_with_empty_path_entry="$(cd "$p/tools/demo/bin" && PATH=":$nodocker" sh ../build.sh --hash)"
(cd "$p/tools/demo/bin" && PATH=":$work/fake:$PATH" ./file x; PATH=":$nodocker" sh "$check" "$p") >/dev/null 2>&1
if [ "$got" = "$want" ] && [ "$hash_with_empty_path_entry" = "$want" ] && [ ! -e "$work/taken" ]; then pass "the scripts never call a command of a managed tool, not even through an empty PATH entry"; else fail "a managed tool took a call" "$got $(sort -u "$work/taken" 2>/dev/null)"; fi

p="$(make_project_with_a_managed_tool status)"
run "$p" >/dev/null
if [ $? -eq 1 ]; then pass "non-zero exit on problems"; else fail "exit status" "expected 1"; fi

for flag in --help -h; do
  out="$(PATH="$nodocker" sh "$check" "$flag" 2>"$work/err")"
  if [ $? -eq 0 ] && [ ! -s "$work/err" ] && printf '%s\n' "$out" | grep -q '^  check.sh \[--deep\] \[project-root\]$'; then pass "$flag prints the usage with exit 0"; else fail "$flag" "$out"; fi
done
stops_as_misused() {
  want="$1"; shift
  out="$(PATH="$nodocker" sh "$check" "$@" 2>"$work/err")"
  if [ $? -eq 2 ] && [ -z "$out" ] && grep -q -e "$want" "$work/err"; then pass "exit 2: $want"; else fail "exit 2: $want" "$out $(cat "$work/err")"; fi
}
stops_as_misused 'unknown flag --dep; valid flags: --deep, --help' --dep "$p"
stops_as_misused 'one project at a time' "$p" "$p"
stops_as_misused "no folder $work/none" "$work/none"

[ "$failures" -eq 0 ] && echo "all passed" || echo "$failures failed"
[ "$failures" -eq 0 ]
