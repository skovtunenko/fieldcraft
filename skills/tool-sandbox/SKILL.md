---
name: tool-sandbox
description: Sets up a disposable Docker sandbox for software that must stay off the host, as a one-off run, a tool the project keeps, or an environment for a whole project. Use when the user says "use tool sandbox".
argument-hint: "[run|create|update|check|remove|adopt|env] [name] [details]"
metadata:
  version: "2027.101.1"
  kind: tool
  state: stateful
  author: skovtunenko
---

# Tool Sandbox

Put software in a Docker container instead of on the host, so that deleting the container and its image leaves the host as it was.

`<skill>` below is this skill's directory, and `<project>` is the project root.

## Pick the shape

Take the first row that fits, and name the shape in one line before you start. The argument `env` means the first row, a tool name with `create`, `update`, `adopt`, `check`, or `remove` means the second, and `run` means the third.

| The request | Shape | What stays in the project |
| --- | --- | --- |
| The project itself must run or needs a place for development: the user's own code, or code downloaded from the internet. | Environment | `sandbox/` |
| The project keeps using a command after this task. | Managed tool | `tools/<name>/` |
| Software is needed for the task at hand and not after it. | One-off run | only the task's output |

## Rules

- The host gets nothing installed. Packages exist only inside images. A request that a host package manager could satisfy still gets a sandbox. Say so in one line, for example: "Ran rg in a container instead of installing it with brew; nothing was installed on the host."
- Never run on the host the project's code, its install scripts, its Makefile targets, or its package manager. The host runs `docker`, this skill's scripts, `mise` for a managed tool, and the file commands this skill names.
- Writes stay inside `<project>`. The only other artifacts are images that this skill built or pulled, and the Compose project `sandbox-<project>`. Docker's build cache also grows; `docker builder prune` clears it, and that is the user's call because it serves every project.
- A container sees no home directory, no Docker socket, and no host credentials. Forward a host variable or mount a path beyond those the shape names only when the user names it.
- The project, or the folders of it that the user names, is mounted into the container read-write at its real path or at `/work`. A change on either side shows on the other at once. Say in the report which folders the container can change.
- A one-off run and a managed tool run without network unless the user asked for it. An environment has network unless the user asked for none. An image build may use the network.
- Every image has an exact version, written as its full version tag (`node:22.12.0-slim`). Never `latest`, and never a tag that moves, such as a bare major version.
- The project decides the version: take the newest stable release inside what its manifest, lock file, version file, or README asks for. When nothing asks, take the newest stable release of today; for a runtime with long-term-support releases, that is the newest of those.
- Do not write a version from memory. `docker buildx imagetools inspect <name>:<moving tag> --format '{{json .Image}}'` shows it in a variable or a label of the image. Then run the same command on the exact tag to prove that the tag exists.
- When the container engine is stopped, find out which engine this machine has; do not assume one. `docker context ls` names it. Start it when the user asked for that. Otherwise report the error with that engine's start command, and stop that step. Installing an engine is always the user's call.

## One-off run

The software serves this task only. The project gets the task's output and no other file.

1. Choose the image. Use the software's official image at an exact version when one exists (`pandoc/core:3.6.1`). Otherwise build a throwaway image from a Dockerfile on stdin: `docker build -t tool-sandbox/tmp-<name> -`. Its `FROM` is `debian:trixie-slim` with one `apt-get install` line, or the official image of the runtime at an exact version with the software's own install line.
2. Before the first run or build, run `docker image inspect <image>`. Exit 1 means the image is absent, and you remove it in step 4. An image that was already present is not yours to delete.
3. Run each command in a fresh container:

   ```bash
   docker run --rm -i --network none --read-only --tmpfs /tmp -e HOME=/tmp \
     --user "$(id -u):$(id -g)" -v "$PWD":"$PWD" -w "$PWD" \
     --entrypoint <cmd> <image> <args>
   ```

   Mount the working directory, or only the folders the task needs, each with its own `-v`. What the command writes there is the task's output on the host.

   Some programs fail because the caller has no name in the image. LibreOffice then says `User installation could not be completed`. Build a throwaway image from the same base whose Dockerfile ends with `RUN echo "tool:x:<uid>:<gid>::/tmp:/bin/sh" >>/etc/passwd`, with the numbers of `id -u` and `id -g`.

   `--entrypoint` makes the call the same for an image with and without its own entrypoint. Drop `--network none` only for a command that must download, and say so in one line.
4. When the task is done, remove every image that step 2 found absent: `docker image rm <image>`. Verify with `docker image ls <image>`.

Report what ran in a container, which folders it could change, and that no image of it remains.

## Managed tool

Each **managed** tool is a directory `tools/<name>/`. Its `shim.sh` starts with `# managed-by: tool-sandbox` on line 2. Every call through `tools/<name>/bin/` runs in a fresh container: no network, read-only root, only the working directory and the temp root visible. Every named input is **pinned**: base and mise images by digest, apt packages by version, mise packages through `mise.lock`. **Drift** is any difference between a project's copy and this skill's assets, or between the definition and the built image. `scripts/check.sh` detects it mechanically. It checks managed tools only, not environments.

