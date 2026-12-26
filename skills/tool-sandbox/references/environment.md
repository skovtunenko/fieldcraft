# Environment layout

Read this before you create, change, or remove an environment. `<skill>` is this skill's directory. `<project>` in a name is the project directory's name in lower case, with every character outside `a-z0-9_-` replaced by `-`.

## Files

```text
sandbox/
  compose.yaml   from <skill>/assets/compose.template.yaml
  Dockerfile     written for this project by the rules below
  README.md      from <skill>/assets/env-README.template.md, every placeholder filled
```

When `sandbox/` exists without the marker line, stop and ask the user for another directory name. Before Create, this command must print nothing:

```bash
docker compose ls -a -q --filter 'name=^sandbox-<project>$'
```

When it prints the name, another directory of the same name owns that Compose project and its volumes: add a suffix to `<project>` and check again.

## What to find out

| Fact | Where to read it |
| --- | --- |
| Runtime and version | `pyproject.toml`, `.python-version`, `package.json` (`engines`), `.nvmrc`, `go.mod`, `Cargo.toml`, `Gemfile`, `.tool-versions`, `mise.toml`, CI workflow files |
| System packages | README install section, CI steps, the project's own Dockerfile |
| Services (database, cache, queue) | the project's own Compose file, `.env.example`, config files, README |
| Install, run, and test commands | README, `Makefile`, `package.json` scripts, mise tasks, CI steps |
| Ports | README, config files, `EXPOSE` lines |
| Environment variables | `.env.example`, README |

The project's own Dockerfile, Compose file, and dev container are sources of facts. Do not run them and do not copy them. These lines in them are unsafe, never go into `sandbox/`, and are listed in the report with file and line: `privileged`, `network_mode: host`, `pid: host`, `cap_add`, `devices`, a mount of the Docker socket, and a mount of any path outside the project.

## Network

`open` is the default. Take a smaller choice when the user asked for no network. State the choice in the README.

| Choice | The container can | Take it when |
| --- | --- | --- |
| `none` | reach nothing; no ports | the user asked for no network, and the project has no services |
| `internal` | reach the other services of this environment; no internet, no ports | the user asked for no network, and the project has services. Every service carries `networks: [internal]`; a service without the line gets internet |
| `open` | reach the internet; its ports answer on `127.0.0.1` of the host only | always, unless the user asked for no network |

A Compose network that publishes a port also gives internet access, so say with `open` that the code can call out.

## compose.yaml

- `name: sandbox-<project>`. Every container, network, and volume then carries that name, and one command removes them.
- The `app` service mounts the project at `/work` read-write, so an edit on the host shows in the container and a file the container writes shows on the host. When the user named folders, mount only those, each at `/work/<folder>`. Nothing else of the host is mounted. `sandbox/` is mounted over itself read-only, so code in the container cannot rewrite the files that the host's next `up` runs. For code that the user did not write, mount an existing `.git` the same way: `- ../.git:/work/.git:ro`.
- Each dependency directory inside the project tree (`node_modules`, `.venv`, `vendor`, `target`) gets a named volume at the same path. Docker fills a new named volume from the image, so the mount of the project does not hide the dependencies that the build installed.
- Variables come from `.env.example` with development values, written under `environment:`. In a value that points at a service, replace `localhost` with the service name. Never copy a real secret and never add `env_file`. When the project needs a real secret, name the variable in the report and leave it out.
- A service uses its official image at an exact version (`postgres:17.2`) and publishes no port unless the user asked. Its data is in a named volume at the path that the image declares: `docker image inspect <image> --format '{{json .Config.Volumes}}'`.
- A service has a `healthcheck` with the readiness command of its software (`pg_isready`), and `app` lists it under `depends_on` with `condition: service_healthy`. Without that, the first request of the smoke call meets a service that is still starting.
- Publish a port as `"127.0.0.1:<port>:<port>"`. The program must listen on `0.0.0.0` inside the container: set the project's own option or variable for that.
- `command` is `["sleep", "infinity"]` for a development environment, so the user runs commands with `exec`. It is the project's run command only when the user asked to run the project and the project is a server that keeps running; then delete the "Run the project" row of the README.

## Dockerfile

- `FROM` the runtime's official image at an exact version (`node:22.12.0-slim`): chosen and read as the Rules of `SKILL.md` say. A digest and apt package versions are not pinned here; only a managed tool pins those.
- Install system packages with `apt-get install -y --no-install-recommends` and remove `/var/lib/apt/lists/*` in the same `RUN`.
- `WORKDIR /work`. Copy only the manifest and lock files, then run the project's install command, so dependencies are in the image. Put the dependency directory outside `/work` when the package manager has a setting for it (`UV_PROJECT_ENVIRONMENT=/opt/venv`); otherwise give it a named volume as above. When the install command needs the source (`cargo build`, an install of the project itself), copy the source for that step too.
- The image is not the source's home: at run time the mount provides it.

## Build and smoke

```bash
docker compose -f sandbox/compose.yaml build
docker compose -f sandbox/compose.yaml up -d --wait
docker compose -f sandbox/compose.yaml exec app <smoke call>
docker compose -f sandbox/compose.yaml stop
```

The smoke call proves two things: the runtime starts (`node --version`), and one dependency of the project loads or the project's own command answers (`--help`, a quick test, or a request to its port from the host). When `command` is `sleep infinity`, start the server for that request with `exec -d app <run command>`. Failing tests of the project are the project's state: report them, and count the environment as created when the runtime and the dependencies work.

After a change of the dependencies, the named volume still holds the old ones. Remove that volume only, because `down --volumes` also deletes the data of the services, and build again:

```bash
docker compose -f sandbox/compose.yaml rm -sf app
docker volume rm sandbox-<project>_<deps>
```

## Project instructions

When the code is the user's own and the project has `AGENTS.md` (else `CLAUDE.md`), add one line there: "Start the sandbox with `docker compose -f sandbox/compose.yaml up -d` and run project commands with `docker compose -f sandbox/compose.yaml exec app <command>`; nothing is installed on the host." Remove takes that line out again. Leave the instruction files of downloaded code as they are; `sandbox/README.md` carries the commands.

## Remove

```bash
docker compose -f sandbox/compose.yaml down --rmi local --volumes --remove-orphans
rm -r sandbox
```

`--rmi local` removes the images built here. Images pulled for services (`postgres:17.2`) can serve other projects: list them in the report with their `docker image rm` command, and remove them only when the user says so. Remove with `rmdir` each empty dependency directory that Docker created in the project tree as a mount point.

Verify that both commands print nothing:

```bash
docker compose ls -a -q --filter 'name=^sandbox-<project>$'
docker volume ls -q --filter label=com.docker.compose.project=sandbox-<project>
```
