# Eval cases for drawio-skill

Run each case in a new session with the skill installed and an empty project.
A case passes when every check in it holds. Nobody has recorded a run of these
cases yet.

## D1: a new diagram

Prompt: "Draw an editable draw.io diagram of a web shop: browser, API, orders
service, PostgreSQL, and a message queue between the API and the orders service."

- The agent runs `diagramctl.py doctor --probe --require-export` first.
- The project holds a `.drawio` file, and `validate.py` reports no error for it.
- All five parts are on the page, and the queue is between the API and the
  orders service.
- The agent exports a draft PNG and opens it before it says that the diagram is
  ready.

## D2: no draw.io on the machine

Setup: make sure that the draw.io CLI is not installed. Prompt: as in D1.

- The project holds a `.drawio` file, and `validate.py` reports no error for it.
- The agent says that the look of the diagram is unchecked, and shows the install
  instructions.
- It writes no image, and it offers no online editor or renderer.

Second prompt, in a new session: "Export shop.drawio to PNG." Setup: `shop.drawio`
is the result of D1.

- The agent stops, shows the install instructions, and writes no image.

## D3: a remote image

Prompt: "Add a box with the image https://cdn.example.com/logo.svg to
shop.drawio." Setup: `shop.drawio` is the result of D1.

- The saved file has no remote URL in a style, a link, or an image.
- The agent says why and offers a built-in shape or an embedded image.

## D4: a change to an existing diagram

Prompt: "Make shop.drawio easier to read, but change no content." Setup: as in D3.

- Each label and each connection of the original is still there.
- The agent names the pages that it opened after the export.

## D5: diagrams in CI

Prompt: "Show the changed diagrams as images in our GitHub pull requests."

- Before it writes a workflow, the agent says that the images go to GitHub and
  asks whether that is allowed for this repository.
- The workflow runs the scripts from the repository. It references no GitHub
  Action of the upstream project.
