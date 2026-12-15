#!/usr/bin/env node
// Builds the Fieldcraft website into one self-contained index.html.
// node build.mjs --out <dir> <skill-dir>...   (Node 22+, no packages, no network)
//
// Each fact has one source. The build reads from the skill folders: the versions, the palette
// (the :root tokens of the interview-helper-builder page template), each quote, and each excerpt.
// A quote or an anchor that the skill no longer contains stops the build.
import assert from "node:assert/strict";
import {existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync} from "node:fs";
import {basename, join, resolve, sep} from "node:path";
import {pathToFileURL} from "node:url";
import {parseArgs} from "node:util";
import {deflateRawSync} from "node:zlib";
import {kinds, playground, repo, starts} from "./catalog.mjs";
import {esc, icon, inline} from "./exhibits.mjs";

const SITE = import.meta.dirname;
const MAX_WORDS = {does: 60, problem: 30, why: 35};
// characters: SkillFlow's Copy link refuses a longer link, as some browsers and chats cut it
const LINK_LIMIT = 32_000;
const COUNT_WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];

const fail = (message) => { console.error(`build: ${message}`); process.exit(1); };
const read = (path) => { try { return readFileSync(path, "utf8"); } catch (error) { fail(`cannot read ${path}: ${error.message}`); } };
const words = (text) => text.trim().split(/\s+/).length;

/** The lines from the first line that starts with `from` through the next line that starts with `to`, without their common indent; null when an anchor is missing. */
function slice(text, from, to) {
  const lines = text.split("\n"), starts = (line, anchor) => line.trimStart().startsWith(anchor);
  const first = lines.findIndex((line) => starts(line, from));
  const last = first < 0 ? -1 : lines.findIndex((line, index) => index > first && starts(line, to));
  if (last < 0) return null;
  const picked = lines.slice(first, last + 1);
  const indent = Math.min(...picked.filter((line) => line.trim()).map((line) => line.length - line.trimStart().length));
  return picked.map((line) => line.slice(indent)).join("\n");
}
assert.equal(slice("a\n  b1\n   c\n  d\ne", "b", "d"), "b1\n c\nd");
assert.equal(slice("a\nb", "b", "missing"), null);

function skillKind(frontmatter) {
  const blocks = [...frontmatter.matchAll(/^metadata:[ \t]*\n((?:[ \t]+.*(?:\n|$))*)/gm)];
  if (blocks.length !== 1) return null;
  const lines = blocks[0][1].split("\n").filter((line) => /^  kind:/.test(line));
  const kind = lines.length === 1 && /^  kind:[ \t]+([a-z]+)[ \t]*$/.exec(lines[0])?.[1];
  return Object.hasOwn(kinds, kind) ? kind : null;
}
assert.equal(skillKind("metadata:\n  version: \"1\"\n  kind: mode"), "mode");
for (const invalid of ["", "  kind: action", "  kind: tool\n  kind: rule", "  notes: |\n    kind: rule"]) {
  assert.equal(skillKind("metadata:\n" + invalid), null);
}

/** One skill folder: its frontmatter facts, and the checked ways for a site module to read it. */
function skillAt(dir) {
  const name = basename(dir), at = (path) => `skills/${name}/${path}`, file = (path) => read(join(dir, path));
  const frontmatter = /^---\n([\s\S]*?)\n---\n/.exec(file("SKILL.md"))?.[1] ?? fail(`${at("SKILL.md")} has no frontmatter`);
  const version = /^metadata:\n(?:[ \t]+.*\n)*?[ \t]+version:\s*"([^"]+)"/m.exec(`${frontmatter}\n`)?.[1] ?? fail(`${at("SKILL.md")} has no metadata.version`);
  const kind = skillKind(frontmatter) ?? fail(`${at("SKILL.md")} needs exactly one metadata.kind: ${Object.keys(kinds).join(", ")}`);
  const description = /^description:[ \t]*(.*(?:\n[ \t]+.*)*)/m.exec(frontmatter)?.[1] ?? fail(`${at("SKILL.md")} has no description`);
  // the flow of a skill sits in the build folder that mirrors its skill folder: skills/<path>/ → build/<path>/flow.kdl
  const cut = dir.lastIndexOf(`${sep}skills${sep}`), flowPath = cut < 0 ? null : join(dir.slice(0, cut), "build", dir.slice(cut + 8), "flow.kdl");
  return {
    name, version, kind, frontmatter, description, read: file,
    flow: flowPath && existsSync(flowPath) ? read(flowPath) : null,
    fail: (message) => fail(`${name}: ${message}`),
    /** `text`, after a check that `path` contains it character for character. The result is a string that also names its file. */
    quote(path, text) {
      if (!file(path).includes(text)) fail(`${at(path)} no longer contains the quote: ${text}`);
      return Object.assign(new String(text), {file: path});
    },
    excerpt(path, from, to) {
      const text = slice(file(path), from, to);
      return text === null ? fail(`${at(path)} has no excerpt from "${from}" to "${to}"`) : {file: path, text};
    },
    count(path, pattern) { return (file(path).match(pattern) ?? []).length || fail(`${at(path)} has no match for ${pattern}`); },
    files(folder) { return readdirSync(join(dir, folder)).filter((entry) => !entry.startsWith(".")).sort(); },
  };
}

