import {esc, icon, inline, raw} from "../exhibits.mjs";

const entry = (name, glyph = "folder") => `<span class="sbx-dir">${icon(glyph)}${esc(name)}</span>`;

const shape = ({name, when, say, images, network, stays, note, gone}) => `<section class="sbx-shape">
<h4>${name}</h4>
<p class="sbx-when">${esc(when)}</p>
<p class="sbx-say"><q>${esc(say)}</q></p>
<div class="sbx-box"><div class="sbx-tag">In the container</div>${images.map((image) => `<code>${esc(image)}</code>`).join("")}<span class="sbx-net">${network}</span></div>
<div class="sbx-stays"><div class="sbx-tag">Stays in the project</div>${stays}<p>${inline(note)}</p></div>
<div class="sbx-gone"><div class="sbx-tag">Goes away</div><p>${gone}</p></div>
</section>`;

export default (skill) => ({
  start: "phrase",
  say: "use tool sandbox",
  does: "Puts software in a Docker container instead of on your computer: one command for the task at hand, a tool that the project keeps, or the whole project with its services. The agent picks one of these three shapes from your request and names it before it starts.",
  problem: "A program that you need once stays on your computer. A project from the internet runs its install scripts with your account, beside your files and credentials.",
  why: "Delete the container and its image, and your computer is as it was. You still edit the project as usual, because a change on either side shows on the other at once.",
  facts: [
    "exact image versions, never latest",
    "unsafe lines in a project's own container files, such as privileged, are reported and not copied",
    "with network, the code in the container can send out what it can read in the mounted folders",
  ],
  exhibit: raw(`<div class="sbx-scene">
<div class="sbx-host"><div class="sbx-tag">Your computer</div>${entry("your project")}<p>Nothing gets installed here.</p></div>
<div class="sbx-mount">${icon("swap")}<span>read and write, <br>both ways</span></div>
<div class="sbx-box"><div class="sbx-tag">Container</div>${entry("your project")}<p>The software and its packages. It sees ${esc(skill.quote("SKILL.md", "no home directory, no Docker socket"))}, and no host credentials.</p></div>
</div>
<div class="sbx-shapes">${[
    {
      name: "One-off run",
      when: skill.quote("SKILL.md", "Software is needed for the task at hand and not after it."),
      say: "Convert notes.md to notes.docx.",
      images: [skill.quote("SKILL.md", "pandoc/core:3.6.1")],
      network: "network off unless you ask",
      stays: entry("notes.docx", "file"),
      note: "The output of the task and no other file.",
      gone: "The container after each command. The image after the task, unless you had it before.",
    },
    {
      name: "Managed tool",
      when: skill.quote("SKILL.md", "The project keeps using a command after this task."),
      say: "Create an ocr tool with tesseract.",
      images: [skill.quote("references/tool-layout.md", "debian:trixie-slim@sha256:…"), "tesseract"],
      network: "network off unless you ask",
      stays: entry("tools/ocr/"),
      note: "In this project, `tesseract` works like an installed command.",
      gone: "The container after each call. The folder and the images when you ask to remove the tool.",
    },
    {
      name: "Environment",
      when: `${skill.quote("SKILL.md", "The project itself must run or needs a place for development")}.`,
      say: "I downloaded this project. Run it without installing anything.",
      images: [skill.quote("SKILL.md", "node:22.12.0-slim"), skill.quote("references/environment.md", "postgres:17.2")],
      network: "network on unless you ask for none",
      stays: entry("sandbox/"),
      note: "The Dockerfile, the Compose file, and a README with the commands.",
      gone: "The containers, the images built for it, and the volumes, with one command. A service image such as postgres goes only when you say so.",
    },
  ].map(shape).join("")}</div>`),
});
