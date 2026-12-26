// Exhibit renderers for the skill cards. Each returns {html}.

export const esc = (text) => String(text).replace(/[&<>"]/g, (c) => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;"})[c]);
export const inline = (text) => esc(text).replace(/`([^`]+)`/g, "<code>$1</code>").replace(/\[([^\]]+)\]\((https:\/\/[^)\s]+)\)/g, '<a href="$2">$1</a>');
export const icon = (name) => `<svg class="ico" aria-hidden="true" focusable="false"><use href="#i-${name}"/></svg>`;

export function code(excerpt, {title, comment, marker}) {
  const lines = excerpt.text.split("\n").map((line) => {
    let html = esc(line);
    if (marker) html = html.replace(marker, '<span class="syn-marker">$&</span>');
    return comment && line.trimStart().startsWith(comment) ? `<span class="syn-comment">${html}</span>` : html;
  });
  return {html: `<div class="sheet-bar">${icon("file")}<span>${esc(title)}</span></div><pre class="sheet" tabindex="0">${lines.join("\n")}</pre>`};
}

export function terminal(lines) {
  const isSkillQuote = (line) => line.file;
  const html = lines.map((line) => isSkillQuote(line)
    ? `<span class="t-out">${esc(line)}</span>`
    : `<span class="t-cmd"><span class="t-ps">$</span> ${esc(line)}</span>`).join("\n");
  return {html: `<pre class="term" tabindex="0">${html}</pre>`};
}

export function rewrite({before, after, steps = [], extra = ""}) {
  const list = steps.length ? `<ol>${steps.map((step) => `<li>${inline(step)}</li>`).join("")}</ol>` : "";
  return {html: `<div class="rewrite"><div class="rw rw-before"><div class="rw-tag">Before</div><p>${inline(before)}</p></div><div class="rw rw-after"><div class="rw-tag">After</div>${after ? `<p>${inline(after)}</p>` : ""}${list}</div></div>${extra}`};
}

export function chat(turns) {
  const html = turns.map((turn) => `<div class="turn turn-${turn.who}"><div class="turn-who">${turn.who === "you" ? "You" : "Agent"}</div><div class="turn-body">${turn.html}</div></div>`).join("");
  return {html: `<div class="chat">${html}</div>`};
}

export const raw = (html) => ({html});
