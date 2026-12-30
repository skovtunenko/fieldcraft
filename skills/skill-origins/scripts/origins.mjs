#!/usr/bin/env node
// origins.mjs: keeps the record of where each part of a skill comes from, and writes the page that shows it. Node.js and Git only: no network, no package.
// The commands are in USAGE below: node origins.mjs --help. skill-origins.json at the root of a repository holds its settings.
// The records of one skill are in <records>/<skill>/: intent/VOICE.md, intent/INTENT.md, provenance/provenance.json and provenance/UPSTREAM.md.
// Their forms are in references/voice.md, intent.md, map.md and upstream.md of the skill.
//
// setup writes the settings, the rule for the agents and the line of .gitignore, all or nothing. It keeps what is there, so a second run changes nothing.
// check holds the map against the files of the skill, UPSTREAM.md and VOICE.md. A statement of VOICE.md that no part names is a warning and no error:
// it can be about something else, or about how the skill is made. Empty quotes and owner credits without evidence are errors.
// "compared" of a part is the fingerprint of the text that its record was last compared with; another text is an error. Spaces and the version in the head of SKILL.md do not count.
// page measures each file against its recorded base with a word diff of git, splits the text into blocks by their parts, and writes one HTML file
// from assets/page.html and assets/strings.json: the skill, the intent and the words. A skill without a map gets the intent, the words and UPSTREAM.md.
// The same files and Git history give the same page. Comments live in the browser of the reader, never in the file.
// measure counts the words of our file that the word diff does not mark as added; a word is a run of characters with no ASCII white space, in git and here.
// Its marks hold one flag for each character of our file that is not white space, 1 when git marks its word as added, and null when the file has no base.
// The flags of git diff keep the settings of the user out: a colour, an external diff or another word rule changes the output.
import { readFileSync, writeFileSync, appendFileSync, truncateSync, readdirSync, existsSync, mkdirSync, statSync, lstatSync, realpathSync, rmSync } from 'node:fs';
import { spawnSync, execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { basename, dirname, join, resolve, relative, isAbsolute, normalize, sep } from 'node:path';
import { homedir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { plain, readRecord } from './record.mjs';
import { inline, markdown } from './markdown.mjs';

const script = fileURLToPath(import.meta.url);
const assets = join(dirname(script), '../assets');
const SETTINGS = 'skill-origins.json';
const VOICE = 'intent/VOICE.md', INTENT = 'intent/INTENT.md', MAP = 'provenance/provenance.json', UPSTREAM = 'provenance/UPSTREAM.md';
const RULES_HEADINGS = ['Принципы', 'Принципи', 'Principles'], OPEN_HEADINGS = ['Не решено', 'Відкриті питання', 'Open questions'];
const UNKNOWN = 'unknown', OF_THE_SKILL = ['owner', 'own', UNKNOWN];
const INSTRUCTION_FILES = ['AGENTS.md', 'CLAUDE.md', '.claude/CLAUDE.md'];
const INSTRUCTION_LINE = 'Use `skill-origins` before creating a skill, changing its behavior or sources, or editing a mapped skill. Use it for origin and intent questions and "# skill-origins feedback".';
const prose = (markdown) => markdown.replace(/<!--[\s\S]*?-->|^ *(```|~~~)[^]*?^ *\1.*$/gm, '');
const ruleLines = (instructions) => prose(instructions).replaceAll('`', '').split(/\r?\n/);
const forbidden = (line) => /\b(?:never|do not|don't)\s+(?:use|run|call|invoke)\s+(?:the )?\$?skill-origins\b/i.test(line);
const namesTheSkill = (instructions) => {
  const lines = ruleLines(instructions);
  return !lines.some(forbidden) && lines.some((line) => /(?:^\s*|\b(?:use|follow|invoke|run|read|call|load)\s+(?:the )?(?:[\w./-]+\/)?)\$?skill-origins(?:\/SKILL\.md)?(?=\s|$|[.,:;](?:\s|$))/i.test(line));
};
const USAGE = `usage: node origins.mjs setup [--owner NAME] [--skills DIR] [--records DIR] [--pages DIR] [--language TAG]
       node origins.mjs init [the same options]
       node origins.mjs check [<skill>…]
       node origins.mjs page <skill> [-o FILE]
       node origins.mjs measure <base-file> <our-file>
  <skill>         the path of its folder below the skills folder
  setup           connect AGENTS.md, CLAUDE.md and .claude/CLAUDE.md; keep existing settings
  init            write ${SETTINGS} into the repository and keep the folder of the pages out of Git
  check           check the records of the named skills, or of every skill
  page            check one skill, then write its page
  measure         print the measure of one pair of files as JSON
  -o, --out FILE  the page to write; default: <pages>/<last segment of the skill>/<date>-provenance.html, with the whole path when two skills share that segment
  --language TAG  the language of the records, such as en, uk or pt-BR; default: en
  --root DIR      the repository; default: the nearest folder above that holds ${SETTINGS}
  -h, --help      this text
exit: 0 done · 1 the records have errors, or the work cannot be done · 2 the command line is wrong, or there is no such skill, file or settings`;
const SETTING_FLAGS = ['owner', 'skills', 'records', 'pages', 'language'];
const FLAGS_OF = { setup: SETTING_FLAGS, init: SETTING_FLAGS, check: [], page: ['out'], measure: [] };
const OPTIONS = { ...Object.fromEntries(SETTING_FLAGS.map((k) => [k, { type: 'string' }])), out: { type: 'string', short: 'o' }, root: { type: 'string' }, help: { type: 'boolean', short: 'h' } };
const die = (msg, code = 1) => { console.error('✗ ' + msg); process.exit(code); };
const misused = (msg) => die(msg, 2);
const parse = () => { try { return parseArgs({ allowPositionals: true, options: OPTIONS }); } catch (e) {
  const flag = e.code === 'ERR_PARSE_ARGS_UNKNOWN_OPTION' && /'([^']+)'/.exec(e.message)[1];
  return misused(`${flag ? `unknown flag ${flag}; valid flags: -o, ${Object.keys(OPTIONS).map((k) => `--${k}`).join(', ')}` : e.message.split('\n')[0]}\n${USAGE}`); } };
const { values: flags, positionals } = parse();
if (flags.help) { console.log(USAGE); process.exit(0); }
const read = (path) => { try { return readFileSync(path, 'utf8'); } catch (e) { return misused(`cannot read ${path}: ${e.message}`); } };
const readIfThere = (path) => (existsSync(path) ? readFileSync(path, 'utf8') : '');
const git = (cwd, ...args) => spawnSync('git', ['-C', cwd, ...args], { encoding: 'utf8' });
const how = (reference) => `How: references/${reference}.md of the skill-origins skill.`;
const text = (v) => typeof v === 'string' && v.trim().length > 0;

const folderOf = (v) => normalize(v).split(sep).join('/').replace(/\/+$/, '');
const isFolderInside = (v) => text(v) && !isAbsolute(v) && !['.', '..'].includes(folderOf(v).split('/')[0]);
const FOLDER = [isFolderInside, 'a folder inside the repository'];
const languageTag = (v) => { try { return text(v) && /^[a-z]{2,3}(-|$)/i.test(v) ? Intl.getCanonicalLocales(v)[0] : undefined; } catch { return undefined; } };
const SETTING_RULES = { owner: [text, 'a name'], skills: FOLDER, records: FOLDER, pages: FOLDER, language: [languageTag, 'a BCP 47 language tag, such as "en", "uk" or "pt-BR"'] };
function checkedSettings(given, where) {
  if (!given || typeof given !== 'object' || Array.isArray(given)) misused(`${where}: the settings must be an object`);
  const unknown = Object.keys(given).find((k) => !Object.hasOwn(SETTING_RULES, k));
  if (unknown) misused(`${where}: unknown key "${unknown}"; the keys are ${SETTING_FLAGS.join(', ')}`);
  for (const [key, [fits, what]] of Object.entries(SETTING_RULES)) if (!fits(given[key])) misused(`${where}: "${key}" must be ${what}`);
  const settings = { ...given, ...Object.fromEntries(['skills', 'records', 'pages'].map((k) => [k, folderOf(given[k])])), language: languageTag(given.language) };
  for (const key of ['records', 'pages']) if (`${settings[key]}/`.toLowerCase().startsWith(`${settings.skills}/`.toLowerCase())) misused(`${where}: "${key}" must not be "skills" or a folder inside it: it holds private words, which must not ship with a skill`);
  return settings;
}
function rootAbove(from) {
  for (let at = from; ; at = dirname(at)) {
    if (existsSync(join(at, SETTINGS))) return at;
    if (dirname(at) === at) return misused(`no ${SETTINGS} in ${from} or above it: run "node ${script} setup" first`);
  }
}
function settingsIn(path) {
  let given; try { given = JSON.parse(read(path)); } catch (e) { misused(`${path}: ${e.message}`); }
  return checkedSettings(given, path);
}
function openRepo() {
  const root = flags.root ? resolve(flags.root) : rootAbove(process.cwd()), path = join(root, SETTINGS);
  if (!existsSync(path)) misused(`there is no ${path}: run "node ${script} setup --root ${root}" first`);
  return { root, settings: settingsIn(path) };
}

const isInside = (folder, path) => { const way = relative(folder, path); return way !== '..' && !way.startsWith(`..${sep}`) && !isAbsolute(way); };
function rootToConnect(command, extra) {
  if (extra.length) misused(`${command} takes no name: ${extra.join(' ')}`);
  if (flags.root) return resolve(flags.root);
  const top = git(process.cwd(), 'rev-parse', '--show-toplevel');
  if (top.status !== 0) die('this folder is not in a Git repository: name the folder with --root');
  return resolve(top.stdout.trim());
}
function newSettings(root, command) {
  const owner = flags.owner ?? (git(root, 'config', 'user.name').stdout?.trim() || misused('git has no user.name: name the owner with --owner'));
  return checkedSettings({ owner, skills: flags.skills ?? 'skills', records: flags.records ?? 'skill-records', pages: flags.pages ?? '.skill-origins', language: flags.language ?? 'en' }, command);
}
function rootFile(root, name) {
  const path = join(root, name);
  if (!lstatSync(path, { throwIfNoEntry: false })) return { name, path, size: null, was: '' };
  let real; try { real = realpathSync(path); } catch (e) { return die(`${path} is a broken link: correct it, then run again. Nothing is changed. (${e.code})`); }
  if (!statSync(real).isFile()) die(`${path} is not a file. Nothing is changed.`);
  return { name, path: real, size: statSync(real).size, was: read(real), isOutside: !isInside(realpathSync(root), real) };
}
function added({ name, path, size, was, isOutside }, line, says) {
  if (isOutside) die(`${name} is a link to ${path}, outside the repository. Nothing is changed. Add this line there yourself, then run again:\n  ${line}`);
  const eol = was.includes('\r\n') ? '\r\n' : '\n', isParagraph = name !== '.gitignore';
  return { path, size, says, text: `${was && !was.endsWith('\n') ? eol : ''}${was.trim() && isParagraph ? eol : ''}${line}${eol}` };
}
function writeAll(changes) {
  const undo = [];
  for (const { path, size, text } of changes.filter((c) => c.path)) {
    try {
      if (size !== null) { undo.push(() => { if (statSync(path).size !== size) truncateSync(path, size); }); appendFileSync(path, text); }
      else { writeFileSync(path, '', { flag: 'wx' }); undo.push(() => rmSync(path)); writeFileSync(path, text); }
    } catch (e) {
      const stuck = undo.reverse().flatMap((step) => { try { step(); return []; } catch (failed) { return [failed.message]; } });
      die(`cannot write ${path}: ${e.message}. ${stuck.length ? `Some files could not be put back: ${stuck.join('; ')}` : 'Nothing is changed.'}`);
    }
  }
  for (const { says } of changes) console.log(says);
}
const settingsFile = (root, settings) => { const path = join(root, SETTINGS); return { path, size: null, text: JSON.stringify(settings, null, 2) + '\n', says: `✓ wrote ${path}: ${JSON.stringify(settings)}` }; };
function ignoredPages(root, { pages, ...folders }) {
  if (/[\r\n]/.test(pages)) misused('a pages path cannot contain a line break');
  const pattern = pages.replace(/[\\*?\[\]]/g, '\\$&');
  const { status } = git(root, 'check-ignore', '-q', '--', `${pages}/page.html`);
  if (status === 0) return [];
  if (status !== 1) return [{ says: `! Git does not answer for ${root}: keep ${pages}/ out of it, the pages hold the words of the owner` }];
  for (const key of ['skills', 'records']) if (`${folders[key]}/`.toLowerCase().startsWith(`${pages}/`.toLowerCase())) misused(`"pages" must not be or hold the folder of "${key}": the pages go into .gitignore, and "${key}" would go with them. Nothing is changed.`);
  return [added(rootFile(root, '.gitignore'), `/${pattern}/`, `✓ added /${pattern}/ to .gitignore: the pages hold the words of the owner`)];
}
const withoutCode = (markdown) => prose(markdown).replace(/`[^`\n]*`/g, '');
const importsAgents = (instructions) => /(^|\s)@(\.\/)?AGENTS\.md(?![\w/-])/m.test(withoutCode(instructions));
function rulesOfTheRoot(root) {
  const files = INSTRUCTION_FILES.map((name) => rootFile(root, name));
  const [agents, claude] = files;
  if (files.every((file) => file.size === null)) return [added(agents, INSTRUCTION_LINE, `✓ wrote ${agents.name} with the rule`)];
  const there = files.filter((file, i) => file.size !== null && files.findIndex((other) => other.path === file.path) === i);
  return there.map((file) => {
    if (ruleLines(file.was).some(forbidden)) die(file.name + ' forbids skill-origins. Resolve the conflict first. Nothing is changed.');
    if (namesTheSkill(file.was)) return { says: `✓ ${file.name} names the skill already` };
    if (file === claude && agents.size !== null && importsAgents(claude.was)) return { says: `✓ ${claude.name} takes the rule from ${agents.name}` };
    return added(file, INSTRUCTION_LINE, `✓ added the rule to ${file.name}`);
  });
}

function init(extra) {
  const root = rootToConnect('init', extra), path = join(root, SETTINGS);
  if (existsSync(path)) die(`${path} is there already; nothing is changed`);
  const settings = newSettings(root, 'init');
  writeAll([settingsFile(root, settings), ...ignoredPages(root, settings)]);
  console.log(`Next: add this line to AGENTS.md, then run "check" before each commit or in CI:\n  ${INSTRUCTION_LINE}`);
}
function setup(extra) {
  const root = rootToConnect('setup', extra), path = join(root, SETTINGS), isThere = rootFile(root, SETTINGS).size !== null;
  const settings = isThere ? settingsIn(path) : newSettings(root, 'setup');
  if (isThere) {
    const given = Object.fromEntries(SETTING_FLAGS.filter((k) => flags[k] !== undefined).map((k) => [k, flags[k]]));
    const asked = checkedSettings({ ...settings, ...given }, 'setup'), other = SETTING_FLAGS.filter((k) => asked[k] !== settings[k]);
    if (other.length) die(`${path} has other settings: ${other.map((k) => `"${k}" is "${settings[k]}", not "${asked[k]}"`).join('; ')}. Nothing is changed. Leave out the flag, or edit the file and move the records.`);
  }
  writeAll([...ignoredPages(root, settings), ...rulesOfTheRoot(root), isThere ? { says: `✓ kept ${path}: ${JSON.stringify(settings)}` } : settingsFile(root, settings)]);
  console.log('Next: run "check" before each commit or in CI.');
}

const SPACE = /[ \t\n\v\f\r]+/g;
const words = (t) => t.split(SPACE).filter(Boolean).length;
const bare = (t) => t.replace(SPACE, '');
const fingerprint = (lines) => createHash('sha256').update(lines.join('\n').replace(SPACE, ' ').trim()).digest('hex').slice(0, 12);
function measure(baseText, oursPath) {
  const ours = readFileSync(oursPath, 'utf8'); const total = words(ours); if (!total) throw new Error(`${oursPath} has no words`);
  if (baseText == null) return { total, same: 0, own: total, marks: null };
  const r = spawnSync('git', ['diff', '--no-index', '--no-color', '--no-ext-diff', '--no-textconv', '--word-diff=porcelain', '--word-diff-regex=[^[:space:]]+', '-U1000000', '--', '-', oursPath], { input: baseText, encoding: 'utf8', maxBuffer: 256e6 });
  if (r.error || r.signal || ![0, 1].includes(r.status)) throw new Error(`git diff failed for ${oursPath}: ${r.error?.message || r.stderr.trim() || 'status ' + r.status}`);
  if (r.status === 0) return { total, same: total, own: 0, marks: new Array(bare(ours).length).fill(0) };
  let own = 0, hunks = 0, got = ''; const marks = [];
  for (const l of r.stdout.split('\n')) { if (l.startsWith('@@')) { hunks++; continue; } if (!hunks || (l[0] !== ' ' && l[0] !== '+')) continue;
    const t = bare(l.slice(1)); got += t; if (l[0] === '+') own += words(l.slice(1)); for (let i = 0; i < t.length; i++) marks.push(l[0] === '+' ? 1 : 0); }
  if (!hunks) throw new Error(`git diff gave no hunk for ${oursPath}: is it a binary file?`);
  if (got !== bare(ours)) throw new Error(`the word diff of ${oursPath} does not give the file back: the marks of its words are not known`);
  return { total, same: total - own, own, marks };
}

function skillIds(folder, prefix = '') {
  return readdirSync(join(folder, prefix), { withFileTypes: true }).filter((d) => d.isDirectory() && !d.name.startsWith('.') && d.name !== 'node_modules')
    .flatMap((d) => (existsSync(join(folder, prefix, d.name, 'SKILL.md')) ? [prefix + d.name] : skillIds(folder, `${prefix}${d.name}/`))).sort();
}
function skillsOf({ root, settings }, named) {
  const folder = join(root, settings.skills);
  if (!existsSync(folder) || !statSync(folder).isDirectory()) misused(`there is no folder ${folder}: correct "skills" in ${SETTINGS}`);
  const all = skillIds(folder);
  const unknown = named.find((id) => !all.includes(id));
  if (unknown) misused(`there is no skill ${settings.skills}/${unknown}`);
  return named.length ? named : all;
}
function stringsOf({ language, owner }) {
  const table = readFileSync(join(assets, 'strings.json'), 'utf8');
  const strings = JSON.parse(table, (key, v) => (typeof v === 'string' ? v.replaceAll('{owner}', () => owner) : v));
  return strings[[language, language.split('-')[0]].find((tag) => Object.hasOwn(strings, tag)) ?? 'en'];
}
const recordsOf = ({ root, settings }, id) => [VOICE, INTENT, MAP, UPSTREAM].filter((f) => existsSync(join(root, settings.records, id, f)));
function intentErrors(records) {
  const has = [VOICE, INTENT].filter((f) => records.includes(f));
  if (has.length === 1) return [`there is ${has[0]}, but no ${has[0] === VOICE ? INTENT : VOICE}: a skill has both. ${how(has[0] === VOICE ? 'intent' : 'voice')}`];
  return !has.length && records.includes(MAP) ? [`the map needs ${VOICE} and ${INTENT}. ${how('voice')} ${how('intent')}`] : [];
}

const headingsOutsideFences = (ls) => { const out = []; let fence = false; ls.forEach((l, i) => { if (/^\s*(```|~~~)/.test(l)) fence = !fence; else if (!fence && /^#{1,6} /.test(l)) out.push({ i, level: l.match(/^#+/)[0].length }); }); return out; };
const openFence = (path) => (readIfThere(path).split('\n').filter((l) => /^\s*(```|~~~)/.test(l)).length % 2 ? [`${VOICE} has a fenced block that is not closed: the statements after it would be lost`] : []);
function named(blocks) {
  let section = '', ordinal = 0;
  const seen = new Map();
  const unique = (name) => { seen.set(name, (seen.get(name) ?? 0) + 1); return seen.get(name) > 1 ? `${name} (${seen.get(name)})` : name; };
  for (const block of blocks) {
    if (block.t === 'h' && block.level < 3) { section = block.raw; ordinal = 0; if (block.level === 2) block.id = unique(section); }
    else if (block.t === 'p') block.id = unique(`${section} ${/^\*\*(P\d+)\./.exec(block.raw)?.[1] ?? `¶${++ordinal}`}`);
    for (const item of block.items ?? []) { item.id = unique(`${section} ${item.n ?? /^\*\*(.+?)\*\*/.exec(item.raw)?.[1].replace(/\.$/, '').replaceAll('`', '') ?? ++ordinal}`); delete item.raw; }
    delete block.raw;
  }
  return blocks;
}
function readIntent(dev, language) {
  const intent = readIfThere(join(dev, INTENT)).replace(/\r\n/g, '\n');
  const sections = new Map(intent.split(/^## /m).slice(1).map((part) => { const [first] = part.split('\n', 1), heading = first.trim();
    return [heading, new Map([...part.matchAll(/^(?:(\d+)\. \*\*|\*\*P(\d+)\. )(.+?)\*\*/gm)].map((m) => [m[1] || m[2], `${heading} ${m[1] || 'P' + m[2]}`]))]; }));
  const pointsUnder = (names) => sections.get(names.find((name) => sections.has(name))) ?? new Map();
  const numberedSections = [...sections.values()].filter((points) => points.size);
  const knownRules = pointsUnder(RULES_HEADINGS), open = pointsUnder(OPEN_HEADINGS);
  const rules = !knownRules.size && !open.size && numberedSections.length === 1 ? numberedSections[0] : knownRules;
  const longestFirst = [...sections].sort(([a], [b]) => b.length - a.length);
  const conjunction = new Intl.ListFormat(language).formatToParts(['1', '2'])[1].value.trim();
  const AND = ['and', 'и', 'і', 'й', 'та', conjunction].filter((word) => /^\p{L}+$/u.test(word)).join('|');
  const numbered = (line, word, points) => [...line.matchAll(new RegExp(`(?<![\\p{L}\\p{N}])(?:${word}) ((?:\\d+(?:,? (?:${AND}) |, | to )?)+)`, 'gu'))].flatMap((m) => m[1].split(new RegExp(`,? (?:${AND}) |, `))).flatMap((part) => { const [a, b = a] = part.split(' to ').map(Number); return [...points.keys()].filter((n) => a <= n && n <= b); }).map((n) => points.get(n));
  const placesOf = (line) => {
    const byHeading = new Map(); let left = line;
    for (const [heading, points] of longestFirst) if (heading && left.includes(heading)) { const found = numbered(left, heading.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), points); byHeading.set(heading, found.length ? found : [heading]); left = left.replaceAll(heading, ''); }
    return [...[...line.matchAll(/\bP(\d+)\b/g)].map((m) => rules.get(m[1])), ...numbered(line, 'principles?|[Пп]ринцип(?:ы|ов|и|ів)?', rules), ...numbered(line, ['open points?', 'open questions?', ...OPEN_HEADINGS].join('|'), open), ...[...sections.keys()].flatMap((heading) => byHeading.get(heading) ?? [])].filter(Boolean);
  };
  const voice = readIfThere(join(dev, VOICE)).replace(/\r\n/g, '\n').split('\n'), heads = headingsOutsideFences(voice).filter((h) => h.level === 2);
  const statements = heads.map((head, n) => { const ls = voice.slice(head.i, heads[n + 1]?.i); ls[0] = ls[0].slice(3);
    let fence = false; const isSupports = ls.map((l) => { if (/^\s*(```|~~~)/.test(l)) fence = !fence; return !fence && l.startsWith('Supports:'); });
    const supports = ls.filter((_, i) => isSupports[i]), rest = ls.map((l, i) => (isSupports[i] ? '' : l)).slice(1);
    const blocks = []; let last = null; for (const l of rest) { const quote = /^>( |$)/.test(l); if (!quote && !l.trim()) { last = null; continue; } if (last?.quote !== quote) blocks.push(last = { quote, text: '' }); last.text += (last.text && '\n') + (quote ? l.slice(2) : l); }
    const places = supports.flatMap(placesOf), title = ls[0].trim(), said = supports.map((l) => l.slice(9).trim()).join(' ');
    return { title, blocks, supports: said, head: inline(title), note: inline(said),
      body: markdown(rest.join('\n')), points: [...new Set(places)], pasted: /\bpasted\b/i.test(title) }; });
  return { intent: named(markdown(intent)), statements };
}

