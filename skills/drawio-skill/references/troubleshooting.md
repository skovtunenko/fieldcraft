# Troubleshooting — Common Mistakes

Read this when something looks wrong in the output (rendering, export, layout, edges) or when a CLI invocation fails. Most rows have a one-line fix.

| Mistake | Fix |
|---------|-----|
| Missing `id="0"` and `id="1"` root cells | Always include both at the top of `<root>` |
| Shapes not connected | `source` and `target` on edge must match existing shape `id` values |
| Self-closing edge `mxCell` (`<mxCell ... edge="1" />`) | Use the expanded form with `<mxGeometry relative="1" as="geometry" />` child — self-closing edges won't render |
| `--` inside XML comments | Illegal per XML spec — use single hyphens or rephrase |
| Special characters in `value` | Use XML entities: `&amp;` `&lt;` `&gt;` `&quot;` |
| Literal `\n` in label text | Use `&#xa;` for line breaks in `value` attributes |
| Overlapping shapes | Scale spacing with complexity (200–350px); leave routing corridors |
| Edges crossing through shapes | Add waypoints, distribute entry/exit points, or increase spacing |
| Arrowhead overlaps bend | Final edge segment before target must be ≥20px — increase spacing or add waypoints |
| Iteration loop never ends | After 5 rounds, suggest user open .drawio in draw.io desktop for fine-tuning |
| `command not found: draw.io` after `brew install --cask drawio` | Homebrew installs the binary as `drawio` (no dot). Use `drawio --version`, not `draw.io --version`. The dot-name only exists inside the `.app` bundle (`/Applications/draw.io.app/Contents/MacOS/draw.io`) and on Windows (`draw.io.exe`). |
| Export command not found on macOS | Try full path `/Applications/draw.io.app/Contents/MacOS/draw.io` |
| `where drawio` finds nothing on native Windows although draw.io is installed | Normal: the installer names the executable `draw.io.exe` (with the dot), so `where draw.io` is what resolves. Bundled exporters handle this; `python3 scripts/diagramctl.py doctor` prints the resolved absolute path. |
| Bundled script says "draw.io CLI not found on PATH" on Windows although `where draw.io` works | The install directory (`C:\Program Files\draw.io` or `%LOCALAPPDATA%\Programs\draw.io`) is not on PATH. Add it, or rely on the default-location probe the scripts run. Never wrap the CLI in a `.cmd`/`.bat` shim: Windows `CreateProcess` only appends `.exe` and will not launch it. |
| Vision returns "Unable to resize image — dimensions exceed the 2576x2576px limit" | The preview PNG is too large for Claude's vision API. Re-export with `--width 2000` instead of `-s 2` (the flag is `--width`; there is no short `-w` — passing `-w 2000` silently breaks input-file parsing and drawio errors with "input file/directory not found"). For very tall-narrow diagrams that still overshoot, use `--height 2000` instead. |
| Linux/WSL: blank/error output, hang, or no output file headlessly | No display (`DISPLAY`/`WAYLAND_DISPLAY` unset, the WSL default). Prefix the command with `xvfb-run -a` (package `xvfb`); the bundled scripts do this automatically |
| Linux: `--no-sandbox` placed before input file (parsed as filename) | Move `--no-sandbox` to the very end of the command (drawio-desktop#249, #1056) |
| Linux: `Failed to get 'appData' path` / `Home directory not accessible` | `export HOME=/tmp` before invoking drawio (drawio-desktop#127) |
| Linux server: segfault / EGL / MESA `failed to load driver` errors | Add `--disable-gpu` (suppresses Chromium GL init when no GPU available) |
| PDF export fails | Ensure Chromium is available (draw.io bundles it on desktop) |
| Background color wrong in CLI export | Known CLI bug; add `--transparent` flag or set background via style |
| Vision returns 400 "Could not process image" on draft PNG | Re-export the preview without `-e` (issue #8). Root cause is a truncated IEND chunk in `-e` PNGs, not the `zTXt` chunk itself — but skipping `-e` for the preview is the simplest fix. |
| Final `-e` PNG won't open in image viewers / vision APIs | Run `python3 <this-skill-dir>/scripts/repair_png.py <path>`. draw.io CLI emits `-e` PNGs with an 8-byte truncation at IEND. SVG/PDF unaffected. |
| WSL2: `drawio` / `draw.io` not found | The CLI lives on the Windows side. Use the Windows desktop exe via `/mnt/c`: `"/mnt/c/Program Files/draw.io/draw.io.exe"` (for a per-user install, see "WSL2 / Windows specifics" below). |
| WSL2: opening an exported file fails with a `/mnt/c/...`-style path | `cmd.exe` can't resolve WSL paths — convert first: `cmd.exe /c start "" "$(wslpath -w diagram.drawio.png)"`. The empty `""` after `start` is the (required) window title. |
| draw.io CLI missing or failing | The skill has no online fallback: deliver the `.drawio` file with its look unchecked, and stop only when the request is an export (`SKILL.md` → Preflight). Run `python3 <this-skill-dir>/scripts/diagramctl.py doctor --probe --require-export` and give the user the install instructions it prints. |
| Vision review approves a broken render (or hallucinates routing such as "the arrow wraps around the box") | Never let vision be the only gate for edge geometry. Export a draft SVG with the local CLI, then parse `<path d="…">` per edge (straight? single intended segments? tip before the target border?) and `foreignObject` `padding-top/margin-left` for label anchors — see "Verifying the rendered output" below. |

## WSL2 / Windows specifics

**Locate the CLI.** Detect WSL2 with `grep -qi microsoft /proc/version`. On WSL2 the
export CLI is the Windows desktop exe, reached through `/mnt/c` (quote the path —
it contains a space):

```bash
"/mnt/c/Program Files/draw.io/draw.io.exe" --version
# per-user install fallback:
LOCAL="$(wslpath "$(powershell.exe -NoProfile -Command '$env:LOCALAPPDATA' | tr -d '\r')")"
"$LOCAL/Programs/draw.io/draw.io.exe" --version
```

**Open a file.** Convert the WSL path to a Windows path first; `cmd.exe` cannot
follow `/mnt/c/...`:

```bash
cmd.exe /c start "" "$(wslpath -w diagram.drawio.png)"
```

## Verifying the rendered output (local SVG export)

When a visual check is inconclusive, verify geometry from the renderer's own
output instead of eyeballing a screenshot. Export a draft SVG with the local CLI
(no `-e`; on headless Linux prefix `xvfb-run -a`):

```bash
drawio -x -f svg -o draft.svg diagram.drawio
```

Then check with a script, not by eye:

- **Edge paths**: every stroke `<path d="M …">` should contain only the segments
  you intended. A segment crossing a shape it does not terminate at, an
  unexpected `Q` pair mid-segment (the 1–2 px S-wiggle from a misaligned
  `entryX`), or an arrow tip past the target border are XML defects — fix the
  file, don't re-route by hand.
- **Label anchors**: label `foreignObject`s expose `padding-top: <y>px;
  margin-left: <x>px`; assert each label box lands in empty space (no edge
  segment, no shape boundary, no second label).
