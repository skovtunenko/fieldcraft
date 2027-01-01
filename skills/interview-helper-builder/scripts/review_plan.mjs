#!/usr/bin/env node
// Renders an offline draft reviewer or applies its compact feedback. Start it with run.sh; --help lists the commands.
import {spawnSync} from "node:child_process";
import {createHash} from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import {Stop, exitCodeOf, isStarted, readCommand} from "./command.mjs";
import {isFileError, makeFolder, normal, readText, reasonOf, resolved, writeText} from "./files.mjs";
import {NOT_A_TIMEBOX, compensationError, rulesForPage, serializeForScript, shortNumber} from "./generate_interview_helper.mjs";
import {JsonError, clone, dumps, equal, isObject, loads, objectFrom, repr} from "./json.mjs";
import {REVIEW_FORMAT, addedQuestionProblem, addedSectionProblem, hasOnlyKeys, keptSections, layoutProblem, planProblems, timeboxMinutes} from "./rules.mjs";

const FIELDS = {section: ["title", "minutes", "meta", "coach"], question: ["title", "ask", "purpose"]};
const FEEDBACK_FIELDS = ["format", "base", "approved", "edits", "layout", "excluded", "excludedSections", "timing", "comments", "addedSections", "addedQuestions"];
const TEMPLATE = path.join(path.dirname(import.meta.dirname), "assets", "interview-review-template.html");

const OPTIONS_OF_BOTH = {"--spec": {required: true}, "--output": {required: true}, "--output-dir": {}};
const HELP_OF_BOTH = `options:
  -h, --help            show this help message and exit
  --spec SPEC
  --output OUTPUT
  --output-dir OUTPUT_DIR
                        Artifact directory; defaults to the input draft's
                        parent
`;
const COMMAND_LINE = {
  usage: "usage: review_plan.mjs [-h] {render,apply,ignore} ...",
  details: `Render an offline draft reviewer or apply its compact feedback.

positional arguments:
  {render,apply,ignore}
    render              Inject a draft into the bundled offline reviewer
    apply               Apply exported feedback to its exact base draft
    ignore              Register agent-written temporary files before creating
                        them

options:
  -h, --help            show this help message and exit`,
  commands: {
    render: {
      usage: `usage: review_plan.mjs render [-h] --spec SPEC --output OUTPUT
                              [--output-dir OUTPUT_DIR] [--previous PREVIOUS]`,
      details: `${HELP_OF_BOTH}  --previous PREVIOUS   Earlier draft or existing review HTML; may be the same
                        as --output`,
      options: {...OPTIONS_OF_BOTH, "--previous": {}},
    },
    apply: {
      usage: `usage: review_plan.mjs apply [-h] --spec SPEC --output OUTPUT
                             [--output-dir OUTPUT_DIR] --feedback FEEDBACK
                             --report REPORT`,
      details: `${HELP_OF_BOTH}  --feedback FEEDBACK
  --report REPORT`,
      options: {...OPTIONS_OF_BOTH, "--feedback": {required: true}, "--report": {required: true}},
    },
    ignore: {
      usage: "usage: review_plan.mjs ignore [-h] --output-dir OUTPUT_DIR paths [paths ...]",
      details: `positional arguments:
  paths

options:
  -h, --help            show this help message and exit
  --output-dir OUTPUT_DIR`,
      options: {"--output-dir": {required: true}},
      positional: {name: "paths", many: true},
    },
  },
};

class Invalid extends Error {}

function require(condition, message) {
  if (!condition) throw new Invalid(message);
}

const isPresent = (object, field) => Object.hasOwn(object, field);
const listOf = (object, field) => (isPresent(object, field) ? object[field] : []);
const isText = (value) => typeof value === "string" && Boolean(value.trim());
const areTexts = (value) => Array.isArray(value) && value.every((one) => typeof one === "string");
const areSourced = (entries) => Array.isArray(entries) && entries.every((one) => hasOnlyKeys(one, ["text", "source"]) && isText(one.text) && isText(one.source));
const isUnique = (values) => new Set(values).size === values.length;
const idsOf = (items) => items.map((item) => item.id);

