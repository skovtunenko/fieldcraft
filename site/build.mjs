#!/usr/bin/env node
// Builds the Fieldcraft website into one self-contained index.html.
// node build.mjs --out <dir> <skill-dir>...   (Node 22+, no packages, no network)
//
// Each fact has one source. The build reads from the skill folders: the versions, the palette
// (the :root tokens of the interview-helper-builder page template), each quoted rule, and each excerpt.
// A quote or an anchor that the skill no longer contains stops the build.
import assert from "node:assert/strict";
import {existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync} from "node:fs";
import {basename, join, resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {parseArgs} from "node:util";
import {groups, repo, starts} from "./catalog.mjs";
import {esc, icon, inline} from "./exhibits.mjs";

const SITE = import.meta.dirname;
const MAX_WORDS = {does: 60, problem: 30, why: 35};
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

/** One skill folder: its frontmatter facts, and the checked ways for a site module to read it. */
function skillAt(dir) {
  const name = basename(dir), at = (path) => `skills/${name}/${path}`, file = (path) => read(join(dir, path));
  const frontmatter = /^---\n([\s\S]*?)\n---\n/.exec(file("SKILL.md"))?.[1] ?? fail(`${at("SKILL.md")} has no frontmatter`);
  const version = /^metadata:\n(?:[ \t]+.*\n)*?[ \t]+version:\s*"([^"]+)"/m.exec(`${frontmatter}\n`)?.[1] ?? fail(`${at("SKILL.md")} has no metadata.version`);
  const description = /^description:[ \t]*(.*(?:\n[ \t]+.*)*)/m.exec(frontmatter)?.[1] ?? fail(`${at("SKILL.md")} has no description`);
  return {
    name, version, frontmatter, description, read: file,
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

// 1. the catalog, the site modules, and the published skills name the same set
const listed = groups.flatMap((group) => group.skills);
if (new Set(listed).size !== listed.length) fail("catalog.mjs lists a skill twice");
for (const name of skills.keys()) if (!listed.includes(name)) fail(`skill ${name} is in no group of catalog.mjs`);
for (const name of listed) if (!skills.has(name)) fail(`catalog.mjs names ${name}, which is not among the skill folders`);
for (const module of readdirSync(join(SITE, "skills")).filter((file) => file.endsWith(".mjs"))) if (!listed.includes(basename(module, ".mjs"))) fail(`site module skills/${module} has no skill`);

// 2. each module builds its card from the skill; the frontmatter confirms how the skill starts
const cards = new Map();
for (const name of listed) {
  const path = join(SITE, "skills", `${name}.mjs`), skill = skills.get(name);
  if (!existsSync(path)) fail(`no site module for ${name}: add ${path}`);
  const card = (await import(pathToFileURL(path).href)).default(skill);
  if (!starts[card.start]) fail(`${name}: start must be one of ${Object.keys(starts).join(", ")}`);
  if ((card.start === "name") !== /^disable-model-invocation:\s*true\s*$/m.test(skill.frontmatter)) fail(`${name}: start "name" must match disable-model-invocation in the frontmatter`);
  if (card.start !== "name" && !card.say) fail(`${name}: say is missing`);
  if (card.start === "phrase" && !skill.description.includes(`"${card.say}"`)) fail(`${name}: the description no longer names the phrase "${card.say}"`);
  for (const [field, max] of Object.entries(MAX_WORDS)) if (!card[field] || words(card[field]) > max) fail(`${name}: ${field} is missing or has more than ${max} words`);
  if (card.rules.length !== 3 || card.rules.some((rule) => !rule.file)) fail(`${name}: rules must be 3 quotes from skill.quote()`);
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
const links = (name, files) => files.map((path) => `<a href="${blob(name, path)}">${esc(path)}</a>`).join(", ");

function caption(name, {files, partial, note}) {
  const source = !files.length ? "Illustration." : partial ? `${esc(partial)} verbatim from ${links(name, files)}. The rest is an illustration.` : `Verbatim from ${links(name, files)}.`;
  return `${source}${note ? ` ${esc(note)}` : ""}`;
}

function ask(name, card) {
  const text = card.start === "name" ? `<code>/${name}</code><span class="ask-or">in Claude Code</span><code>$${name}</code><span class="ask-or">in Codex</span>`
    : card.start === "phrase" ? `<q>${esc(card.say)}</q>` : esc(card.say);
  return `<div class="ask-box"><div class="ask-label">${starts[card.start].label}</div><div class="ask-text">${text}</div>${card.note ? `<div class="ask-note">${inline(card.note)}</div>` : ""}</div>`;
}

function article(name, index) {
  const card = cards.get(name), skill = skills.get(name);
  const rules = card.rules.map((rule) => `<li><q>${inline(rule)}</q><a class="src" href="${blob(name, rule.file)}">${esc(rule.file)}</a></li>`).join("");
  const facts = (card.facts ?? []).map((fact) => `<span class="pill">${esc(fact)}</span>`).join("");
  return `<article class="question" id="${name}" data-skill="${name}" data-start="${card.start}">
<header class="question-header"><div class="q-index">${index}</div><div><h3 class="q-title">${name}</h3><p class="q-purpose">${inline(card.does)}</p></div>
<div class="q-tools"><span class="pill">v${esc(skill.version)}</span><button type="button" class="btn small kit-btn js-only" data-kit="${name}" aria-pressed="false">${icon("plus")}${icon("check")}Add to kit<span class="sr-only"> ${name}</span></button></div></header>
<div class="question-body"><div class="card-top"><div class="signal-panel negative"><div class="signal-panel-title">${icon("alert")}Problem</div><p>${inline(card.problem)}</p></div><div class="signal-panel positive"><div class="signal-panel-title">${icon("star")}Why use it</div><p>${inline(card.why)}</p></div></div>
${ask(name, card)}
<div class="signal-panel positive"><div class="signal-panel-title">${icon("check")}Three of its rules, quoted</div><ol class="rule-list">${rules}</ol></div>
<figure class="exhibit">${card.exhibit.html}<figcaption>${caption(name, card.exhibit)}</figcaption></figure>
<div class="rating-row"><span class="rating-caption">Read</span><a class="btn small" href="${blob(name, "SKILL.md")}">${icon("file")}SKILL.md</a><a class="btn small" href="https://github.com/${repo}/tree/main/build/${name}/evals">${icon("target")}Evals</a>${facts}</div>
</div></article>`;
}

const sections = groups.map((group, g) => `<section class="section" data-section>
<div class="section-header"><div class="section-number">${g + 1}</div><div class="section-title"><h2>${esc(group.title)}</h2></div></div>
<div class="section-body">${group.skills.map((name, i) => article(name, `${g + 1}.${i + 1}`)).join("\n")}</div></section>`).join("\n");

const nav = groups.map((group, g) => `<div class="nav-set" data-nav-set><div class="nav-group">${esc(group.title)}</div>${group.skills.map((name, i) =>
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
console.log(`built ${join(args.out, "index.html")}: ${listed.length} skills, ${[...cards.values()].reduce((sum, card) => sum + card.rules.length, 0)} quoted rules checked`);
