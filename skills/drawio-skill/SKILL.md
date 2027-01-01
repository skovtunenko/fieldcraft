---
name: drawio-skill
description: Creates, edits, converts, checks, and exports editable draw.io diagrams offline, with the local draw.io CLI. Use when the user asks for draw.io, diagrams.net, or an editable diagram; prefer Mermaid or PlantUML when a diagram as code is enough.
license: LicenseRef-MITNC-1.0
allowed-tools: [Bash, Read, Write]
metadata:
  version: "2027.101.2"
  kind: tool
  state: stateful
  inspired-by: "https://github.com/Agents365-ai/drawio-skill"
---

# Draw.io Architecture Studio

Produce editable `.drawio` artifacts, not flattened pictures. The preferred
entrypoint is `scripts/diagramctl.py`, which unifies generation, incremental
sync, multi-view projection, semantic queries/tests/reviews, failure analysis,
and accessible publishing over a shared Diagram IR.

## Preflight (mandatory, before anything else)

Run once per session, from this skill directory:

```bash
python3 scripts/diagramctl.py doctor --probe --require-export
```

If it exits non-zero, there is no local draw.io to render with:

- For a new or changed diagram, author the `.drawio` file, run every check that
  needs no CLI (`validate.py`, and `diagramctl.py test` when in scope), skip
  each export, and hand over the file. Say plainly that nobody has seen how it
  looks, and show the install instructions that the command printed.
- For a request that needs only an export of an existing file (PNG, SVG, PDF),
  stop and show the install instructions.

Never substitute a browser, diagrams.net or any other online renderer for the
missing CLI.

## Offline only

Treat every diagram as confidential. Nothing leaves the machine:

- Render, export and inspect only with the local draw.io CLI.
- Never put a remote resource into a diagram: no `image=https://…`, no
  `fontSource=` web fonts, no external `link=` or HTML `src=`/`href=`. Use
  built-in draw.io shapes and stencils (`mxgraph.aws4.*`, `mxgraph.azure.*`,
  `mxgraph.gcp2.*`, `mxgraph.kubernetes.*`, …) or a `data:` URI.
- `validate.py` reports any such reference as `E-EXTERNAL-REF`, which fails
  the run. Fix it; do not work around it.

## Choose the workflow

| Request | Route |
| --- | --- |
| Natural-language diagram with precise styling | Read `references/diagram-types.md`, then `references/xml-authoring.md` and author XML |
| Standard flowchart/mindmap/gantt/timeline/etc. with no special styling | If draw.io >=30, read `references/mermaid-authoring.md` and convert Mermaid to native `.drawio` |
| Large graph (~15+ nodes) that needs automatic layout | Use `autolayout.py`; read `references/autolayout.md` before passing any `--layout` value |
| Code, Terraform, K8s, compose, SQL, OpenAPI, AsyncAPI, or CI source | Use `diagramctl.py build`; read `references/diagram-ir.md` |
| Protocol Buffers schema (.proto) | Use `protoimports.py` or `diagramctl.py build`; read `references/toolbox.md` |
| GraphQL SDL schema (.graphql/.gql) or introspection JSON | Use `graphqlerd.py` or `diagramctl.py build`; read `references/toolbox.md` |
| Running cluster/stack/cloud (actual state, not declared config) | Read `references/live-infra.md`, then use `tfstate.py`, `dockerimports.py`, or `k8simports.py -` |
| Update a generated diagram without losing manual layout | Use `diagramctl.py sync`; read `references/diagram-ir.md` |
| Change an existing hand-made `.drawio` (restyle, re-layout, add or fix content) | Follow "Editing an existing diagram" below |
| Executive/system/deployment/data-flow/security views | Use `diagramctl.py views`; read `references/diagram-ir.md` |
| Query, architecture policy, review, what-if, or guided walkthrough | Read `references/semantic-workflows.md` |
| MCP host (Claude Desktop, Cursor, VS Code, Codex) should call these workflows | Register `scripts/diagramctl_mcp.py`; read `references/mcp.md` |
| Prompt phrasing for a diagram type or semantic workflow | Read `references/cookbook.md` |
| Enforce architecture rules or visual diffs in GitHub Actions CI | Read `references/ci-gate.md` |
| Rendered before/after/diff images as a PR review comment | Use `prdiff.py`; read `references/pr-bot.md` |
| Existing `.drawio` to HTML/PPTX/Mermaid/Markdown/animation/runbook | Read `references/toolbox.md`; `diagramctl.py transform` exposes the existing tools |
| Pipeline, journey, or subsystem map drawn as a metro/subway map | Use `tubemap.py`; read `references/tubemap.md` |
| Shape or cloud/vendor icon | Read `references/shapes.md`; never guess shape names. AI/LLM vendor logos (OpenAI, Claude, Gemini, LangChain, ...): use `scripts/local_aiicons.py`, read `references/local-ai-icons.md`. Other brand logos without a built-in stencil (Databricks): use a labelled generic shape |
| Learn/apply/manage a visual style | Read `references/style-presets.md` |
| Extract a reusable style from an existing diagram or theme | Read `references/style-extraction.md` |
| Existing image to editable diagram (screenshot, whiteboard photo, legacy PNG) | Read `references/derasterize.md` |
| Export/platform problem | Read `references/troubleshooting.md`; for access/network questions read `references/security.md` |