function checkItem(kind, item) {
  const name = `${kind} ${item.id}`;
  for (const field of FIELDS[kind]) require(!isPresent(item, field) || typeof item[field] === "string", `${name}: ${field} must be text`);
  require(areSourced(listOf(item, "basis")), `${name}: basis must contain text and source strings`);
  if (kind === "question") {
    require(!isPresent(item, "origin") || ["prepared", "new"].includes(item.origin), `${name}: invalid origin`);
    require(!isPresent(item, "estimatedMinutes") || (typeof item.estimatedMinutes === "number" && item.estimatedMinutes > 0), `${name}: estimatedMinutes must be positive`);
  } else {
    require(!isPresent(item, "requirementIds") || areTexts(item.requirementIds), `${name}: requirementIds must be strings`);
  }
}

function checkHeader(spec) {
  require(isObject(spec), "draft must be an object");
  for (const field of ["candidate", "role"]) require(!isPresent(spec, field) || typeof spec[field] === "string", `${field} must be text`);
  require(!isPresent(spec, "durationMinutes") || (Number.isInteger(spec.durationMinutes) && spec.durationMinutes > 0), "durationMinutes must be a positive integer when present");
  for (const field of ["deepestProbes", "outOfScope"]) {
    const entries = listOf(spec, field);
    require(Array.isArray(entries) && areSourced(entries.filter((entry) => typeof entry !== "string")), `${field} must be an array of text or of text and source entries`);
  }
  for (const field of ["candidateFacts", "candidateInsights"]) require(areSourced(listOf(spec, field)), `${field} must contain text and source strings`);
  const requirements = listOf(spec, "requirements");
  require(
    Array.isArray(requirements) && requirements.every((one) => hasOnlyKeys(one, ["id", "text"]) && isText(one.id) && isText(one.text)) && isUnique(idsOf(requirements)),
    "requirements must contain unique id and text strings",
  );
}

export function draftItems(spec) {
  checkHeader(spec);
  require(Array.isArray(spec.sections) && spec.sections.length > 0, "draft needs sections");
  const items = {section: new Map(), question: new Map()};
  const add = (kind, item) => {
    require(isObject(item), `${kind} must be an object`);
    require(isText(item.id), `${kind} needs a string ID`);
    require(!items[kind].has(item.id), `duplicate ${kind} ID: ${item.id}`);
    checkItem(kind, item);
    items[kind].set(item.id, item);
  };
  for (const section of spec.sections) {
    require(isObject(section), "section must be an object");
    require(Array.isArray(section.questions), "section needs a questions array");
    add("section", section);
    for (const question of section.questions) add("question", question);
  }
  return items;
}

export const fingerprint = (spec) =>
  createHash("sha256").update(dumps(spec, {item: ",", colon: ":", sorted: true, finite: true})).digest("hex");

const longest = (chains) => chains.reduce((best, chain) => (chain.length > best.length ? chain : best), []);

function movedIds(old, current) {
  const common = current.filter((id) => old.includes(id));
  const rank = new Map(old.map((id, index) => [id, index]));
  const chains = [];
  for (const id of common) chains.push([...longest(chains.filter((chain) => rank.get(chain.at(-1)) < rank.get(id))), id]);
  const stayed = new Set(longest(chains));
  return new Set(common.filter((id) => !stayed.has(id)));
}

const MARKED_FIELDS = {section: ["title", "meta", "requirementIds"], question: ["title", "ask", "purpose"]};
const TIME_FIELD = {section: "minutes", question: "estimatedMinutes"};
const comparableTime = (value) => (typeof value === "string" ? timeboxMinutes(value) ?? value : value);
const parentsOf = (spec) => new Map(spec.sections.flatMap((section) => section.questions.map((question) => [question.id, section.id])));