- mise runs only at image build time and to write `mise.lock`. When mise is missing, report it and stop, as for the engine.
- Unmanaged tools (a `tools/*/` without the marker) are only listed. Change one only through adopt, and only when the user asked for adopt.
- A tool is created, updated, or adopted only when `mise run <name>-build` prints ✅ for every step and every command, and each command then does one real task on a small file with the right result. A smoke call such as `--version` also passes for a program that cannot work. Otherwise report the failing step with its output.

### Inventory

Start every managed-tool operation here:

```bash
sh <skill>/scripts/check.sh <project>
```

It prints each `TOOL` (managed) or `UNMANAGED` entry, with its pins and commands, then one `PROBLEM` line per defect followed by `fix:`. A `LEFTOVER` line names an image on this machine that carries the label of its build directory and that no managed tool there uses now, followed by `remove:` with the command; show it, and run the command only after the user confirms. It changes no files. Exit status: 0 healthy, 1 problems.

### Create

1. Settle the name (a short noun, such as `ocr`), the commands to expose, and the packages. Ask only when the user's request leaves the commands unclear.
2. Read [references/tool-layout.md](references/tool-layout.md). Decide each package's source with its package source rule, then write the files from `<skill>/assets/` as it describes.
3. Pin every input, then run `tools/<name>/build.sh --lock` when there are mise packages.
4. Add the `PATH` entry and the `<name>-build` task to the project's mise config.
5. Fill every README placeholder, including the Packages table with the reason for each apt package, and the network reason when `NETWORK=bridge`. Delete template steps and rows that do not apply, such as the mise steps of an apt-only tool.
6. Run `mise run <name>-build` until every line is ✅.
7. Inventory. The tool reads `healthy`.

Report the result as what now works, with one command to try, such as `tesseract --version`.

### Update

1. Inventory. Note the tool's current pins.
2. Re-pin with the procedure in [references/tool-layout.md](references/tool-layout.md): the pins the user named, or all of them for "update everything". A drifted `shim.sh` or `build.sh` is realigned by copying the asset over it.
3. Build and smoke. Update the README tables. Verify that the old versions no longer appear under `tools/<name>/`.
4. Inventory. The tool reads `healthy`.

### Check

Run the inventory and relay each problem with its fix. Use `sh <skill>/scripts/check.sh --deep <project>` only when the user asks for a deep check. It rebuilds every image without cache to prove that the pins still resolve, which downloads packages and takes minutes. Apply fixes only when the user asks for them.

### Remove

1. Inventory. Show what will go: `tools/<name>/`, its `_.path` entry, the `<name>-build` task, and the images that this command prints. When it fails, stop: an empty name would list every image on the machine.

   ```bash
   ref="$(sh <project>/tools/<name>/build.sh --hash)" && docker image ls --format '{{.Repository}}:{{.Tag}}' "${ref%:*}"
   ```

2. Wait for the user's explicit confirmation.
3. Run `docker image rm <repository>:<tag>` for each image that step 1 printed, never by image ID, because another project can hold the same ID. Then delete the directory and the two config entries.
4. Verify that `mise exec -- command -v <cmd>` in the project no longer prints `tools/<name>/bin/<cmd>`. Say what the command resolves to now, if anything.

### Adopt

Only when the user asks to adopt a named unmanaged tool. Follow the Adopt section of [references/tool-layout.md](references/tool-layout.md). The image contents and exposed commands stay the same. The tool counts as adopted when build, smoke, and inventory all pass.

## Environment

A **managed** environment is a directory `sandbox/` whose `compose.yaml` starts with `# managed-by: tool-sandbox`. Read [references/environment.md](references/environment.md) before any step below: it holds the facts to look for, the network choices, the file rules, and the exact commands.

### Create

1. Investigate. Read the project's manifests, README, CI files, and any Dockerfile, Compose file, or dev container it has. Find the runtime and its version, system packages, services, ports, and the install, run, and test commands. When the code is the user's own and its Compose file already gives this environment without an unsafe line of the reference, the operation ends: say so and name its start command.
2. Ask, in one message, only for facts that step 1 did not find, each with the default you would take. When nobody can answer, take the defaults and list each one in the report.
3. Write `sandbox/compose.yaml`, `sandbox/Dockerfile`, and `sandbox/README.md` from `<skill>/assets/` as the reference describes.
4. Build, start, and run the smoke call inside the container. The environment is created only when the build exits 0 and the smoke call passes. Otherwise report the failing step with its output.
5. Stop the environment. Leave it running only when the user asked to run a server.

Report what now works, the three commands (start, run a command inside, delete), the folders the container can change, each empty dependency folder that Docker created in the project, the network choice, and every line of the project's own container files that the reference lists as unsafe. For code that the user did not write and that has network, add one line: the code can send out whatever it can read in the mounted folders.

### Change

Edit the files under `sandbox/`, then repeat steps 4 and 5 of Create. After a change of the dependencies, first remove the dependency volume as the reference describes.

### Remove

1. Check that `sandbox/compose.yaml` has the marker; without it, stop. Show what will go: the containers, the images built for it, the named volumes with the data they hold, `sandbox/`, and the line in the project's instruction file. Name the service images that stay.
2. Wait for the user's explicit confirmation.
3. Run the removal commands of the reference and verify that the Compose project and its volumes are gone.
