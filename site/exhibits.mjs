// Exhibit renderers for the skill cards. Each returns {html, files, partial, note}:
// `files` lists the skill files that the exhibit quotes verbatim (build.mjs checked each quote),
// `partial` names the verbatim part when the rest is an illustration, `note` is one more caption sentence.

export const esc = (text) => String(text).replace(/[&<>"]/g, (c) => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;"})[c]);
/** Escapes text, then turns `code` into a code span. */
export const inline = (text) => esc(text).replace(/`([^`]+)`/g, "<code>$1</code>");
export const icon = (name) => `<svg class="ico" aria-hidden="true" focusable="false"><use href="#i-${name}"/></svg>`;

/** A file excerpt on a paper sheet. `comment` is the line-comment prefix to dim, `marker` a pattern to highlight. */
export function code(excerpt, {title, comment, marker}) {
  const lines = excerpt.text.split("\n").map((line) => {
    let html = esc(line);
    if (marker) html = html.replace(marker, '<span class="syn-marker">$&</span>');
    return comment && line.trimStart().startsWith(comment) ? `<span class="syn-comment">${html}</span>` : html;
  });
  return {files: [excerpt.file], html: `<div class="sheet-bar">${icon("file")}<span>${esc(title)}</span></div><pre class="sheet" tabindex="0">${lines.join("\n")}</pre>`};
}

/** A terminal. A string is a command that the reader types; a quote object is output that the skill prints. */
export function terminal(lines, {note} = {}) {
  const html = lines.map((line) => line.file
    ? `<span class="t-out">${esc(line)}</span>`
    : `<span class="t-cmd"><span class="t-ps">$</span> ${esc(line)}</span>`).join("\n");
  return {files: [...new Set(lines.filter((line) => line.file).map((line) => line.file))], partial: "Error text", note, html: `<pre class="term" tabindex="0">${html}</pre>`};
}

/** Before and after. `after` is a paragraph; `steps` adds a numbered list under it. */
export function rewrite({before, after, steps = [], extra = "", note}) {
  const list = steps.length ? `<ol>${steps.map((step) => `<li>${inline(step)}</li>`).join("")}</ol>` : "";
  return {files: [], note, html: `<div class="rewrite"><div class="rw rw-before"><div class="rw-tag">Before</div><p>${inline(before)}</p></div><div class="rw rw-after"><div class="rw-tag">After</div>${after ? `<p>${inline(after)}</p>` : ""}${list}</div></div>${extra}`};
}

/** A conversation. Each turn is {who: "you" | "agent", html}. */
export function chat(turns, {files = [], partial, note} = {}) {
  const html = turns.map((turn) => `<div class="turn turn-${turn.who}"><div class="turn-who">${turn.who === "you" ? "You" : "Agent"}</div><div class="turn-body">${turn.html}</div></div>`).join("");
  return {files, partial, note, html: `<div class="chat">${html}</div>`};
}

/** Markup that one module owns. */
export const raw = (html, {files = [], partial, note} = {}) => ({files, partial, note, html});