## Unified CLI

Run from this skill directory, or replace `scripts/` with the absolute path to
this skill's scripts directory:

```bash
python3 scripts/diagramctl.py doctor --probe --require-export
python3 scripts/diagramctl.py build model.json --from ir -o architecture.drawio
python3 scripts/diagramctl.py build ./infra --from terraform --group \
  --ir-output architecture.ir.json -o architecture.drawio
python3 scripts/diagramctl.py sync architecture.drawio ./infra --from terraform \
  -o architecture.next.drawio
python3 scripts/diagramctl.py views architecture.ir.json \
  --views executive,system,deployment,dataflow,security -o views.drawio
python3 scripts/diagramctl.py test architecture.drawio --rules policy.yml
python3 scripts/diagramctl.py review architecture.drawio -o review.md
python3 scripts/diagramctl.py query architecture.drawio --from internet --to orders-db
python3 scripts/diagramctl.py whatif architecture.ir.json --fail kafka \
  --drawio kafka-failure.drawio -o impact.json
python3 scripts/diagramctl.py story architecture.ir.json -o walkthrough.html
```

`doctor` does not launch GUI tools unless `--probe` is passed;
`--require-export` makes it fail when the local draw.io CLI is missing. Core
semantic commands are offline and stdlib-only.

## Creation workflow

The preflight above prints the absolute path of the draw.io CLI; use it for
every native export (see Export invariants below). The bundled exporters
resolve it themselves, so a name mismatch (`drawio` vs `draw.io.exe`) does
not block them.

1. Infer the diagram type, audience, scope, output format, and location from the
   request. Ask only when a missing choice materially changes the result;
   default to PNG plus `.drawio` in the working directory.
2. Select the authoring route from the table above. For a data-backed diagram,
   prefer Diagram IR and preserve provenance. For a large graph, use an importer
   or `autolayout.py`; do not hand-place more than roughly fifteen nodes.
3. Resolve an explicitly named style preset, or the user's default preset, as
   documented in `references/style-presets.md`. Structural diagram conventions
   and visual presets compose; they do not replace each other.
4. Generate the `.drawio`, then run structural validation:

   ```bash
   python3 scripts/validate.py diagram.drawio --score
   ```

   When semantic metadata or an architecture policy is in scope, also run
   `diagramctl.py test`. Do not present inferred semantic findings as verified
   runtime facts.
5. Export a draft PNG without embedded XML and inspect it visually. Fix obvious
   overlap, clipping, disconnected edges, edge-through-node routing, stacked
   edges, and unreadable labels. Stop automatic vision repair after two rounds.
   When a visual check is inconclusive, export a draft SVG with the local CLI
   and read each edge's `<path>` segments and label anchor coordinates from it
   (see `references/troubleshooting.md` → "Verifying the rendered output") —
   vision alone both misses geometry defects and hallucinates new ones.
   - Export covers the first page only. In a multi-page file, export and open
     every page you changed with `-p <n>` (1-based).
   - Record each defect as `page / cell ID | defect | fix` and recheck every
     one in the next export. A clean `validate.py` run does not clear a
     visual defect.
   - A page that needs extreme zoom-out to read is too dense. Move explanation
     to a linked detail page; do not shrink fonts or append a second diagram
     below the first.
   - Report which pages you actually inspected. An exported image you did not
     open is not a visual check.
6. Show the draft and apply targeted edits. Preserve existing geometry for
   local changes. Use `sync` for source-backed changes and write a reviewable
   output; use `--prune` only when deletion was requested.
