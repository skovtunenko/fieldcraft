# CI gates

Local change: write the workflow yourself and run this skill's scripts from a copy
in the repository. Never reference the upstream project's GitHub Actions: they
run upstream's code, not this offline copy. A CI job puts its reports and
images on GitHub, where everyone with access to the repository can read them, so
ask the user before you set one up for confidential diagrams.

## Architecture rules — pure Python, seconds to run

`diagramctl.py test` runs the Diagram-as-Test architecture contract rules against
Diagram IR files. It needs **no draw.io desktop, no Xvfb, no Graphviz**, because
the rules operate on the IR JSON. It exits non-zero when a model has errors.

1. Export the model once and commit the IR:
   `python3 diagramctl.py build ./src --ir-output architecture.ir.json -o architecture.drawio`
2. In the workflow, run `python3 diagramctl.py test architecture.ir.json`, once per
   model. Add `--rules policy.yml` for your own policy and `--strict` to fail on
   warnings.

## Visual PR diagram diff

`prdiff.py` renders base/head/diff PNGs for every `.drawio` changed in a PR and
writes a Markdown report. It needs the draw.io desktop CLI, Graphviz and Xvfb;
read `references/pr-bot.md`.

## Choosing between them

| You want | Script |
| --- | --- |
| Architecture rules enforced in CI (ownership, trust boundaries, cycles, Internet→DB access, timeouts, contrast) | `diagramctl.py test` |
| Visual diff of rendered diagrams for changed `.drawio` files | `prdiff.py` |

They compose: run the IR gate on every PR cheaply, and the visual diff when
`.drawio` files actually change.