export function roundChanges(previous, current) {
  const [old, now] = [draftItems(previous), draftItems(current)];
  const [oldParents, parents] = [parentsOf(previous), parentsOf(current)];
  const moved = {section: movedIds(idsOf(previous.sections), idsOf(current.sections)), question: new Set()};
  for (const section of current.sections) {
    const before = old.section.get(section.id);
    if (before) for (const id of movedIds(idsOf(before.questions), idsOf(section.questions))) moved.question.add(id);
  }
  const tagsOf = (kind, id, item) => {
    const before = old[kind].get(id);
    if (!before) return ["added"];
    const hits = {
      edited: MARKED_FIELDS[kind].some((field) => !equal(before[field], item[field])),
      time: !equal(comparableTime(before[TIME_FIELD[kind]]), comparableTime(item[TIME_FIELD[kind]])),
      moved: moved[kind].has(id) || (kind === "question" && oldParents.get(id) !== parents.get(id)),
    };
    return Object.keys(hits).filter((tag) => hits[tag]);
  };
  const marksOf = (kind) => objectFrom([...now[kind]].map(([id, item]) => [id, tagsOf(kind, id, item)]).filter(([, tags]) => tags.length));
  const removed = (kind, item) => ({kind, title: item.title ?? ""});
  const gone = previous.sections.filter(({id}) => !now.section.has(id));
  const goneQuestions = previous.sections.filter(({id}) => now.section.has(id)).flatMap(({questions}) => questions).filter(({id}) => !now.question.has(id));
  return {
    sections: marksOf("section"),
    questions: marksOf("question"),
    removed: [...gone.map((item) => removed("section", item)), ...goneQuestions.map((item) => removed("question", item))],
  };
}

const ADVICE_BY_PROBLEM = {
  identity: () => "Candidate and role are required.",
  duration: () => "Confirm a positive duration in minutes.",
  title: () => "Each included section needs a title and a question.",
  questions: () => "Each included section needs a title and a question.",
  timebox: () => NOT_A_TIMEBOX,
  wording: () => "Each included question needs a title and wording.",
  basis: () => "Each included question needs a basis: the evidence behind it and its source.",
  total: (spec, total) => `Timeboxes total ${shortNumber(total)}m; expected ${spec.durationMinutes}m.`,
  empty: () => "Keep at least one question.",
};

export function approvalErrors(spec) {
  const {problems, total} = planProblems(spec);
  return [...new Set(problems.map((problem) => ADVICE_BY_PROBLEM[problem](spec, total)))];
}

function addSections(additions, updated, items) {
  require(Array.isArray(additions), "addedSections must be an array");
  for (const addition of additions) {
    const problem = addedSectionProblem(addition, items.section);
    require(!problem, problem);
    const section = {...addition, requirementIds: [], questions: []};
    items.section.set(section.id, section);
    updated.sections.push(section);
  }
}

function addQuestions(asks, items) {
  require(Array.isArray(asks), "addedQuestions must be an array");
  for (const ask of asks) {
    const problem = addedQuestionProblem(ask, items.question);
    require(!problem, problem);
    items.question.set(ask.id, {id: ask.id, origin: "new", title: "", ask: ""});
  }
}

const targetOf = (items, kind, id) => (["section", "question"].includes(kind) ? items[kind].get(id) : undefined);

function editFields(edits, items) {
  require(Array.isArray(edits), "edits must be an array");
  const seen = new Set();
  for (const edit of edits) {
    require(hasOnlyKeys(edit, ["kind", "id", "field", "value"]), "invalid field edit");
    const {kind, id, field, value} = edit;
    const target = targetOf(items, kind, id);
    require(target, "unknown edit target");
    require(FIELDS[kind].includes(field) && typeof value === "string", "unsupported field edit");
    const signature = JSON.stringify([kind, id, field]);
    require(!seen.has(signature), "duplicate field edit");
    seen.add(signature);
    target[field] = value;
  }
}

function setTimes(timing, items) {
  require(Array.isArray(timing), "timing must be an array");
  const seen = new Set();
  for (const entry of timing) {
    require(hasOnlyKeys(entry, ["kind", "id", "minutes"]), "invalid timing request");
    const {kind, id, minutes} = entry;
    const target = targetOf(items, kind, id);
    require(target, "unknown timing target");
    require(Number.isInteger(minutes) && minutes > 0, "timing minutes must be a positive integer");
    require(!seen.has(target), "duplicate timing request");
    seen.add(target);
    target[TIME_FIELD[kind]] = kind === "question" ? minutes : `${minutes}m`;
  }
}

