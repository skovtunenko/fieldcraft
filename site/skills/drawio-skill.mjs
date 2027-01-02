import {chat, esc} from "../exhibits.mjs";

const remoteLogoRefused = (skill) => chat([
  {who: "you", html: "<p>Add our logo to <code>shop.drawio</code>: <code>https://cdn.example.com/logo.svg</code></p>"},
  {who: "agent", html: `
<p>I did not link the image. <code>validate.py</code> stops on it: <code>${esc(skill.quote("scripts/validate.py", "E-EXTERNAL-REF"))}</code>, “${esc(skill.quote("scripts/validate.py", "offline only: use a built-in draw.io shape or stencil"))}”.</p>
<p>Give me the SVG file, and I embed it in the diagram. Then the logo also shows with no network.</p>`},
]);

export default (skill) => ({
  license: "[MITNC-1.0](https://github.com/skovtunenko/fieldcraft/blob/main/skills/drawio-skill/LICENSE), not MIT: Anthropic and its products get no rights",
  start: "auto",
  say: "when you ask for draw.io or an editable diagram",
  does: "Creates, edits, converts, checks, and exports diagrams as editable `.drawio` files. The source can be a description, code, Terraform, Kubernetes manifests, SQL, or an API schema. A fork of [Agents365-ai/drawio-skill](https://github.com/Agents365-ai/drawio-skill) that works with the local draw.io CLI only.",
  problem: "An agent writes draw.io XML without a look at the result: labels overlap, lines cross boxes, and an image or a preview link points to an outside server.",
  why: "You get a file that you can go on editing, checked by a script and in an exported image. The check fails on a shape with a remote image, web font or external link.",
  facts: ["Brand logos are downloaded by name and embedded; no part of your diagram is sent"],
  exhibit: remoteLogoRefused(skill),
});
