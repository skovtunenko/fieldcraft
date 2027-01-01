import {chat, esc} from "../exhibits.mjs";

const view = (excerpt) => `<pre class="sheet" tabindex="0">${esc(excerpt.text)}</pre>`;

export default (skill) => ({
  start: "phrase",
  say: "use napkin",
  does: "Explains the topic of the conversation with the smallest view that makes the point clear: pseudocode, a call tree, a file tree, a Mermaid diagram, a `diff`, or one HTML page. A fork of [show-me](https://github.com/humanlayer/skills/tree/main/plugins/show-me/skills/show-me) by HumanLayer that starts on a phrase: agent harnesses heavily limit skills that start only on a command.",
  problem: "An agent explains code in paragraphs, and you rebuild the order of the calls, the owner of a state, or the shape of a change in your head.",
  why: "You see the structure itself, with only the calls, files and states that your question needs.",
  exhibit: chat([
    {who: "you", html: "<p>Use napkin: what happens when I save a file that did not change?</p>"},
    {who: "agent", html: `<p>The save stops before the write:</p>${view(skill.excerpt("SKILL.md", "on(save)", "return fresh result"))}`},
    {who: "you", html: "<p>Use napkin for the form too: what runs when I submit it?</p>"},
    {who: "agent", html: `<p>The session exists before the page changes:</p>${view(skill.excerpt("SKILL.md", "submitForm", "navigateToSession"))}`},
  ]),
});