7. After approval, create final requested formats and report both editable
   source and export paths.

## Export invariants

Resolve the available binary once, to an **absolute path**, and use that exact
path for the run. `scripts/drawio_cli.py` does this for every bundled exporter
(`buildup.py`, `drawio2pptx.py`, `drawiohtml.py`, `prdiff.py`, `svgflow.py`,
`timelapse.py`), and `diagramctl.py doctor` reports the result. It tries both
PATH names, then the macOS app bundle and the Windows install directories:

- macOS Homebrew and Linux packages: `drawio` (no dot)
- Windows: `draw.io.exe` (with the dot). `drawio` does not exist there, and
  `subprocess` cannot launch a `.cmd`/`.bat` shim, so never pass a bare name.
- macOS app bundle: `/Applications/draw.io.app/Contents/MacOS/draw.io`
- Windows install directories: `%ProgramFiles%\draw.io\draw.io.exe`,
  `%LOCALAPPDATA%\Programs\draw.io\draw.io.exe`

**WSL and headless Linux:** draw.io needs a display even for `-x` export.
Without `DISPLAY`/`WAYLAND_DISPLAY` (the WSL default) it hangs or exits without
writing a file, so run every draw.io command through `xvfb-run -a` (package
`xvfb`). The bundled scripts and `doctor --probe` add the wrapper themselves;
add it yourself to the commands below.

The commands below use `drawio`; substitute your resolved path.

```bash
# Draft for visual inspection: never use -e here
drawio -x -f png --width 2000 -o diagram.png diagram.drawio

# Final editable PNG
drawio -x -f png -e -s 2 -o diagram.drawio.png diagram.drawio
python3 scripts/repair_png.py diagram.drawio.png

# Final editable SVG/PDF
drawio -x -f svg -e --embed-svg-images -o diagram.svg diagram.drawio
drawio -x -f pdf -e -o diagram.pdf diagram.drawio
```

Do not combine `--width` and `-s`. Embedded PNG exports require
`repair_png.py`; draft PNGs used by vision must not use `-e`. On Linux headless,
follow `references/troubleshooting.md` rather than improvising Electron flags.
If the CLI crashes in a macOS sandbox, try one permitted escalated run, then
deliver the `.drawio` file and report the failure; do not repeatedly launch it
and do not fall back to an online renderer.

## Editing an existing diagram

For a diagram you did not just generate, protect its content before changing
its look:

1. Parse it with an XML parser, never with a regex across cells: a match can
   pair one cell's label with another cell's geometry and erase text.
   Compressed pages (base64, raw deflate, URL-encoded) must be decoded first.
2. Record what must survive: pages, named nodes, edges with their endpoints,
   and critical labels.
3. Keep changes to meaning apart from changes to presentation. Restyling or
   re-layout must not drop text, branches, outputs or provenance. Keep the
   accepted layout and notation; do not rebuild the diagram in another
   notation (for example Mermaid) or layout unless asked.
4. When input is missing, report it; do not draw an empty or placeholder box.
5. After the change, compare the file with the record and pass the critical
   labels to the validator:

   ```bash
   python3 scripts/validate.py diagram.drawio --require-text "Orders API" \
     --require-text "Payments DB"
   ```

   Treat any new `W-EMPTY-LABEL` or `W-UNCONNECTED-END` warning as a probable
   loss until you have checked it.

## Editing and identity

- Use stable semantic IDs and never reuse reserved IDs `0` or `1`.
- Every edge requires `<mxGeometry relative="1" as="geometry"/>`.
- For a local edit, change the matching cell only; for a global direction
  change, regenerate/re-layout the page.
- Keep provenance, `data-model-id`, semantic properties, manual geometry, and
  manual styles intact unless the user requests otherwise.
- When reconciling, retain removals as reviewable faded elements by default.
- For edges stacked at a boundary, run `edgeports.py`; add waypoints when an
  edge still crosses an unrelated shape. There is no CLI-only edge rerouter
  that preserves node positions.

## Quality and trust

An attractive diagram can still be wrong. Prefer source-backed relationships,
show provenance where useful, distinguish exact extraction from AI inference,
and keep architecture review findings framed as prompts. Story HTML must remain
self-contained, keyboard usable, and include a text alternative. Never include
secrets in node properties or provenance because they are embedded in outputs.

For all focused scripts and composition patterns, read `references/toolbox.md`;
load only the task-specific reference needed for the current request.
