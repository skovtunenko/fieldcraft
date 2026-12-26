# Sandbox of <project>

<!-- managed-by: tool-sandbox -->

<One or two sentences: what runs here, and that nothing of it is installed on
the host.>

## Commands

Run them from the project root.

| To | Command |
| --- | --- |
| Start | `docker compose -f sandbox/compose.yaml up -d` |
| Run a command inside | `docker compose -f sandbox/compose.yaml exec app <command>` |
| <Run the project> | `docker compose -f sandbox/compose.yaml exec app <run command>` |
| Stop | `docker compose -f sandbox/compose.yaml stop` |
| Delete everything | `docker compose -f sandbox/compose.yaml down --rmi local --volumes --remove-orphans`, then `rm -r sandbox`<, then `rmdir <deps-dir>`> |

## What the container can see

- The project directory at `/work`, read-write: a change on either side shows
  on the other. <Or: only these folders.> `sandbox/` is read-only. Nothing else
  of the host: no home directory, no Docker socket, no host variables.
- Network: `<none|internal|open>`. <Reason. For open: the code can call out to
  the internet; its ports answer on 127.0.0.1 only: <ports>.>
- Services: <none, or each service with its image tag>.
- Variables: <none, or each name with its development value>.

## Known limits

- Needs a running container engine.
- Images have exact version tags, without digests<; apt packages inside are
  not pinned>.
- <Docker created the empty folder `<deps-dir>` in the project as a mount
  point; the dependencies are in a volume.>
- After a change of the dependencies, remove the dependency volume and build
  again: `docker compose -f sandbox/compose.yaml rm -sf app`, then
  `docker volume rm sandbox-<project>_<deps>`.
- Docker's build cache stays after deletion; `docker builder prune` clears it
  for every project.
- Verified on <platform and engine>. <Other platforms: untested.>
- <Project-specific limits.>
