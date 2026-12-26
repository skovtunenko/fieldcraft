# <name>

<!-- managed-by: tool-sandbox -->

<One or two sentences: what this tool is for in this project, and why it runs
in a container instead of being installed on the host.>

## Commands

`bin/` is on `PATH` inside this project through `.mise.toml`. Each entry is a
link to `shim.sh`, which runs the same-named command in the image.

| Command | Smoke call |
| --- | --- |
| `<cmd>` | `<cmd> --version` |

## Packages

| Package | Version | Source | Why this source |
| --- | --- | --- | --- |
| `<package>` | `<version>` | mise (`<backend>`) | available in mise for linux-x64 and linux-arm64 |
| `<package>` | `<version>` | apt | <why mise cannot provide it> |

Base image: `debian:trixie-slim@sha256:<base-digest>`. mise:
`ghcr.io/jdx/mise:<mise-version>@sha256:<mise-digest>` (build time only).

## What the container can see

- The working directory the command was called from, and the caller's temp
  root (`$TMPDIR`, or `/tmp`), each at its real path.
- Nothing else: no home directory, no other project. Widen one call with
  `TOOL_MOUNTS="/path/one:/path/two" <cmd> ...`.
- Network: `none`. <If tool.env sets NETWORK=bridge, state the reason here.>
- Forwarded host variables: none. <List each PASS_ENV name from tool.env and
  what it is for.>
- Every call is a fresh container (`--rm`, read-only root, scratch in tmpfs);
  the only lasting output is what the command writes into a mounted directory.

## Build

```bash
mise run <name>-build
```

The image tag is derived from `Dockerfile`, `mise.toml`, and `mise.lock`. After
any edit to them the shim refuses to run until the next build, so a stale image
is never used.

## Bump pins

1. Base image: `docker buildx imagetools inspect debian:trixie-slim` → put the
   index digest in `FROM`.
2. mise binary (only with a mise block): `docker buildx imagetools inspect
   ghcr.io/jdx/mise:<version>` → update the `COPY --from=` reference.
3. apt packages: run the `apt-cache policy` command in the `Dockerfile` comment
   and update each `<pkg>=<version>`.
4. mise packages: edit `mise.toml`, then `tools/<name>/build.sh --lock`.
5. `mise run <name>-build`, then update the tables above.

## Known limits

- Needs a running container engine; about one second of
  container start per call.
- Verified on <platform and engine>. <Other platforms: untested.>
- Only the listed apt packages are pinned; their dependencies resolve from the
  mirror at build time, so two builds on different days can differ below them.
- Pinned apt versions age out at Debian point releases; the build then fails on
  `apt-get install` until step 3 of "Bump pins" runs.
- <Tool-specific limits.>