function placeQuestions(layout, updated, items) {
  const problem = layoutProblem(layout, items.section, items.question);
  require(!problem, problem);
  updated.sections = layout.map((row) => Object.assign(items.section.get(row.id), {questions: row.questions.map((id) => items.question.get(id))}));
}

function checkComments(comments, items) {
  require(Array.isArray(comments), "comments must be an array");
  for (const comment of comments) {
    require(hasOnlyKeys(comment, ["kind", "id", "text"]), "invalid comment");
    require(targetOf(items, comment.kind, comment.id), "unknown comment target");
    require(isText(comment.text), "empty comment");
  }
}

export function applyFeedback(spec, feedback) {
  const draftSections = draftItems(spec).section;
  require(isObject(feedback), "feedback must be an object");
  require(Object.keys(feedback).every((field) => FEEDBACK_FIELDS.includes(field)), "unsupported feedback fields");
  require(feedback.format === REVIEW_FORMAT, "unsupported feedback format");
  require(feedback.base === fingerprint(spec), "feedback belongs to a different draft revision");
  require(typeof feedback.approved === "boolean", "feedback needs an explicit approved boolean");
  const updated = clone(spec);
  const items = draftItems(updated);
  const [additions, asks, edits, timing, excluded, excludedSections, comments] =
    ["addedSections", "addedQuestions", "edits", "timing", "excluded", "excludedSections", "comments"].map((field) => listOf(feedback, field));
  const layout = feedback.layout ?? undefined;

  addSections(additions, updated, items);
  require(!additions.length || !feedback.approved, "new section requests require another review before approval");
  addQuestions(asks, items);
  require(!asks.length || layout !== undefined, "added questions need a layout that places them");
  require(!asks.length || !feedback.approved, "new question requests require another review before approval");
  editFields(edits, items);
  setTimes(timing, items);
  if (layout !== undefined) placeQuestions(layout, updated, items);
  require(Array.isArray(excluded) && excluded.every((id) => items.question.has(id)), "unknown excluded question");
  require(isUnique(excluded), "duplicate exclusion");
  require(Array.isArray(excludedSections) && excludedSections.every((id) => draftSections.has(id)), "unknown or added excluded section");
  require(isUnique(excludedSections), "duplicate section exclusion");
  checkComments(comments, items);

  const emptyInDraft = spec.sections.filter((section) => !section.questions.length);
  updated.sections = keptSections(updated.sections, {
    excludedSections: new Set(excludedSections),
    excludedQuestions: new Set(excluded),
    mayBeEmpty: new Set(idsOf([...additions, ...emptyInDraft])),
  });
  const errors = approvalErrors(updated);
  require(!feedback.approved || (!comments.length && !errors.length), "approval requires resolved comments and a complete, time-balanced plan");
  return {updated, report: {approved: feedback.approved, comments, excluded, excludedSections, timing, addedQuestions: asks, approvalErrors: errors}};
}

function parse(text, file) {
  try {
    return loads(text);
  } catch (error) {
    if (!(error instanceof JsonError)) throw error;
    throw new Invalid(`${file} is not valid JSON (line ${error.line}, column ${error.column})`);
  }
}

const readJson = (file) => parse(readText(file), file);

export function readFeedback(file) {
  const text = readText(file).trim();
  if (text.startsWith("{")) return parse(text, file);
  const blocks = [...text.matchAll(/<interview_review>\s*([\s\S]*?)\s*<\/interview_review>/g)];
  require(blocks.length === 1, "feedback prompt needs exactly one interview_review block");
  return parse(blocks[0][1], file);
}