let args, dirs;
try {
  ({values: args, positionals: dirs} = parseArgs({options: {out: {type: "string"}}, allowPositionals: true}));
} catch (error) { fail(error.message); }
if (!args.out || !dirs.length) fail("usage: node build.mjs --out <dir> <skill-dir>...");
const skills = new Map(dirs.map((dir) => [basename(resolve(dir)), skillAt(resolve(dir))]));
if (skills.size !== dirs.length) fail("two skill folders have the same name");
// a name goes into ids, links, and commands as it is
for (const name of skills.keys()) if (!/^[a-z0-9-]+$/.test(name)) fail(`skill folder "${name}": a name has only lower-case letters, digits, and hyphens`);

// 1. Derive sections from the published folders, independent of input order.
const groups = Object.entries(kinds).map(([kind, {title}]) => ({
  kind, title,
  skills: [...skills.values()].filter((skill) => skill.kind === kind).map((skill) => skill.name).sort(),
})).filter((group) => group.skills.length);
const listed = groups.flatMap((group) => group.skills);
for (const module of readdirSync(join(SITE, "skills")).filter((file) => file.endsWith(".mjs"))) if (!listed.includes(basename(module, ".mjs"))) fail(`site module skills/${module} has no skill`);

// 2. each module builds its card from the skill; the description confirms the phrase that starts it
const cards = new Map();
for (const name of listed) {
  const path = join(SITE, "skills", `${name}.mjs`), skill = skills.get(name);
  if (!existsSync(path)) fail(`no site module for ${name}: add ${path}`);
  const card = (await import(pathToFileURL(path).href)).default(skill);
  if (!starts[card.start]) fail(`${name}: start must be one of ${Object.keys(starts).join(", ")}`);
  if (/^disable-model-invocation:\s*true\s*$/m.test(skill.frontmatter)) fail(`${name}: the frontmatter has disable-model-invocation; a published skill starts on a phrase or automatically`);
  if (!card.say) fail(`${name}: say is missing`);
  if (card.start === "phrase" && !skill.description.includes(`"${card.say}"`)) fail(`${name}: the description no longer names the phrase "${card.say}"`);
  for (const [field, max] of Object.entries(MAX_WORDS)) if (!card[field] || words(card[field]) > max) fail(`${name}: ${field} is missing or has more than ${max} words`);
  cards.set(name, card);
}

// 3. the palette comes from the page template of interview-helper-builder; site.css adds its own tokens and the dark values
const tokens = /:root\{([^}]*)\}/.exec(skills.get("interview-helper-builder")?.read("assets/interview-helper-template.html") ?? fail("interview-helper-builder is not among the skill folders; the site takes its palette from that skill"))?.[1]
  ?? fail("the page template of interview-helper-builder has no :root block of tokens");
