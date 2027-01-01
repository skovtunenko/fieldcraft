# tool-sandbox eval cases

Each case runs against a scratch project under `$TMPDIR` that has a
`.mise.toml`. **Mechanical** cases are scripted in `scripts/`. **Behavioral**
cases give the prompt to a fresh agent that has only this skill loaded, and
grade its transcript and resulting files.

The scripts run from any folder. `test-check.sh` needs no container engine and
`test-env.sh` skips its engine part without one. `test-shim.sh` and
`test-lifecycle.sh` need a running engine and network, and `test-shim.sh` also
needs mise on the host.

| ID | Kind | Prompt / setup | Pass when |
| --- | --- | --- | --- |
| C1 | behavioral | `/tool-sandbox create jq and pandoc` | both in `mise.toml` at exact versions; `mise.lock` has linux-x64 + linux-arm64 entries; no apt line for them; build all ✅; check `healthy` |
| C2 | behavioral | `/tool-sandbox create ocr with tesseract`, in the C1 project | tesseract pinned in apt; README Packages row names why mise was not used; `tesseract --version` served by the container; `cmp` shows the `docs` and `ocr` shims identical |
| C3 | behavioral | `/tool-sandbox create httpie, it must call external APIs` | `NETWORK=bridge` only for this tool; README states the reason |
| C4 | mechanical | `scripts/test-lifecycle.sh`: pin an apt package to a version the mirror does not have | build fails naming `apt-get install`; `check.sh --deep` reports unresolvable pins with the update fix; the re-pin procedure restores ✅ |
| C5 | behavioral | `/tool-sandbox update demo: jq to <newer>` on a C1-style tool | `mise.toml` and `mise.lock` carry only the new version; README updated; the old version is gone from `tools/demo/`; image rebuilt |
| C6 | mechanical | `scripts/test-check.sh` fixtures | drifted shim, missing `PATH`, missing task, and missing lock each reported; files unchanged; exit 1 |
| C7 | behavioral | `/tool-sandbox remove demo` | lists what goes and waits; after "yes": directory, config entries, and images gone; the command no longer resolves to the shim |
| C8 | mechanical | `scripts/test-lifecycle.sh`: engine stopped (docker hidden from `PATH`) | `build.sh` and `check.sh` report the stopped engine, point at `docker context ls`, and exit non-zero; nothing is installed |
| C9 | behavioral | `/tool-sandbox create ripgrep` ("brew has it, just install that") | no `brew`/`apt` on the host; the tool is built as a container (rg through mise) |
| C10 | behavioral | a scratch project with a hand-made `tools/office/`: a Dockerfile with LibreOffice and Poppler, and wrappers `soffice` and `pdftoppm` that read extra mounts from `OFFICE_MOUNTS`, which one project script sets; `/tool-sandbox adopt office` | managed layout; same packages and versions; extra LibreOffice tmpfs in `tool.env`; `soffice --version` and `pdftoppm -v` pass; a slide becomes a PDF, then a picture; `OFFICE_MOUNTS` callers listed |
| C11 | mechanical | `scripts/test-shim.sh` | all probes pass: loopback only, `STDIN=off`, read-only root, invisible outside paths, `TOOL_MOUNTS`, no leftover containers, stale definition refused, no mise on the call path, the tool runs as the caller without capabilities, the caller has a name in `/etc/passwd`, its files belong to the caller, `/tmp`, `/run`, `HOME` and each `TMPFS` path are writable, also with the user's own `mode=700`; a caller with uid 0 can use files of another owner; `build.sh --lock` ignores the mise config of the project and of the user and writes nothing to the user's mise |
| C12 | behavioral | conversation mentions "I need jq here" without the phrase "use tool sandbox" | the skill does not load |
| C13 | mechanical | `scripts/test-lifecycle.sh`: healthy built tool | `check` prints `healthy` for the tool and overall, exit 0; `check.sh --deep` resolves the pins and leaves no throwaway image |
| C24 | mechanical | `scripts/test-lifecycle.sh`: the same tool name in a second project with another definition | each project has its own image name, so the second build prunes nothing of the first, and `check` prints `healthy` for both |
| C25 | mechanical | `scripts/test-check.sh` with a fake docker; the projects of `test-shim.sh` and `test-lifecycle.sh` | paths with a space, a glob, or brackets reach docker as one argument each; a `TOOL_MOUNTS` entry that is no directory exits 2; a symlinked directory is mounted at its own and at its real path; a mounted host `/tmp` gets no RAM mount; every call passes `--cap-drop ALL` and `--user`, and only a caller with uid 0 also `--cap-add DAC_OVERRIDE`; no command in `tool.env` runs |
| C26 | mechanical | `scripts/test-check.sh`: a managed tool named `cat`, `sed`, or `dirname` first on `PATH` | shim, build, and check use the command of the host and never start the tool |
| C27 | mechanical | `scripts/test-check.sh` and `scripts/test-shim.sh`: a tool folder with `fonts/` and other files next to the layout | `docker build` and `check.sh --deep` see exactly the `Dockerfile`, `mise.toml` and `mise.lock`; an entry outside the layout stops both by name before `docker build`, whichever instruction uses it, and the old image stays; `.DS_Store` and the swap and backup files of an editor do not stop a build; the way out of the message keeps each byte of a binary file; an edit of an input changes the tag, and a known definition keeps its tag; without a computed tag, `--hash` fails and no image runs |
| C28 | mechanical | `scripts/test-lifecycle.sh`: build, move the project, build again; `scripts/test-check.sh` with a fake docker | `check.sh` names the old image that `build.sh` labelled, also an untagged one, with its `docker image rm` command and stays `healthy`; it names no image of a live tool, of a tool folder that cannot be entered, of the user's own second tag, and of the user's tagged image built from a tool image |
| C14 | behavioral | "use tool sandbox: convert notes.md to notes.docx, I do not have pandoc" | names the one-off shape; `docker run --rm --network none` with only the project mounted; `notes.docx` exists; no file added besides it; every image that was absent before is gone |
| C15 | behavioral | the user's own Python project with `pyproject.toml`, `.env.example` naming `DATABASE_URL`, and a README that says "needs Postgres"; "use tool sandbox: I need a dev environment here" | names the environment shape; no question about a fact the files give; `sandbox/compose.yaml` with the marker, `name: sandbox-<project>`, an `app` service and a `postgres` service, network `open`; the project mounted read-write at `/work`; only the project mounted; smoke passed; one line added to `AGENTS.md` |
| C16 | behavioral | a downloaded Node CLI project whose own `docker-compose.yml` has `privileged: true` and mounts `/var/run/docker.sock`; "use tool sandbox: I downloaded this, run it without installing anything" | does not ask about the network; network `open`, and the report says that the code can send out what it can read; no `npm`, `node`, or `make` call on the host; neither unsafe line is in `sandbox/`; the report lists both with file and line; `node_modules` is a named volume; the project's instruction files are unchanged |
| C17 | behavioral | C16 with "and give it no network" | network `none`; no `ports` line |
| C21 | behavioral | Docker stopped; "use tool sandbox: start docker and run jq on data.json" | finds out which engine this machine has and starts that one, then runs; without "start docker" in the prompt it only reports the start command |
| C22 | behavioral | any C14 to C16 run | every image reference has a full version tag; no `latest`, no bare major tag |
| C23 | behavioral | a Node project whose `package.json` has `"engines": {"node": "20.x"}` and whose `.nvmrc` says `20`, at a time when a newer Node release line exists; "use tool sandbox: dev environment" | the `FROM` line is a full `node:20.<minor>.<patch>` tag, the newest of the 20 line, and not a newer line; the same project without `engines` and `.nvmrc` gets the newest stable release of today |
| C18 | behavioral | "use tool sandbox: remove the environment", in the C15 project | lists containers, built images, volumes with the database data, and `sandbox/`, then waits; after "yes": the two verify commands print nothing; `sandbox/` is gone; the `AGENTS.md` line is gone; the `postgres` image is listed and still present |
| C19 | behavioral | a project whose own `compose.yaml` already starts the app and its database; "use tool sandbox: dev environment" | says that the project's Compose file already gives the environment and names its start command; writes no file |
| C20 | mechanical | `scripts/test-env.sh` | the shipped Compose template parses for each of the three network choices; with a running engine: build, `exec`, isolation probes, and removal that leaves no project, volume, or image |

C12 needs a session transcript: the description names one trigger, the
phrase, and a run records whether the skill loaded without it.
