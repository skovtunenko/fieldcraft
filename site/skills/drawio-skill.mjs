import {chat, esc} from "../exhibits.mjs";

// The exhibit is eval case D3. The reply quotes the fix that validate.py prints.
export default (skill) => ({
  start: "auto",
  say: "when you ask for draw.io or an editable diagram",
  does: "Creates, edits, converts, checks, and exports diagrams as editable `.drawio` files. The source can be a description, code, Terraform, Kubernetes manifests, SQL, or an API schema. A fork of [Agents365-ai/drawio-skill](https://github.com/Agents365-ai/drawio-skill) that works with the local draw.io CLI only.",
  problem: "An agent writes draw.io XML without a look at the result: labels overlap, lines cross boxes, and an image or a preview link points to an outside server.",
  why: "You get a file that you can go on editing, checked by a script and in an exported image. The check fails on each remote resource, so opening the diagram loads nothing from outside.",
  facts: [`${skill.files("data/local-ai-icons").length} bundled AI vendor logos`],
  exhibit: chat([
    {who: "you", html: "<p>Add our logo to <code>shop.drawio</code>: <code>https://cdn.example.com/logo.svg</code></p>"},
    {who: "agent", html: `
<p>I did not link the image. <code>validate.py</code> stops on it: <code>${esc(skill.quote("scripts/validate.py", "E-EXTERNAL-REF"))}</code>, “${esc(skill.quote("scripts/validate.py", "offline only: use a built-in draw.io shape or stencil"))}”.</p>
<p>Give me the SVG file, and I embed it in the diagram. Then the logo also shows with no network.</p>`},
  ]),
});