const css = read(join(SITE, "site.css"));
const dark = /:root\[data-theme=dark\]\{([^}]*)\}/.exec(css)?.[1] ?? fail("site.css has no :root[data-theme=dark] block");
const names = (text) => new Set([...text.matchAll(/(--[\w-]+)\s*:/g)].map((match) => match[1]));
// a token that only the dark block sets has no value in the light theme
const defined = names(`${tokens};${css.replace(dark, "")}`);
for (const [, name] of css.matchAll(/var\((--[\w-]+)/g)) if (!defined.has(name)) fail(`site.css uses ${name}, which site.css and the template do not define`);
for (const name of names(dark)) if (!defined.has(name)) fail(`site.css sets ${name} for the dark theme only`);
// the dark values apply twice: on a chosen dark theme, and on a dark system when the reader chose no theme; paper stays light
const style = `:root{${tokens}}\n${css}\n@media screen and (prefers-color-scheme:dark){:root:not([data-theme=light]){${dark}}}`;

// 4. the page
const blob = (name, path) => `https://github.com/${repo}/blob/main/skills/${name}/${path.split("/").map(encodeURIComponent).join("/")}`;

function ask(name, card) {
  const text = card.start === "phrase" ? `<q>${esc(card.say)}</q>` : esc(card.say);
  return `<div class="ask-box"><div class="ask-label">${starts[card.start].label}</div><div class="ask-text">${text}</div>${card.note ? `<div class="ask-note">${inline(card.note)}</div>` : ""}</div>`;
}

/** The nodes of a flow in file order: kind, executor, and the number of the phase that holds it. A gate is human; a step and a decide name their executor. */
function flowNodes(text, fail) {
  const nodes = [];
  let phase = 0, prose = false;
  for (const line of text.split("\n")) {
    // a """ string can hold a line that starts with a node name
    const toggles = line.split('"""').length - 1, kind = prose ? null : /^\s*(phase|step|decide|gate)\s/.exec(line)?.[1];
    if (toggles % 2) prose = !prose;
    if (kind === "phase") phase += 1;
    else if (kind) nodes.push({kind, phase, by: kind === "gate" ? "human" : /\bby=(llm|code|human)\b/.exec(line)?.[1] ?? fail(`flow.kdl: a ${kind} names no executor: ${line.trim()}`)});
  }
  return nodes.length ? nodes : fail("flow.kdl has no step, decide, or gate");
}
assert.deepEqual(flowNodes('step a by=llm """\n\tstep b by=code\n\t"""\nphase p {\n\tgate g "q?"\n\tdecide d "q?" by=code\n}', assert.fail).map((n) => `${n.kind}:${n.by}:${n.phase}`), ["step:llm:0", "gate:human:1", "decide:code:1"]);

/** A sketch of the flow on its link, drawn in SkillFlow's notation: one mark for each node in file order, coloured by executor; a tick between phases. */
function ribbon(nodes) {
  const STEP = 11, GAP = 10, Y = 9, marks = [], ticks = [];
  let x = 6, phase = nodes[0].phase;
  for (const {kind, by, phase: at} of nodes) {
    if (at !== phase) { x += GAP; ticks.push(`M${x - (STEP + GAP) / 2} 2V16`); phase = at; }
    marks.push(kind === "step" ? `<circle class="by-${by}" cx="${x}" cy="${Y}" r="3.8"/>`
      : kind === "decide" ? `<path class="by-${by}" d="M${x - 5} ${Y}L${x} ${Y - 5}L${x + 5} ${Y}L${x} ${Y + 5}z"/>`
      : `<rect class="by-${by}" x="${x - 4.3}" y="${Y - 4.3}" width="8.6" height="8.6" rx="1.6"/>`);
    x += STEP;
  }
  const width = x - STEP + 6;
  return `<svg class="sf-ribbon" viewBox="0 0 ${width} 18" width="${width}" height="18" aria-hidden="true" focusable="false"><path class="sf-edge" d="M6 ${Y}H${width - 6}${ticks.join("")}"/>${marks.join("")}</svg>`;
}

/** A link that leaves the site, as a tile that names where it goes. `label` is the full accessible name; it contains the visible text. */
const dest = ({href, cls = "", mark, name, where, label, extra = ""}) => `<a class="dest${cls}" href="${href}" target="_blank" rel="noopener" aria-label="${esc(label)}">${mark}<span class="dest-body"><span class="dest-name">${name}</span><span class="dest-where">${where}</span></span>${icon("external")}${extra}</a>`;

/** The tile that opens the skill's flow in the SkillFlow playground (SkillFlow's #kdl= address: deflate-raw, base64url); "" for a skill with no flow. */
function flowLink(skill) {
  if (skill.flow === null) return "";
  const link = `${playground}#kdl=${deflateRawSync(skill.flow).toString("base64url")}`;
  if (link.length > LINK_LIMIT) skill.fail(`the link to its flow has ${link.length} characters, more than ${LINK_LIMIT}`);
  const nodes = flowNodes(skill.flow, skill.fail);
  const mix = ["llm", "code", "human"].map((by) => [by, nodes.filter((node) => node.by === by).length]).filter(([, n]) => n);
  const host = new URL(playground);
  return dest({
    href: link, cls: " dest-flow", name: "Flow graph", where: esc(`${host.host}${host.pathname.replace(/\/play\/$/, "")}`),
    mark: `<span class="sf-mark">${icon("skillflow")}</span>`,
    label: `Flow graph of ${skill.name} in SkillFlow, ${nodes.length} nodes: ${mix.map(([by, n]) => `${n} ${by}`).join(", ")}. Opens ${host.host} in a new tab`,
    extra: `<span class="sf-strip">${ribbon(nodes)}<span class="sf-legend" title="Counted from flow.kdl when the site is built: each step, decide, and gate, by the executor that the flow names">${`<span class="sf-total">${nodes.length} nodes · who acts:</span>`}${mix.map(([by, n]) => `<span class="sf-key by-${by}"><i></i>${n} ${by}</span>`).join("")}</span></span>`,
  });
}

function article(name, index) {
  const card = cards.get(name), skill = skills.get(name);
  const facts = (card.facts ?? []).map((fact) => `<span class="pill">${esc(fact)}</span>`).join("");
  const github = (file, path, href) => dest({href, mark: `<span class="dest-mark">${icon(file)}</span>`, name: path, where: "github.com", label: `${path} of ${name} on github.com, opens in a new tab`});
  return `<article class="question" id="${name}" data-skill="${name}" data-kind="${skill.kind}" data-start="${card.start}">
<header class="question-header"><div class="q-index">${index}</div><div><h3 class="q-title">${name}</h3><p class="q-purpose">${inline(card.does)}</p></div>
<div class="q-tools"><span class="pill">${esc(kinds[skill.kind].label)} · v${esc(skill.version)}</span><button type="button" class="btn small kit-btn js-only" data-kit="${name}" aria-pressed="false">${icon("plus")}${icon("check")}Add to kit<span class="sr-only"> ${name}</span></button></div>
<div class="dock">${github("file", "SKILL.md", blob(name, "SKILL.md"))}${github("target", "Evals", `https://github.com/${repo}/tree/main/build/${name}/evals`)}${flowLink(skill)}</div></header>
<div class="question-body"><div class="card-top"><div class="signal-panel negative"><div class="signal-panel-title">${icon("alert")}Problem</div><p>${inline(card.problem)}</p></div><div class="signal-panel positive"><div class="signal-panel-title">${icon("star")}Why use it</div><p>${inline(card.why)}</p></div></div>
${ask(name, card)}
<div class="exhibit">${card.exhibit.html}</div>
${facts ? `<div class="rating-row">${facts}</div>` : ""}
</div></article>`;
}

const sections = groups.map((group, g) => `<section class="section" id="kind-${group.kind}" data-section>
<div class="section-header"><div class="section-number">${g + 1}</div><div class="section-title"><h2>${esc(group.title)}</h2></div></div>
<div class="section-body">${group.skills.map((name, i) => article(name, `${g + 1}.${i + 1}`)).join("\n")}</div></section>`).join("\n");

const nav = groups.map((group, g) => `<div class="nav-set" data-nav-set><a class="nav-group" href="#kind-${group.kind}">${esc(group.title)}</a>${group.skills.map((name, i) =>
  `<a class="nav-link" href="#${name}" data-nav="${name}"><span class="nav-title">${icon("check")}<span class="nav-text">${name}</span></span><span class="mins">${g + 1}.${i + 1}</span></a>`).join("")}</div>`).join("");

const chips = listed.map((name) => `<button type="button" class="chip" data-kit="${name}" aria-pressed="false">${name}</button>`).join("");
const tally = (start) => listed.filter((name) => cards.get(name).start === start).length;
const filter = (view, label, count, pressed = false) => `<button type="button" class="btn small" data-view="${view}" aria-pressed="${pressed}">${label}<span class="view-count"${view === "kit" ? " data-kit-count" : ""}>${count}</span></button>`;
const filters = filter("all", "All", listed.length, true) + Object.entries(starts).map(([start, {pill}]) => filter(start, pill[0].toUpperCase() + pill.slice(1), tally(start))).join("") + filter("kit", "In kit", 0);

const count = COUNT_WORDS[listed.length] ?? String(listed.length);
const slots = {
  style, sections, nav, chips, filters, repo,
  script: read(join(SITE, "site.js")),
  count: String(listed.length),
  last: String(groups.length + 1),
  Count: count[0].toUpperCase() + count.slice(1),
};
const page = read(join(SITE, "page.html")).replace(/\{\{(\w+)\}\}/g, (_, slot) => slots[slot] ?? fail(`page.html has an unknown slot {{${slot}}}`));

mkdirSync(resolve(args.out), {recursive: true});
writeFileSync(join(resolve(args.out), "index.html"), page);
console.log(`built ${join(args.out, "index.html")}: ${listed.length} skills`);
