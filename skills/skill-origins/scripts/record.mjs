// Reads <records>/<skill>/provenance/UPSTREAM.md, the log of the outside sources of a skill, for every script that needs it.
// The form of the file is in references/upstream.md of the skill.
//
//   const { sources, ideas, reviews, note, errors } = readRecord(text, { hasMap });
//
// errors names each place that breaks the form; a script must not trust the rest when it is not empty.
// hasMap: the skill has a provenance.json, which names the sources of the ideas, so origins.mjs checks those names.
const HEADS = { Sources: ['Source', 'Path', 'Commit', 'Commit date', 'License', 'Reviewed'], Ideas: ['Idea', 'Source', 'Status', 'Our change, or the reason'] };
export const STATUSES = ['adopted', 'adapted', 'candidate', 'rejected'];
const DAY = /\b\d{4}-\d\d-\d\d\b/g;

export const plain = (cell) => cell.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replaceAll('`', '');
const isDay = (day) => { const date = new Date(`${day}T00:00:00Z`); return !Number.isNaN(date.valueOf()) && date.toISOString().startsWith(day); };
const wrongDays = (text) => (text.match(DAY) ?? []).filter((day) => !isDay(day));
const sectionOf = (markdown, name) => markdown.split(/^## /m).find((part) => part.startsWith(`${name}\n`))?.slice(name.length + 1);

function readTable(markdown, name, errors) {
  const at = `"## ${name}"`, head = HEADS[name], section = sectionOf(markdown, name);
  if (section === undefined) { errors.push(`the file has no section ${at}`); return { rows: [], note: '' }; }
  const lines = section.split('\n'), first = lines.findIndex((line) => /^\s*\|/.test(line));
  const blank = lines.findIndex((line, i) => i > first && !line.trim()), end = blank < 0 ? lines.length : blank;
  const block = first < 0 ? [] : lines.slice(first, end), rest = first < 0 ? lines : [...lines.slice(0, first), ...lines.slice(end)];
  for (const line of block) if (!/^\|.*\|$/.test(line)) errors.push(`${at}: this line of the table does not start and end with "|": ${line.slice(0, 60)}`);
  for (const line of rest) if (/^\s*\||\|\s*$/.test(line)) errors.push(`${at}: this row stands outside the table: ${line.slice(0, 60)}`);
  const cells = block.map((line) => line.trim().replace(/^\||(?<!\\)\|$/g, '').split(/(?<!\\)\|/).map((cell) => cell.trim().replaceAll('\\|', '|')));
  if (!cells.length || head.some((title, i) => cells[0][i] !== title) || cells[0].length !== head.length) errors.push(`${at} needs a table; the columns must be ${head.join(' | ')}`);
  const hasRule = cells[1]?.every((cell) => /^:?-+:?$/.test(cell)) ?? false;
  if (cells.length && !hasRule) errors.push(`${at}: the second line of the table must be |---|`);
  const rows = cells.slice(hasRule ? 2 : 1);
  if (!rows.length) errors.push(`${at}: the table has no rows`);
  for (const row of rows) if (row.length !== head.length) errors.push(`${at}: a row has ${row.length} cells, not ${head.length}: ${row[0].slice(0, 60)}`);
  return { rows: rows.filter((row) => row.length === head.length), note: plain(lines.slice(0, Math.max(first, 0)).join('\n')).trim() };
}

function readSource(cells) {
  const [label, pathCell, commitCell, date, license, reviewed] = cells, errors = [];
  const repo = /^\[[^\]]+\]\(https:\/\/github\.com\/([\w.-]+\/[\w.-]+?)\)/.exec(label)?.[1] ?? null;
  const page = repo ? null : /^\[[^\]]+\]\((https?:\/\/[^)\s]+)\)/.exec(label)?.[1] ?? null;
  const own = /^This repository\b/.test(label);
  const [, commit = null, closed] = /^`([0-9a-f]{40})`(, closed \d{4}-\d\d-\d\d)?$/.exec(commitCell) ?? [];
  const paths = [...pathCell.replace(/\([^)]*\)/g, '').matchAll(/`([^`]+)`/g)].map(([, path]) => path.replace(/\/$/, ''));
  const [, kind = 'branch', ref = 'HEAD'] = /, (release|branch) `([^`]+)`/.exec(label) ?? [];
  if (!commit && (repo || own || !/^(none|no repository commit)\b/.test(commitCell))) errors.push('Commit must be one full hash in backticks, or "none: <why>" for a source without a repository');
  if (commit && !repo && !own) errors.push('Source must start with a link [owner/repo](https://github.com/owner/repo) or with "This repository"');
  if (commit && !paths.length && pathCell !== 'the whole repository') errors.push('Path must name each path in backticks, or say "the whole repository"');
  if (!/^(\d{4}-\d\d-\d\d\b|not known$)/.test(date)) errors.push(`Commit date must start with a date YYYY-MM-DD, or say "not known", not "${date}"`);
  if (!license || /^\d{4}-/.test(license)) errors.push('License must name the license, or say "not known"');
  if (!reviewed) errors.push('Reviewed must say when and how much of the source was read');
  for (const day of wrongDays(`${commitCell} ${date} ${reviewed}`)) errors.push(`there is no day ${day}`);
  const line = kind === 'release' ? 'release' : ref === 'HEAD' ? '' : `branch ${ref}`;
  return { name: [repo ?? (own ? 'this repository' : label), line, paths.join(', ')].filter(Boolean).join(' '), cells, repo, page, own, commit, closed: Boolean(closed), paths, kind, ref, errors };
}

function readIdea([idea, source, status, reason]) {
  const errors = [], names = plain(source).split(',').map((name) => name.trim());
  if (!STATUSES.includes(status)) errors.push(`unknown status "${status}"; it must be one of ${STATUSES.join(', ')}`);
  if (status === 'rejected' && !reason) errors.push('a rejected idea needs its reason in the last cell');
  if (names.includes('')) errors.push('Source must name the source of the idea');
  return { idea, names, status, reason, errors };
}

export function readRecord(text, { hasMap = false } = {}) {
  const markdown = text.replaceAll('\r\n', '\n'), errors = [];
  const { rows, note } = readTable(markdown, 'Sources', errors);
  const sources = rows.map(readSource), ideas = readTable(markdown, 'Ideas', errors).rows.map(readIdea);
  const known = sources.map(({ cells }) => `${cells[0]} ${cells[1]}`.toLowerCase());
  if (!hasMap) for (const { names, errors: own } of ideas) for (const name of names) if (!known.some((source) => source.includes(name.toLowerCase()))) own.push(`no row of "## Sources" has the source "${name}"`);
  for (const [name, list] of Object.entries({ Sources: sources, Ideas: ideas })) for (const one of list) errors.push(...one.errors.map((error) => `"## ${name}", row "${(one.idea ?? one.cells[0]).slice(0, 60)}": ${error}`));
  const twice = sources.find((source, i) => sources.findIndex(({ name }) => name === source.name) !== i);
  if (twice) errors.push(`"## Sources" has two rows for ${twice.name}`);
  const reviews = (sectionOf(markdown, 'Reviews') ?? '').split('\n').filter((line) => line.startsWith('- '));
  if (!reviews.length) errors.push('"## Reviews" needs a list with one line for each review');
  for (const line of reviews) if (!/^- \d{4}-\d\d-\d\d\b/.test(line) || !isDay(line.slice(2, 12))) errors.push(`"## Reviews": a line must start with its date: ${line.slice(0, 60)}`);
  return { sources, ideas, reviews, note, errors };
}