const textIn = (blocks) => blocks.map((b) => (b.blocks || b.items ? textIn(b.blocks ?? b.items) : b.raw ?? b.text)).join('\n');
const quotesIn = (blocks) => blocks.flatMap((b) => (b.t === 'q' ? [textIn(b.blocks)] : quotesIn(b.blocks ?? b.items ?? [])));
const hasWords = (quote) => quote.replaceAll('[…]', '').trim() !== '';
const QUOTED_IN_TEXT = /«[^»]+»|“[^”]+”|„[^“”]+[“”]|"[^"]+"/;
const recordedChoice = (blocks, context, body) => blocks.some((b) => /^(- )?Chosen: \S/m.test(b.text)) || (/\bchose\b.*\bquestion widget\b/i.test(context) && body.some((b) => b.items?.length));
function quoteFindings(statements) {
  const errors = [], unquoted = [];
  for (const { title, body, blocks } of statements) {
    const quotes = quotesIn(body), context = textIn(body);
    if (quotes.some((quote) => !hasWords(quote))) errors.push(`${VOICE}, "${title}": the quote is empty. Write the words of the owner after ">". ${how('voice')}`);
    else if (!quotes.length && !context.trim()) errors.push(`${VOICE}, "${title}": the statement has no words of the owner. ${how('voice')}`);
    else if (!quotes.length && !recordedChoice(blocks, context, body) && !body.some((b) => b.t === 'pre' && hasWords(b.text)) && !QUOTED_IN_TEXT.test(context)) unquoted.push(title);
  }
  return { errors, unquoted };
}