const ADVICE_BY_FAILED_CHECK = new Map(Object.entries({
  "feedback belongs to a different draft revision": "This review was made for a different version of the plan. "
    + "Open the latest review page, carry your notes over, and copy the review prompt again.",
  "feedback prompt needs exactly one interview_review block": "The pasted text holds no review, or more than one. "
    + "Press Copy review prompt on the review page and paste the whole text once.",
  "unsupported feedback format": "This review comes from an incompatible review page. "
    + "Render the review page again and copy a new review prompt.",
  "approval requires resolved comments and a complete, time-balanced plan": "The plan cannot be approved yet: "
    + "resolve every comment and make the timeboxes add up to the interview length.",
  "keep feedback and report separate from draft/output": "Use separate files for the pasted review prompt "
    + "and the report. The output may update the draft in place.",
  "review HTML must not overwrite the draft": "The review page would overwrite the draft. Choose another --output path.",
  "review template needs one data marker": "The installed review template is damaged. Reinstall the skill.",
}));

function explain(error, stage) {
  if (error.code === "ENOENT") return `File not found: ${error.path}. Check the path and run the command again.`;
  if (isFileError(error)) return `Cannot use ${error.path ?? "a file"}: ${reasonOf(error)}. Check the path and its permissions.`;
  const {message} = error;
  if (ADVICE_BY_FAILED_CHECK.has(message)) return ADVICE_BY_FAILED_CHECK.get(message);
  if (message.includes("is not valid JSON")) return `${message}. Fix the file or create it again.`;
  if (stage === "temporary") return `Cannot prepare temporary files: ${message}`;
  if (stage === "draft") return `The draft cannot be used: ${message}. Fix the draft JSON and run the command again.`;
  return `The review prompt cannot be applied: ${message}. Copy the review prompt again from the latest review page; if it still fails, render the review page again.`;
}

