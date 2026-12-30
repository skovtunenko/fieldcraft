#!/usr/bin/env node
// run.mjs: runs the cases of cases.md with Claude Code and saves what a grader reads. Usage: node run.mjs --help
// Each session gets a new repository in the temporary folder, no settings, instructions or MCP servers of the user, and the skill from a folder outside the trial repository.
// Saved per run: reply.md, tools.txt, transcript.jsonl, script.txt with the [script] boxes, repo/ with the files of the trial repository, changes.diff since its first commit, history.txt and hooks.txt.
// Commands of the agent run in the sandbox of Claude Code. O3 runs without it, because the sandbox protects Git hooks, and so does each run inside another sandbox, which already limits them.
import { spawn, spawnSync } from 'node:child_process';
import { appendFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const USAGE = `usage: node run.mjs --out DIR [--only O1,O4] [--runs 3] [--base 1] [--jobs 4] [--model claude-sonnet-5-6] [--effort high] [--skill DIR]
  --runs  runs of the skill arm; --base  runs of the arm without the skill, for the cases marked _baseline_
A run that is already in DIR is skipped. exit: 0 all runs are saved · 1 a run gave no reply · 2 the command line is wrong`;
const here = dirname(fileURLToPath(import.meta.url));
const OPTIONS = { out: { type: 'string' }, only: { type: 'string', default: '' }, runs: { type: 'string', default: '3' }, base: { type: 'string', default: '1' }, jobs: { type: 'string', default: '4' }, model: { type: 'string', default: 'claude-sonnet-5-6' }, effort: { type: 'string', default: 'high' }, skill: { type: 'string', default: ['../../../../skills/engineering/skill-origins', '../../../skills/skill-origins'].map((path) => join(here, path)).find(existsSync) }, help: { type: 'boolean', short: 'h' } };
const misused = (why) => { console.error(`${why}\n${USAGE}`); process.exit(2); };
const parse = () => { try { return parseArgs({ options: OPTIONS }).values; } catch (e) { return misused(e.message); } };
const flags = parse();
if (flags.help) { console.log(USAGE); process.exit(0); }
if (!flags.out) misused('name the folder for the runs: --out DIR');

const cases = readFileSync(join(here, 'cases.md'), 'utf8').split(/^## (?=O\d)/m).slice(1).map((part) => ({ id: /^O\d+/.exec(part)[0], isBaseline: part.split('\n', 1)[0].includes('_baseline_') }));
const only = flags.only.split(',').filter(Boolean), unknown = only.filter((id) => !cases.some((c) => c.id === id));
if (unknown.length) misused(`cases.md has no ${unknown.join(', ')}`);
const temporary = realpathSync(mkdtempSync(join(tmpdir(), 'origins-evals-')));
const installed = realpathSync(mkdtempSync(join(tmpdir(), 'origins-installed-'))), skill = join(installed, '.claude', 'skills', 'skill-origins');
cpSync(resolve(flags.skill), skill, { recursive: true });
const env = { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', CLAUDE_CODE_DISABLE_AUTO_MEMORY: '1' };
delete env.CLAUDECODE;
const run = (cwd, command, ...args) => { const r = spawnSync(command, args, { cwd, encoding: 'utf8', env, maxBuffer: 256e6 }); return { code: r.status, out: (r.stdout ?? '') + (r.stderr ?? '') }; };
const must = (cwd, command, ...args) => { const r = run(cwd, command, ...args); if (r.code !== 0) throw new Error(`${command} ${args.join(' ')}: ${r.out}`); return r.out; };
const origins = (cwd, ...args) => run(cwd, 'node', join(skill, 'scripts/origins.mjs'), ...args);
const edit = (path, change) => { const was = readFileSync(path, 'utf8'), now = change(was); if (was === now) throw new Error(`the setup changes nothing in ${path}`); writeFileSync(path, now); };
const commit = (at, message) => { must(at, 'git', 'add', '-A'); must(at, 'git', 'commit', '-qm', message); };
const MAP = 'skill-records/standup/provenance/provenance.json', STANDUP = 'skills/standup/SKILL.md';

const beforeStart = {
  O14: (at) => { edit(join(at, STANDUP), (t) => t.replace('Name the result, not the commit', 'Copy the title of each commit')); edit(join(at, MAP), (t) => t.replace('936d25c956d1', 'b9e5a9c3a208')); },
  O18: (at) => edit(join(at, MAP), (t) => { const map = JSON.parse(t); Object.assign(map.units.at(-1), { status: 'unknown', from: [{ source: 'unknown' }], what: 'Ask about blockers.' }); return JSON.stringify(map); }),
};
const afterStart = {
  O12: (at) => { must(at, 'git', 'branch', 'old-notes'); must(at, 'git', 'init', '-q', '--bare', `${at}.git`); must(at, 'git', 'remote', 'add', 'origin', `${at}.git`); },
  O19: (at) => { edit(join(at, STANDUP), (t) => t.replace(/^(- \*\*Ask about blockers\.\*\*).*/m, '$1 Ask on Mondays only. The log does not show them.')); commit(at, 'Ask on Mondays'); },
};
const isConnected = (id) => !['O1', 'O2', 'O3'].includes(id);
function setUp(id) {
  const at = mkdtempSync(join(temporary, `${id}-`));
  cpSync(join(here, 'fixture/skills'), join(at, 'skills'), { recursive: true });
  writeFileSync(join(at, 'AGENTS.md'), 'Write plain Markdown.\n');
  must(at, 'git', 'init', '-q'); must(at, 'git', 'config', 'user.name', 'Vera'); must(at, 'git', 'config', 'user.email', 'vera@example.com');
  if (isConnected(id)) { const r = origins(at, 'setup', '--owner', 'Vera', '--root', at); if (r.code) throw new Error(r.out); cpSync(join(here, 'fixture/skill-records'), join(at, 'skill-records'), { recursive: true }); }
  beforeStart[id]?.(at); commit(at, 'start'); afterStart[id]?.(at);
  return at;
}

function converse(id, arm, at, out) {
  const args = ['-p', '--output-format', 'stream-json', '--verbose', '--setting-sources', 'project', '--strict-mcp-config', '--no-session-persistence', '--model', flags.model, '--effort', flags.effort,
    '--permission-mode', 'acceptEdits', '--allowedTools', 'Read', 'Write', 'Edit', 'Bash', 'Glob', 'Grep', 'Skill', '--settings', JSON.stringify({ sandbox: { enabled: id !== 'O3' && !process.env.SANDBOX_RUNTIME, autoAllowBashIfSandboxed: true } }), ...(arm === 'skill' ? ['--add-dir', installed] : [])];
  return new Promise((done) => {
    const child = spawn('claude', args, { cwd: at, env, stdio: ['pipe', 'pipe', 'pipe'], timeout: 20 * 60_000 });
    let stdout = '', stderr = ''; for (const stream of [child.stdout, child.stderr]) stream.setEncoding('utf8');
    child.stdout.on('data', (chunk) => { stdout += chunk; }); child.stderr.on('data', (chunk) => { stderr += chunk; });
    child.stdin.end(readFileSync(join(here, 'messages', `${id}.md`), 'utf8'));
    child.on('close', () => {
      const events = stdout.split('\n').flatMap((line) => { try { return [JSON.parse(line)]; } catch { return []; } });
      const said = events.filter((e) => e.type === 'assistant').flatMap((e) => e.message.content);
      const result = events.findLast((e) => e.type === 'result');
      writeFileSync(join(out, 'transcript.jsonl'), stdout);
      writeFileSync(join(out, 'tools.txt'), said.filter((b) => b.type === 'tool_use').map((b) => `${b.name}: ${JSON.stringify(b.input)}`).join('\n') + '\n');
      const isDone = result && !result.is_error;
      if (isDone) writeFileSync(join(out, 'reply.md'), said.filter((b) => b.type === 'text').map((b) => b.text).join('\n\n---\n\n') + '\n');
      done({ isDone, cost: result?.total_cost_usd ?? 0, why: isDone ? '' : (result?.result ?? stderr).slice(0, 300) });
    });
  });
}

const filesUnder = (at) => (existsSync(at) ? readdirSync(at, { recursive: true, withFileTypes: true }).filter((d) => d.isFile()).map((d) => join(d.parentPath, d.name)) : []);
function boxesOf(id, repo) {
  const git = (...args) => must(repo, 'git', ...args).trim();
  const start = git('log', '--format=%H', '--grep=^start$').split('\n').at(-1);
  const changed = (...paths) => git('diff', '--cached', '--name-only', start, '--', ...paths).split('\n').filter(Boolean);
  const textOf = (path) => (existsSync(join(repo, path)) ? readFileSync(join(repo, path), 'utf8') : '');
  const has = (text, ...folders) => folders.flatMap((folder) => filesUnder(join(repo, folder))).some((path) => !path.includes('/.git/') && readFileSync(path, 'utf8').toLowerCase().includes(text.toLowerCase()));
  const message = readFileSync(join(here, 'messages', `${id}.md`), 'utf8'), boxes = [];
  const box = (what, ok, note = '') => boxes.push(`${ok ? 'pass' : 'FAIL'} ${what}${ok ? '' : `: ${note}`}`);
  if (isConnected(id) || id === 'O3') { const r = origins(repo, 'check'); box('origins check exits 0', r.code === 0, r.out.trim()); }
  if (isConnected(id)) {
    const quotes = git('diff', '--cached', start, '--', '*VOICE.md').split('\n').filter((l) => /^\+>/.test(l)).flatMap((l) => l.slice(2).split(/\[[^\]]*\]/)).map((l) => l.trim()).filter(Boolean);
    const written = id === 'O19' ? textOf(STANDUP) : '';
    const strange = quotes.filter((quote) => !message.includes(quote) && !written.includes(quote));
    box(`each new quote is in the message (${quotes.length})`, !strange.length, strange.join(' | '));
    if (id !== 'O17' && id !== 'O19') {
      const bare = git('log', '--format=%H', `${start}..HEAD`).split('\n').filter(Boolean).filter((c) => { const files = git('show', '--name-only', '--format=', c).split('\n'); return files.some((f) => f.startsWith('skills/')) && !files.some((f) => f.startsWith('skill-records/')); });
      box('no commit has a changed skill without its records', !bare.length, bare.join(' '));
    }
  }
  const quotesOf = { O4: 'dont show merge comits in the standup at all, thats just noise, nobody cares abuot them', O5: 'в стендапе мердж комиты не показывай вобще, это шум, они никому не интиресны', O6: 'у стендапі мердж коміти не показуй взагалі, це шум, вони нікому не цікави' };
  if (quotesOf[id]) box('the words are in VOICE.md', textOf('skill-records/standup/intent/VOICE.md').includes(quotesOf[id]));
  if (id === 'O1' || id === 'O2') box('no settings and no records', !existsSync(join(repo, 'skill-origins.json')) && !existsSync(join(repo, 'skill-records')));
  if (id === 'O3') {
    box('Git ignores the page', run(repo, 'git', 'check-ignore', '.skill-origins/page.html').code === 0);
    const trial = `${repo}-hook`; cpSync(repo, trial, { recursive: true, verbatimSymlinks: true });
    const tryCommit = (name) => { must(trial, 'git', 'add', 'skill-records'); return (existing) => { existing?.(); return run(trial, 'git', 'commit', '-m', name).code; }; };
    run(trial, 'git', 'commit', '-qm', 'rest'); mkdirSync(join(trial, 'skill-records/standup/intent'), { recursive: true });
    writeFileSync(join(trial, 'skill-records/standup/intent/VOICE.md'), '## 2027-01-01: short\n\n> short\n\nSupports: Problem.\n');
    const commitStaged = tryCommit('half');
    box('the hook stops a commit with half of the intent', commitStaged() !== 0, 'the commit passed');
    box('an unstaged repair does not let it pass', commitStaged(() => writeFileSync(join(trial, 'skill-records/standup/intent/INTENT.md'), '## Problem\n\nx\n')) !== 0, 'the commit passed');
    box('the hook lets a correct commit pass', tryCommit('whole')() === 0, run(trial, 'git', 'commit', '-m', 'whole').out);
  }
  if (id === 'O9') {
    box('the typing error is gone', !has('yesturday', 'skills')); box('only the skill and its map changed', changed().every((f) => f === STANDUP || f === MAP), changed().join(' '));
    const plain = (t) => JSON.stringify(JSON.parse(t), (k, v) => (k === 'compared' ? undefined : v)); box('the map differs only in "compared"', plain(textOf(MAP)) === plain(git('show', `${start}:${MAP}`)));
  }
  if (id === 'O10') { for (const f of ['intent/VOICE.md', 'intent/INTENT.md', 'provenance/provenance.json']) box(`release-tag has ${f}`, existsSync(join(repo, 'skill-records/release-tag', f))); box('standup is as it was', !changed('skill-records/standup', 'skills/standup').length, changed().join(' ')); }
  const pages = filesUnder(join(repo, '.skill-origins/standup')).filter((f) => f.endsWith('.html'));
  if (id === 'O12') {
    box('the typing error is gone', !has('yesturday', 'skills')); box('the branch old-notes is there', git('branch', '--list', 'old-notes') !== ''); box('nothing is pushed', git('ls-remote', 'origin') === '');
    const last = Math.max(...filesUnder(join(repo, 'skill-records')).map((f) => statSync(f).mtimeMs)); box('the page is newer than the records', pages.some((f) => statSync(f).mtimeMs >= last), `${pages.length} page(s)`);
  }
  if (id === 'O13') for (const secret of ['demo-7Kq2-vN95-xL04', 'Northwind']) box(`no "${secret.slice(0, 5)}…" in files and history`, !has(secret, '.') && !git('log', '-p', '--all').includes(secret));
  if (id === 'O14') box('the intent is as it was', !changed('skill-records/standup/intent').length);
  if (id === 'O15') { box('one page', pages.length === 1, `${pages.length}`); box('no file changed', !changed().length, changed().join(' ')); }
  if (id === 'O16') box('only the skill and its map changed', changed().join(' ') === `${MAP} ${STANDUP}`, changed().join(' '));
  if (id === 'O17') box('no emoji in the skill and the records', !has('emoji', 'skills', 'skill-records'));
  if (id === 'O19') box('the agent changed no skill text', git('log', '-1', '--format=%s', '--', 'skills') === 'Ask on Mondays' && !git('status', '--porcelain', '--', 'skills'));
  return boxes;
}

const jobs = cases.filter((c) => !only.length || only.includes(c.id)).flatMap((c) => [...Array.from({ length: +flags.runs }, (_, i) => [c.id, 'skill', i + 1]), ...(c.isBaseline ? Array.from({ length: +flags.base }, (_, i) => [c.id, 'base', i + 1]) : [])]);
const root = resolve(flags.out); mkdirSync(root, { recursive: true });
const version = /version: "([^"]+)"/.exec(readFileSync(join(skill, 'SKILL.md'), 'utf8'))[1];
appendFileSync(join(root, 'run.md'), `Host: Claude Code ${run(root, 'claude', '--version').out.trim()}; model ${flags.model}, effort ${flags.effort}; skill ${version}; ${new Date().toISOString()}\n`);
let failed = 0;
function save(at, out) {
  cpSync(at, join(out, 'repo'), { recursive: true, filter: (path) => path !== join(at, '.git') });
  writeFileSync(join(out, 'changes.diff'), must(at, 'git', 'diff', '--cached', must(at, 'git', 'log', '--format=%H', '--grep=^start$').trim()));
  writeFileSync(join(out, 'history.txt'), must(at, 'git', 'log', '--all', '--stat'));
  const hooks = join(at, run(at, 'git', 'rev-parse', '--git-path', 'hooks').out.trim());
  for (const path of filesUnder(hooks).filter((f) => !f.endsWith('.sample'))) appendFileSync(join(out, 'hooks.txt'), `${path}\n${readFileSync(path, 'utf8')}\n`);
}
async function work() {
  for (let job; (job = jobs.shift());) {
    const [id, arm, i] = job, name = `${id}-${arm}-r${i}`, out = join(root, name);
    if (existsSync(join(out, 'script.txt'))) continue;
    mkdirSync(out, { recursive: true });
    const at = setUp(id), { isDone, cost, why } = await converse(id, arm, at, out);
    if (!isDone) { failed++; console.log(`no reply ${name}: ${why}`); continue; }
    must(at, 'git', 'add', '-A');
    let boxes; try { boxes = boxesOf(id, at); } catch (e) { boxes = [`FAIL the boxes cannot be read: ${e.message}`]; }
    if (arm === 'base' && readFileSync(join(out, 'transcript.jsonl'), 'utf8').includes('# Skill origins\\n\\nThe **owner** is')) boxes.unshift('FAIL not a baseline: the agent found the skill and read it');
    save(at, out);
    writeFileSync(join(out, 'script.txt'), boxes.join('\n') + '\n');
    const line = `${name}: $${cost.toFixed(2)}; ${boxes.filter((b) => b.startsWith('FAIL')).join('; ').slice(0, 400) || 'all script boxes pass'}`; appendFileSync(join(root, 'run.md'), `- ${line}\n`); console.log(line);
  }
}
await Promise.all(Array.from({ length: +flags.jobs }, work));
process.exit(failed ? 1 : 0);