function checkMap(repo, id) {
  const { root, settings } = repo, strings = stringsOf(settings);
  const skill = join(root, settings.skills, id), dev = join(root, settings.records, id), dataPath = join(dev, MAP);
  const errors = [...intentErrors(recordsOf(repo, id)), ...openFence(join(dev, VOICE))];
  const failed = (...found) => ({ errors: [...errors, ...found] });
  let parsed; try { parsed = JSON.parse(readFileSync(dataPath, 'utf8')); } catch (e) { return failed(`${dataPath}: ${e.message}`); }
  const data = { kinds: [], sources: [], skip: [], notTaken: [], ...parsed };
  const shown = 3; if (data.kinds?.length > shown) return failed(`"kinds" has ${data.kinds.length} kinds of outside sources; the page has colours for ${shown}. Join some of them.`);
  const shape = [];
  const each = (list, at, keys, lists = []) => { if (!Array.isArray(list)) { shape.push(`"${at}" must be a list`); return; } list.forEach((x, i) => { keys.forEach((k) => { if (!text(x?.[k])) shape.push(`${at}[${i}] (${x?.id || x?.path || 'no id'}): "${k}" must be a text`); }); lists.forEach((k) => { if (!Array.isArray(x?.[k])) shape.push(`${at}[${i}] (${x?.id || 'no id'}): "${k}" must be a list`); }); }); };
  each(data.kinds, 'kinds', ['id', 'label', 'means']); each(data.sources, 'sources', ['id', 'kind', 'name', 'note']); each(data.skip, 'skip', ['path', 'why']); each(data.notTaken, 'notTaken', ['upstream', 'title', 'why']);
  each(data.files, 'files', ['id', 'role']); each(data.units, 'units', ['id', 'title', 'status', 'what'], ['from', 'upstream', 'voice', 'in']);
  if (Array.isArray(data.units)) data.units.forEach((u, i) => ['from', 'in'].forEach((k) => { if (Array.isArray(u?.[k]) && u[k].some((x) => !x || typeof x !== 'object')) shape.push(`units[${i}] (${u.id || 'no id'}): "${k}" must hold objects`); }));
  if (!data.files?.length || !data.units?.length) shape.push('the map needs at least one file and one unit');
  if (shape.length) return failed(...shape);
  const need = (ok, msg) => { if (!ok) errors.push(msg); };
  data.sources.forEach((s) => need(!OF_THE_SKILL.includes(s.id) && !OF_THE_SKILL.includes(s.kind), `source ${s.id}: the map declares outside sources only; "owner", "own" and "unknown" are there already. ${how('map')}`));
  data.files.forEach((f) => { if (f.base?.path != null) need(isFolderInside(f.base.path), `file ${f.id}: base.path must stay inside the repository`); });
  const namesUnknown = (u) => u.from.some((f) => f.source === UNKNOWN), ofUnknownOrigin = data.units.filter((u) => u.status === UNKNOWN);
  for (const id of OF_THE_SKILL) if (id !== UNKNOWN || data.units.some(namesUnknown)) { data.kinds.push({ id, ...strings.kinds[id] }); data.sources.push({ id, kind: id, ...strings.sources[id] }); }
  const once = (list, what) => { const seen = new Set(); list.forEach((x) => { need(!seen.has(x), `${what} "${x}" is there two times`); seen.add(x); }); };

  const allFiles = readdirSync(skill, { recursive: true, withFileTypes: true }).filter((d) => d.isFile()).map((d) => relative(skill, join(d.parentPath, d.name)).split('\\').join('/')).sort();
  const onDisk = allFiles.filter((f) => !data.skip.some((s) => (s.path.endsWith('/') ? f.startsWith(s.path) : f === s.path)));
  data.skip.forEach((s) => need(allFiles.some((f) => (s.path.endsWith('/') ? f.startsWith(s.path) : f === s.path)), `"skip": the skill has no file "${s.path}", or no folder of that name with a "/" at the end`));
  const fileIds = data.files.map((f) => f.id); once(fileIds, 'the file'); once(data.kinds.map((k) => k.id), 'the kind'); once(data.sources.map((s) => s.id), 'the source'); once(data.units.map((u) => u.id), 'the unit');
  onDisk.forEach((f) => need(fileIds.includes(f), `the skill has the file ${f}, but provenance.json does not list it under "files"`));
  fileIds.forEach((f) => need(onDisk.includes(f), `provenance.json lists the file ${f}, but the skill has no such file`));
  const src = new Map(data.sources.map((s) => [s.id, s])); const kinds = new Set(data.kinds.map((k) => k.id));
  data.sources.forEach((s) => need(kinds.has(s.kind), `source ${s.id}: unknown kind "${s.kind}"`));
  const external = (id) => src.has(id) && !OF_THE_SKILL.includes(src.get(id).kind);
  data.files.forEach((f) => { if (!f.base) return; need(external(f.base.source), `file ${f.id}: the base must name a source outside this skill`); need(text(f.base.path) !== text(f.base.git), `file ${f.id}: the base needs "path" or "git", one of the two`); if (f.base.git) need(/^[0-9a-f]{7,40}:[\w./-]+$/.test(f.base.git), `file ${f.id}: base.git must look like <commit>:<path>`); });
  for (const u of data.units) {
    need(text(u.title) && u.title.length <= 46, `unit ${u.id}: the title must have 1 to 46 characters, to fit in its box (${(u.title || '').length})`);
    need(['adopted', 'adapted', 'own', UNKNOWN].includes(u.status), `unit ${u.id}: unknown status "${u.status}"`);
    need(u.from.length > 0 && u.from.every((f) => src.has(f.source)), `unit ${u.id}: each "from" must name a source`);
    need(u.in.length > 0 && u.in.every((i) => fileIds.includes(i.file) && text(i.where)), `unit ${u.id}: each "in" must name a file of the skill and say where`);
    if (u.status === UNKNOWN || namesUnknown(u)) need(u.status === UNKNOWN && namesUnknown(u) && u.from.length === 1 && !u.upstream.length && !u.voice.length && !u.changed, `unit ${u.id}: an unknown origin stands alone: "status": "unknown", "from": [{"source": "unknown"}], and empty "upstream", "voice" and "changed". ${how('map')}`);
    else if (u.status === 'own') need(!u.from.some((f) => external(f.source)), `unit ${u.id}: status "own" with a source outside this skill`);
    else need(u.from.some((f) => external(f.source)), `unit ${u.id}: status "${u.status}" needs a source outside this skill`);
    need(text(u.what), `unit ${u.id}: "what" is empty`);
    need(u.changed == null || typeof u.changed === 'string', `unit ${u.id}: "changed" must be a text`);
    need(!u.from.some((f) => f.source === 'owner') || u.voice.length > 0, `unit ${u.id}: the source "owner" needs a statement under "voice"`);
  }
  fileIds.forEach((f) => need(data.units.some((u) => u.in.some((i) => i.file === f)), `no unit lives in ${f}: say which part of the skill this file holds`));

  const linesOf = new Map(fileIds.filter((f) => onDisk.includes(f)).map((f) => [f, readFileSync(join(skill, f), 'utf8').replace(/\r\n/g, '\n').split('\n')]));
  const isMd = (f) => f.endsWith('.md');
  const itemEnd = (ls, a) => { let b = a; if (/^\s*([-*+]|\d+[.)])\s/.test(ls[a])) while (/\S/.test(ls[b + 1] ?? '') && !/^\s*([-*+]\s|\d+[.)]\s|#{1,6} |```|~~~)/.test(ls[b + 1])) b++; return b; };
  const textAt = ({ file, range: [a, b] }) => linesOf.get(file).slice(a, b + 1), head = (linesOf.get('SKILL.md') ?? []).indexOf('---', 1);
  const compared = (e) => textAt(e).filter((l, i) => !(e.file === 'SKILL.md' && e.range[0] + i < head && /^\s+version: /.test(l)));
  const sectionEnd = (ls, hs, h, level) => { const next = hs.find((x) => x.i > h.i && x.level <= level); let b = (next ? next.i : ls.length) - 1; while (b > h.i && !ls[b].trim()) b--; return b; };
  const ranges = new Map(fileIds.map((f) => [f, []]));
  for (const u of data.units) for (const e of u.in) { const ls = linesOf.get(e.file); if (!ls) continue; const at = `unit ${u.id}, ${e.file}`;
    if (!text(e.find)) { need(false, `${at}: "find" must hold a text of the line where this part is`); continue; }
    const hits = ls.flatMap((l, i) => (l.includes(e.find) ? [i] : [])); if (hits.length !== 1) { need(false, `${at}: "${e.find.slice(0, 50)}" must be in one line of the file; it is in ${hits.length}`); continue; }
    const a = hits[0]; const hs = isMd(e.file) ? headingsOutsideFences(ls) : []; const h = hs.find((x) => x.i === a);
    if (e.lines != null) need(Number.isInteger(e.lines) && e.lines > 0 && a + e.lines <= ls.length, `${at}: "lines" must be a count of lines that the file has after "${e.find.slice(0, 50)}"`);
    e.range = [a, e.lines > 0 ? Math.min(ls.length, a + e.lines) - 1 : h ? sectionEnd(ls, hs, h, h.level) : isMd(e.file) ? itemEnd(ls, a) : a]; ranges.get(e.file).push(e.range); }
  const hunks = new Map(), hunksOf = (f) => hunks.get(f) ?? hunks.set(f, [...(git(root, 'diff', '--no-color', '--no-ext-diff', '--no-textconv', '-U0', 'HEAD', '--', join(skill, f)).stdout ?? '').matchAll(/^@@ -\S+ \+(\d+)(?:,(\d+))? @@.*\n((?:-.*\n)+)/gm)].map(([, at, count = 1, old]) => ({ first: at - 1, last: at - 2 + +count, old: old.replace(/^-(\s+version: .*)?/gm, '') }))).get(f);
  const replacedAt = ({ file, range: [a, b] }) => hunksOf(file).filter((h) => h.first <= b && h.last >= a && text(h.old)).map((h) => h.old).join(' ');
  for (const u of data.units.filter((u) => u.in.every((e) => e.range))) {
    const now = fingerprint(u.in.flatMap(compared)), start = (t) => { const line = t.replace(SPACE, ' ').trim(); return line.length > 500 ? `${line.slice(0, 500)} …` : line; };
    const places = u.compared === now ? [] : u.in.map((e) => { const [a, b] = e.range, old = replacedAt(e); return `    ${e.file}:${a + 1}${b > a ? `-${b + 1}` : ''}, ${e.where}: ${start(textAt(e).join(' '))}${old && `\n      in the last commit: ${start(old)} Say in "what" whose words stay from it.`}`; });
    need(u.compared === now, `unit ${u.id}: ${u.compared ? 'the text changed after its record was compared' : 'nobody compared the record with the text'}. Compare them: the record must say whose each piece of the text is, also the older words of an unknown author. Correct it, then set "compared": "${now}"\n    record: ${[u.title, u.what, u.changed].filter(text).map(start).join(' · ')}\n${places.join('\n')}`);
  }
  for (const [f, ls] of linesOf) { const rs = ranges.get(f); const held = (i) => rs.some(([a, b]) => a <= i && i <= b);
    if (isMd(f)) { const hs = headingsOutsideFences(ls); const inFence = []; let fence = false; ls.forEach((l, i) => { if (/^\s*(```|~~~)/.test(l)) fence = !fence; inFence[i] = fence; });
      hs.filter((h) => h.level === 2).forEach((h) => { const end = sectionEnd(ls, hs, h, 2); need(rs.some(([a, b]) => a <= end && b >= h.i), `${f} line ${h.i + 1}: no part holds the section "${ls[h.i]}"`); });
      ls.forEach((l, i) => { if (!inFence[i] && /^\s*(?:[-*+]|\d+[.)])\s+\*\*/.test(l)) need(held(i), `${f} line ${i + 1}: no part holds the rule "${l.slice(0, 60)}"`); }); }
    else if (data.mark) ls.forEach((l, i) => { if (l.split(/\W+/).includes(data.mark)) need(held(i), `${f} line ${i + 1}: no part holds this local change (${data.mark})`); }); }

  const ext = data.sources.filter((s) => external(s.id));
  const upstreamPath = join(dev, UPSTREAM); const hasUpstream = existsSync(upstreamPath);
  const record = hasUpstream ? readRecord(readFileSync(upstreamPath, 'utf8'), { hasMap: true }) : { sources: [], ideas: [], reviews: [], note: '', errors: [] };
  errors.push(...record.errors.map((error) => `UPSTREAM.md, ${error}`));
  need(hasUpstream || !ext.length, `the data have outside sources, but ${settings.records}/${id}/${UPSTREAM} does not exist. ${how('upstream')}`);
  const sourceRows = record.sources.map((source) => source.cells);
  const rowsOf = (s) => sourceRows.filter((r) => text(s.upstreamRow) && `${r[0]} | ${r[1]}`.includes(s.upstreamRow));
  for (const row of sourceRows) { const n = ext.filter((s) => rowsOf(s).includes(row)).length; need(n === 1, `UPSTREAM.md, "## Sources": the row "${row[0].slice(0, 50)} | ${row[1]}" must match one source of provenance.json by "upstreamRow"; it matches ${n}`); }
  for (const s of ext) { const rows = rowsOf(s); need(!hasUpstream || rows.length === 1, `source ${s.id}: "upstreamRow" must hold a text that one row of "## Sources" in UPSTREAM.md has; ${rows.length} have it`); if (rows.length !== 1) continue;
    const [repo, path, commit, date, license, reviewed] = rows[0].map(plain); Object.assign(s, { repo, path, commit, date, license, reviewed, url: /\]\((https:[^)\s]+)\)/.exec(rows[0][0])?.[1] }); }
  data.sourcesNote = record.note;
  data.reviews = record.reviews.map((line) => inline(line.slice(2)));
  const TAKEN = ['adopted', 'adapted'], LEFT = ['rejected', 'candidate'];
  const ideaRows = record.ideas;
  once(data.notTaken.map((n) => n.upstream), 'the idea of "notTaken"');
  const idea = (key, status, at) => { const hit = ideaRows.filter((r) => text(key) && r.idea.startsWith(key)); need(hit.length === 1, `${at}: "${key}" must start one row of "## Ideas" in UPSTREAM.md; it starts ${hit.length}`); if (hit.length !== 1) return null; need(status.includes(hit[0].status), `${at}: the idea "${key}" is ${hit[0].status} in UPSTREAM.md, not ${status.join(' or ')}`); return hit[0]; };
  const held = new Set();
  for (const u of data.units) for (const key of u.upstream) { const row = idea(key, TAKEN, `unit ${u.id}`); if (!row) continue; held.add(row); (u.ideas ??= []).push(plain(row.idea)); (u.reasons ??= []).push(inline(row.reason)); need(u.from.some((f) => row.names.includes(src.get(f.source)?.name)), `unit ${u.id}: its UPSTREAM.md row has the source "${row.names.join(', ')}", which "from" does not name`); }
  for (const n of data.notTaken) { const row = idea(n.upstream, LEFT, '"notTaken"'); if (!row) continue; need(!held.has(row), `"notTaken": "${n.upstream}" starts the same row of "## Ideas" as another entry`); held.add(row); n.status = row.status; n.source = row.names.join(', '); n.reason = inline(row.reason); }
  for (const row of ideaRows) { const at = `the idea "${row.idea.slice(0, 60)}" of UPSTREAM.md`; need(held.has(row), `${at} is ${row.status}, but ${TAKEN.includes(row.status) ? 'no unit names it under "upstream"' : '"notTaken" does not hold it'}`); row.names.forEach((n) => need(ext.some((s) => s.name === n), `${at}: its source "${n}" is not the name of a source of provenance.json`)); }
  for (const row of ideaRows.filter((r) => TAKEN.includes(r.status) && held.has(r))) { const from = data.units.filter((u) => u.upstream.some((k) => row.idea.startsWith(k))).flatMap((u) => u.from.map((f) => src.get(f.source)?.name)); row.names.forEach((n) => need(from.includes(n), `the idea "${row.idea.slice(0, 60)}" of UPSTREAM.md has the source "${n}", but no unit with this idea names it under "from"`)); }
  ext.forEach((s) => need(data.units.some((u) => u.from.some((f) => f.source === s.id)) || ideaRows.some((r) => LEFT.includes(r.status) && r.names.includes(s.name)), `source ${s.id}: no unit and no idea that was not taken names it`));

  const { intent, statements } = readIntent(dev, repo.settings.language), quotes = quoteFindings(statements);
  errors.push(...quotes.errors);
  for (const unit of data.units.filter((u) => u.from.some((f) => f.source === 'owner'))) {
    for (const title of unit.voice) need(!quotes.unquoted.includes(title), `unit ${unit.id}: "${title}" credits the owner without a quote. ${how('voice')}`);
  }
  data.units.forEach((u) => u.voice.forEach((v) => { const n = statements.filter((s) => s.title === v).length; need(n === 1, `unit ${u.id}: "${v}" must be the text of one heading "## " of VOICE.md; it is the text of ${n}. ${how('voice')}`); }));
  Object.assign(data, { voice: statements, intent });
  const silent = statements.filter((s) => !data.units.some((u) => u.voice.includes(s.title)));
  return { errors, skill, data, linesOf, statements, silent, unquoted: quotes.unquoted, strings,
    summary: `${data.units.length} units, ${ideaRows.length} ideas, ${sourceRows.length} sources, ${fileIds.length} files${ofUnknownOrigin.length ? `; unknown origin: ${ofUnknownOrigin.length}` : ''}` };
}
function report(id, { errors, silent = [], unquoted = [], statements, summary }) {
  if (errors.length) { console.error(errors.map((e) => `✗ ${id}: ${e}`).join('\n')); return errors.length; }
  if (silent.length) console.log(`! no part names ${silent.length} of ${statements.length} statements of VOICE.md of ${id}:\n${silent.map((s) => '    ' + s.title).join('\n')}`);
  if (unquoted.length) console.log(`! ${unquoted.length} of ${statements.length} statements of VOICE.md of ${id} quote nothing: add the words of the owner, or the question and the chosen option:\n${unquoted.map((title) => '    ' + title).join('\n')}`);
  if (summary) console.log(`✓ ${id}: the map agrees with the skill, UPSTREAM.md and VOICE.md: ${summary}`);
  return 0;
}
const stop = (count) => { console.error(`\n${count} error(s). Correct the records, then run again. ${how('map')} For UPSTREAM.md: references/upstream.md.`); process.exit(1); };

function checkRecords(repo, id) {
  const dev = join(repo.root, repo.settings.records, id), path = join(dev, UPSTREAM), { intent, statements } = readIntent(dev, repo.settings.language), quotes = quoteFindings(statements);
  const upstream = existsSync(path) ? readRecord(readFileSync(path, 'utf8'), { hasMap: false }) : { sources: [], ideas: [], reviews: [], errors: [] };
  return { intent, statements, upstream, unquoted: quotes.unquoted, errors: [...intentErrors(recordsOf(repo, id)), ...openFence(join(dev, VOICE)), ...quotes.errors, ...upstream.errors.map((error) => `UPSTREAM.md, ${error}`)] };
}

function check(named) {
  const repo = openRepo(), bare = [];
  let count = 0;
  for (const id of skillsOf(repo, named)) {
    const records = recordsOf(repo, id);
    if (!records.length) bare.push(id);
    else if (records.includes(MAP)) count += report(id, checkMap(repo, id));
    else { const checked = checkRecords(repo, id); count += report(id, checked); if (!checked.errors.length) console.log(`✓ ${id}: no map; its records: ${records.join(', ')}`); }
  }
  if (bare.length) console.log(`! no record at all for ${bare.length} skill(s): ${bare.join(', ')}`);
  if (!named.length && !INSTRUCTION_FILES.some((f) => namesTheSkill(readIfThere(join(repo.root, f))))) {
    console.error(`✗ neither ${INSTRUCTION_FILES.join(' nor ')} of the root names skill-origins. Add this line: ${INSTRUCTION_LINE}`);
    count++;
  }
  if (count) stop(count);
}

const quoted = (word) => (/^[\w./-]+$/.test(word) ? word : `'${word.replaceAll("'", "'\\''")}'`);
const escaped = (v) => v.replace(/[&<>"]/g, (ch) => `&#${ch.charCodeAt(0)};`);
const inScript = (v) => JSON.stringify(v).replace(/</g, '\\u003c');

function mapData(repo, id) {
  const { root } = repo, checked = checkMap(repo, id);
  if (checked.errors.length) stop(report(id, checked));
  report(id, { ...checked, summary: null });
  const { skill, data, linesOf, strings } = checked;

  const marksOf = new Map();
  for (const f of data.files) {
    let base = null;
    if (f.base?.git) { try { base = execFileSync('git', ['-C', root, 'cat-file', 'blob', f.base.git], { encoding: 'utf8', maxBuffer: 64e6, stdio: ['ignore', 'pipe', 'pipe'] }); } catch (e) { die(`${f.id}: git has no base ${f.base.git}: ${e.message}`); } }
    else if (f.base) { const p = join(root, f.base.path); if (!existsSync(p)) die(`${f.id}: the base ${f.base.path} is missing. Restore the base file, then run again.`); base = readFileSync(p, 'utf8'); }
    try { const { marks, ...m } = measure(base, join(skill, f.id)); f.measure = { base: f.base ? f.base.source : null, ...m }; marksOf.set(f.id, marks); } catch (e) { die(e.message); }
  }
  const MAX_CODE = 1400;
  const hasNoOrigin = (line) => /^(---)?\s*$/.test(line) || /^(metadata:|  (version|kind|state|author): .*)$/.test(line);
  const isInstruction = (f) => /\.(md|ya?ml)$/.test(f);
  function ownFlags(line, marks, at) {
    let m = at;
    const flags = line.split('').map((ch) => (/[ \t\v\f\r]/.test(ch) ? null : marks ? marks[m++] : 0));
    return flags.map((flag, i) => {
      if (flag != null) return flag;
      const before = flags.slice(0, i).findLast((x) => x != null), after = flags.slice(i).find((x) => x != null);
      return before === 1 && after === 1 ? 1 : 0;
    });
  }
  function wordShare(lines, marks, starts, a, b) {
    if (!marks) return null;
    let all = 0, own = 0;
    for (let i = a; i <= b; i++) { let m = starts[i]; for (const word of lines[i].split(SPACE).filter(Boolean)) { all++; own += marks[m]; m += word.length; } }
    return all ? (all - own) / all : null;
  }
  function textOf(lines, marks, starts, a, b, max) {
    const segs = []; let size = 0;
    for (let i = a; i <= b; i++) {
      const text = (i > a ? '\n' : '') + lines[i]; const flags = [...(i > a ? [0] : []), ...ownFlags(lines[i], marks, starts[i])];
      for (let j = 0; j < text.length; j++, size++) { if (size >= max) return { segs, cut: true }; const last = segs.at(-1); if (last?.[1] === flags[j]) last[0] += text[j]; else segs.push([text[j], flags[j]]); }
    }
    return { segs, cut: false };
  }
  function blocksOf(lines, places) {
    const narrowFirst = [...places].sort((p, q) => (p.range[1] - p.range[0]) - (q.range[1] - q.range[0]));
    const partsAt = (i) => [...new Set(narrowFirst.filter((p) => p.range[0] <= i && i <= p.range[1]).map((p) => p.unit))];
    const blocks = [];
    lines.forEach((line, i) => {
      const parts = partsAt(i), last = blocks.at(-1);
      if (!line.trim() || (!parts.length && hasNoOrigin(line))) return;
      if (last && last.parts.join() === parts.join()) last.to = i; else blocks.push({ from: i, to: i, parts });
    });
    return blocks;
  }
  for (const f of data.files) {
    const lines = linesOf.get(f.id), marks = marksOf.get(f.id), starts = []; let k = 0;
    lines.forEach((l, i) => { starts[i] = k; k += bare(l).length; });
    const places = data.units.flatMap((u) => u.in.filter((e) => e.file === f.id).map((e) => ({ unit: u.id, range: e.range, entry: e })));
    const blocks = blocksOf(lines, places);
    places.forEach(({ entry, range: [a, b] }) => { entry.line = a + 1; entry.same = wordShare(lines, marks, starts, a, b); entry.blocks = blocks.flatMap((x, i) => (x.from <= b && x.to >= a ? [i] : [])); delete entry.range; });
    f.blocks = blocks.map(({ from, to, parts }) => ({ line: from + 1, to: to + 1, parts, same: wordShare(lines, marks, starts, from, to),
      ...(parts.length || isInstruction(f.id) ? textOf(lines, marks, starts, from, to, isInstruction(f.id) ? Infinity : MAX_CODE) : { segs: [], cut: true }) }));
  }
  data.files.sort((a, b) => (b.id === 'SKILL.md') - (a.id === 'SKILL.md'));
  data.units.forEach((u) => { u.ideas ??= []; u.reasons ??= []; });
  delete data.mark;
  return { data, strings };
}
function recordData(repo, id) {
  const { settings } = repo, records = recordsOf(repo, id), checked = checkRecords(repo, id), { intent, statements, upstream } = checked;
  if (checked.errors.length) stop(report(id, checked));
  if (!records.includes(VOICE)) misused(`${id} has no record to show: write ${settings.records}/${id}/${VOICE} and ${INTENT}. ${how('voice')}`);
  report(id, checked);
  const strings = stringsOf(settings);
  const log = { sources: upstream.sources.map(({ cells }) => cells.map(inline)), ideas: upstream.ideas.map(({ idea, names, status, reason }) => ({ idea: inline(idea), source: names.join(', '), status, reason: inline(reason) })) };
  return { data: { kinds: [], sources: [], skip: [], notTaken: [], reviews: upstream.reviews.map((line) => inline(line.slice(2))), units: [], files: [], voice: statements, intent, log }, strings };
}

function page(named) {
  if (named.length !== 1) misused(named.length ? `one skill at a time; extra: ${named.slice(1).join(' ')}` : 'name the skill: page <skill>');
  const repo = openRepo(), { root, settings } = repo, [id] = skillsOf(repo, named);
  const { data, strings } = existsSync(join(root, settings.records, id, MAP)) ? mapData(repo, id) : recordData(repo, id);
  const skill = join(root, settings.skills, id);
  const version = (readFileSync(join(skill, 'SKILL.md'), 'utf8').match(/version: "([^"]+)"/) || [])[1] || strings.unknownVersion;
  const [commit, changed] = (spawnSync('git', ['-C', root, 'log', '-1', '--format=%H %cs', '--', `${settings.skills}/${id}`], { encoding: 'utf8' }).stdout ?? '').trim().split(' ');
  const [first = ''] = (git(root, 'rev-list', '--max-parents=0', 'HEAD').stdout ?? '').split('\n').filter(Boolean).sort();
  data.meta = { name: id, version, commit: commit.slice(0, 8), date: changed, repo: first.slice(0, 12), language: settings.language };
  data.paths = { skill: `${settings.skills}/${id}`, records: `${settings.records}/${id}` };

  const now = new Date(); const pad = (n) => String(n).padStart(2, '0'); const date = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  const segment = (path) => basename(path).toLowerCase(), isShared = skillsOf(repo, []).filter((other) => segment(other) === segment(id)).length > 1;
  const outPath = resolve(flags.out || join(root, settings.pages, isShared ? id : basename(id), `${date}-provenance.html`));
  const path = isInside(root, script) ? quoted(relative(root, script)) : isInside(homedir(), script) ? '"$HOME"/' + quoted(relative(homedir(), script)) : quoted(relative(root, script));
  const command = `node ${path} page ${quoted(id)}`;
  const html = readFileSync(join(assets, 'page.html'), 'utf8')
    .replace(/\{\{(\w+)\}\}/g, (_, key) => escaped(strings[key]))
    .replaceAll('__SKILL__', () => escaped(basename(id)))
    .replace('__COMMAND__', () => escaped(command))
    .replace('/*STRINGS*/null', () => inScript(strings))
    .replace('/*DATA*/null', () => inScript(data));
  try { mkdirSync(dirname(outPath), { recursive: true }); writeFileSync(outPath, html); } catch (e) { die(`cannot write ${outPath}: ${e.message}; name another file with -o`); }
  const total = data.files.reduce((s, f) => s + f.measure.total, 0);
  if (data.files.length) console.log(data.files.map((f) => `  ${f.id.padEnd(28)} ${String(f.measure.total).padStart(6)} words, ${Math.round(100 * f.measure.same / f.measure.total)}% in ${f.measure.base || 'no base'}`).join('\n'));
  console.log(`✓ ${relative(process.cwd(), outPath)}  ${data.units.length ? `${data.units.length} units, ${total} words` : 'no map: the intent and the words'}, version ${data.meta.version}`);
}

function measureFiles(files) {
  if (files.length !== 2) misused('measure needs two files, the base and our file');
  const [base] = files.map(read);
  try { const { total, same, own } = measure(base, files[1]); console.log(JSON.stringify({ total, same, own })); } catch (e) { die(e.message); }
}

const [command, ...rest] = positionals;
const commands = { setup, init, check, page, measure: measureFiles };
if (!command || !Object.hasOwn(commands, command)) misused(`${command ? `unknown command ${command}` : 'name a command'}\n${USAGE}`);
const stray = Object.keys(flags).find((k) => !['root', 'help', ...FLAGS_OF[command]].includes(k));
if (stray) misused(`--${stray} does not belong to ${command}\n${USAGE}`);
commands[command](rest);