const REVIEW_DATA = /<script\b[^>]*\bid=["']reviewData["'][^>]*>([\s\S]*?)<\/script\s*>/i;

function readPrevious(file) {
  const text = readText(file);
  if (text.trimStart().startsWith("{")) return parse(text, file);
  const embedded = REVIEW_DATA.exec(text);
  require(embedded, "previous review page has no embedded draft");
  return parse(embedded[1], file).spec;
}

function previousChanges(file, spec) {
  const skip = "The review page is built without change marks.";
  try {
    const previous = readPrevious(file);
    if (isObject(previous) && fingerprint(previous) === fingerprint(spec)) {
      return {note: `The previous draft ${file} is identical to this draft, so nothing is marked as changed.`};
    }
    return {changes: roundChanges(previous, spec)};
  } catch (error) {
    if (error.code === "ENOENT") return {note: `Previous draft not found: ${file}. ${skip}`};
    const reason = isFileError(error) || error instanceof TypeError ? "its structure is not a draft" : error.message;
    return {note: `The previous draft ${file} cannot be compared (${reason}). ${skip}`};
  }
}

function git(...args) {
  const done = spawnSync("git", args, {encoding: "buffer"});
  if (done.error) throw done.error;
  return done;
}

function nameInside(root, file) {
  const name = path.relative(root, resolved(file)).split(path.sep).join("/");
  require(name !== ".." && !name.startsWith("../") && !path.isAbsolute(name), `Temporary path ${file} is outside output-dir ${root}.`);
  const isFolder = fs.statSync(file, {throwIfNoEntry: false})?.isDirectory();
  require(name && !isFolder && !name.split("/").some((part) => [".git", ".gitignore"].includes(part)), `Not a temporary file path: ${file}.`);
  require(!/[\n\r\0]/.test(name), `Temporary path contains a line break or NUL: ${file}.`);
  return name;
}

function addRules(ignoreFile, names) {
  const existing = fs.existsSync(ignoreFile) ? fs.readFileSync(ignoreFile, "latin1") : "";
  const lines = new Set(existing.split(/\r\n|\n|\r/));
  const rules = names.map((name) => Buffer.from(`/${name.replace(/[\\*?[\]#! ]/g, "\\$&")}`).toString("latin1"));
  const additions = [...new Set(rules)].filter((rule) => !lines.has(rule));
  if (!additions.length) return;
  fs.appendFileSync(ignoreFile, `${existing && !existing.endsWith("\n") ? "\n" : ""}${additions.join("\n")}\n`, "latin1");
}

export function ignoreTemporary(outputFolder, files) {
  const root = resolved(outputFolder);
  const names = files.map((file) => nameInside(root, file));
  makeFolder(root);
  const repository = git("-C", root, "rev-parse", "--is-inside-work-tree");
  if (repository.status !== 0) {
    const problem = repository.stderr.toString().trim();
    require(problem.toLowerCase().includes("not a git repository"), `Cannot inspect Git repository: ${problem}`);
    return;
  }
  require(repository.stdout.toString().trim() === "true", "output-dir must be a working directory, not Git metadata.");
  const ignoreFile = path.join(root, ".gitignore");
  require(!fs.lstatSync(ignoreFile, {throwIfNoEntry: false})?.isSymbolicLink(), `Local .gitignore must not be a symlink: ${ignoreFile}.`);
  addRules(ignoreFile, names);
  for (const name of names) {
    const search = ["--literal-pathspecs", "-C", root, "ls-files", "--cached", "-z", "--", name];
    const tracked = git(...search);
    require(tracked.status === 0, `Command '${repr(["git", ...search])}' returned non-zero exit status ${tracked.status}.`);
    if (tracked.stdout.length) {
      process.stderr.write(`Warning: temporary file is already tracked by Git: ${path.join(root, name)}. It remains in the index; report this to the interviewer.\n`);
    }
    const ignored = git("-C", root, "check-ignore", "--no-index", "-q", "--", `./${name}`);
    require(ignored.status === 0, `Git does not ignore ${path.join(root, name)}; check nested .gitignore overrides before writing it.`);
  }
}

function buildPage(spec, source, changes) {
  const template = readText(TEMPLATE);
  for (const marker of ["__REVIEW_DATA_JSON__", "__SHARED_RULES__"]) require(template.split(marker).length === 2, "review template needs one data marker");
  const data = {base: fingerprint(spec), spec, source, ...(changes && {changes})};
  return template.replace("__SHARED_RULES__", rulesForPage).replace("__REVIEW_DATA_JSON__", () => serializeForScript(data));
}

const writeJson = (write, file, value) => {
  makeFolder(path.dirname(file));
  write(file, `${dumps(value, {indent: 2, finite: true})}\n`);
};

export function main(args, write = writeText) {
  const {command, values, free} = readCommand(args, COMMAND_LINE);
  const [draft, output, outputFolder, previous, feedback, reportFile] =
    ["--spec", "--output", "--output-dir", "--previous", "--feedback", "--report"].map((name) => (values[name] === undefined ? undefined : normal(values[name])));
  let stage = command === "ignore" ? "temporary" : "draft";
  const prepare = (...files) => {
    stage = "temporary";
    ignoreTemporary(outputFolder ?? path.dirname(draft), files);
  };
  try {
    if (command === "ignore") {
      ignoreTemporary(outputFolder, free.map(normal));
      return 0;
    }
    const spec = readJson(draft);
    draftItems(spec);
    const pay = compensationError(spec);
    require(!pay, pay);
    if (command === "render") {
      require(resolved(output) !== resolved(draft), "review HTML must not overwrite the draft");
      const {changes, note} = previous === undefined ? {} : previousChanges(previous, spec);
      if (note) process.stderr.write(`Note: ${note}\n`);
      const page = buildPage(spec, resolved(draft), changes);
      prepare(output);
      makeFolder(path.dirname(output));
      write(output, page);
    } else {
      const [base, prompt, target, report] = [draft, feedback, output, reportFile].map(resolved);
      require(isUnique([base, prompt, report]) && ![prompt, report].includes(target), "keep feedback and report separate from draft/output");
      stage = "feedback";
      const result = applyFeedback(spec, readFeedback(feedback));
      prepare(output, reportFile);
      writeJson(write, output, result.updated);
      writeJson(write, reportFile, result.report);
    }
    process.stdout.write(`${output}\n`);
    return 0;
  } catch (error) {
    throw new Stop(1, `Error: ${explain(error, stage)}`);
  }
}

if (isStarted(import.meta, process.argv[1])) process.exitCode = exitCodeOf(() => main(process.argv.slice(2)));
