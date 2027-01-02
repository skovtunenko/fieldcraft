#!/usr/bin/env node
// Generates a self-contained interview kit HTML from an approved JSON spec. Start it with run.sh; --help lists the flags.
import fs from "node:fs";
import path from "node:path";
import {Stop, exitCodeOf, isStarted, readArguments} from "./command.mjs";
import {formatMinute, isRealDate, localMinute, parseDateTime} from "./datetime.mjs";
import {errorText, isFileError, makeFolder, normal, readText, writeText} from "./files.mjs";
import {byCodePoint, dumps, equal, isObject, isTrue, loads, repr, str} from "./json.mjs";
import {QUESTION_REF, RESERVE_LABEL, sectionMinutes, slug, yearAndMonth} from "./rules.mjs";

const MIN_POSITIVES = 8;
const MIN_NEGATIVES = 6;
const LANGUAGE_TAG = /^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/;
const APPROVED_SECTION_FIELDS = ["title", "minutes"];
const APPROVED_QUESTION_FIELDS = ["title", "ask", "purpose", "estimatedMinutes"];
const PROFILE_LISTS = ["standouts", "inconsistencies", "probes"];
const MAX_PROFILE_ITEMS = 5;
const MAX_TIMELINE = 12;
const TIMELINE_DATE = /^\d{4}(?:-(?:0[1-9]|1[0-2]))?$/;
const CAREER_IDENTITY = ["org", "role", "from", "to", "source", "dateNote"];
const LETTER = "[\\p{L}\\p{N}_]";
const WORD_START = `(?<!${LETTER})`;
const WORD_END = `(?!${LETTER})`;
const NUMBER = String.raw`\p{Nd}[\p{Nd}.,]*\s*`;
const THOUSAND = String.raw`(?:k|(?:т[ыи]с(?:\.|яч${LETTER}*)?))?\s*`;
const CURRENCY = String.raw`(?:usd|eur|cad|pln|gbp|chf|uah|rub|[$€£₽₴]|zł|(?:грн|руб|р)\.?|(?:грив|рубл|дол+ар|злот)${LETTER}*|[еє]вро)\s*`;
const PRICE = String.raw`(?:${NUMBER}${THOUSAND}${CURRENCY}|(?<=[$€£₽₴]\s*)${NUMBER}${THOUSAND})`;
const PER_HOUR = String.raw`(?:(?:\/\s*|per\s+|an?\s+|в\s+)(?:h|hr|hour|час)|(?:\/\s*|на\s+)годину)`;
const COMPENSATION = new RegExp([
  String.raw`${NUMBER}(?:k\s*)?${PER_HOUR}${WORD_END}`,
  String.raw`${PRICE}(?:${PER_HOUR}|в\s+годину|за\s+(?:час|годину)|\/\s*ч)${WORD_END}`,
  String.raw`${NUMBER}(?:тис(?:\.|яч${LETTER}*)?\s*)?(?:uah|₴|грн\.?|грив${LETTER}*)\s*\/\s*год${WORD_END}`,
  String.raw`${WORD_START}(?:salar${LETTER}*|wages?|remuneration|pay\s+(?:band|range|grade)|(?:hourly|daily|day|bill(?:ing)?)\s+rates?`
    + String.raw`|rate\s+card|total\s+comp(?:ensation)?|comp(?:ensation)?\s+(?:package|expectations?|range|band))${WORD_END}`,
  String.raw`зарплат|зар[ао]б[оі]тн${LETTER}*\s+плат|оклад|компенсац(?:ион|ій)н${LETTER}*\s+пакет|(?:почасов|погодинн)${LETTER}*\s+(?:ставк|оплат)|ставк${LETTER}*\s+(?:в\s+час|[нз]а\s+годину)`,
  String.raw`вилк${LETTER}*\s+(?:зарплат|оклад|по\s+позиц[иі]|позиц[иі])`,
].join("|"), "giu");
const REQUIRED_TOP = ["candidate", "role", "durationMinutes", "analysisContext", "outOfScope", "sections", "scoreDimensions"];
const ROOT = path.dirname(import.meta.dirname);
const RULES = path.join(import.meta.dirname, "rules.mjs");

const USAGE = `usage: generate_interview_kit.mjs [-h] --spec SPEC --output OUTPUT
                                  [--template TEMPLATE] --approved APPROVED
                                  [--generated-at GENERATED_AT]`;
const DETAILS = `options:
  -h, --help            show this help message and exit
  --spec SPEC
  --output OUTPUT
  --template TEMPLATE
  --approved APPROVED   approved plan JSON with an approval record; refuse to
                        generate when it is missing or the spec's skeleton
                        drifts from it
  --generated-at GENERATED_AT
                        ISO-8601 datetime with UTC offset to stamp instead of
                        now, for reproducible output`;
const OPTIONS = {"--spec": {required: true}, "--output": {required: true}, "--template": {}, "--approved": {required: true}, "--generated-at": {}};

function fail(message) {
  throw new Stop(1, `ERROR: ${message}`);
}

const has = (holder, key) => isObject(holder) && Object.hasOwn(holder, key);
const get = (holder, key, missing = null) => (has(holder, key) ? holder[key] : missing);
const isText = (value) => typeof value === "string" && Boolean(value.trim());
const isWholeNumber = (value) => Number.isInteger(value) || typeof value === "boolean";
const isListWithout = (value, minimum) => !Array.isArray(value) || value.length < minimum;
const count = (text, part) => text.split(part).length - 1;

export function compensationError(value) {
  const hits = [...new Set([...dumps(value).matchAll(COMPENSATION)].map(([hit]) => hit))].sort(byCodePoint);
  return hits.length ? `remove compensation data (rates, salary, pay ranges): ${hits.join(", ")}` : undefined;
}

export function shortNumber(value) {
  const [digits, exponent] = value.toExponential(5).split("e").map(Number);
  if (!value || (exponent >= -4 && exponent < 6)) return String(Number(value.toPrecision(6)));
  return `${digits}e${exponent < 0 ? "-" : "+"}${String(Math.abs(exponent)).padStart(2, "0")}`;
}

export function untranslatedCyrillic(spec) {
  const contentWithoutCandidateName = {...spec, candidate: null};
  return str(get(spec, "language", "en")).split("-")[0] === "en" && /[\u0400-\u04FF]/.test(dumps(contentWithoutCandidateName));
}

function rejectSlugCollisions(questionId, kind, texts) {
  const seen = new Map();
  for (const text of texts) {
    const key = slug(text);
    if (seen.has(key)) fail(`question ${questionId} has ${kind} that share one state key: ${repr(seen.get(key))} and ${repr(text)}`);
    seen.set(key, text);
  }
}

function validateFollowups(questionId, question) {
  if (!Array.isArray(question.followups)) fail(`question ${questionId} followups must be a list`);
  const pools = {listenFor: question.positives.map(str), warnIf: question.negatives.map(str)};
  const kinds = {listenFor: "positives", warnIf: "negatives"};
  for (const [field, pool] of Object.entries(pools)) rejectSlugCollisions(questionId, kinds[field], pool);
  const paired = {listenFor: new Set(), warnIf: new Set()};
  const texts = question.followups.map((followup) => {
    if (typeof followup === "string") return followup;
    if (!isText(get(followup, "text"))) fail(`question ${questionId} follow-up must be text or an object with non-empty text`);
    const {text} = followup;
    const unknown = Object.keys(followup).filter((key) => !["text", "listenFor", "warnIf"].includes(key)).sort(byCodePoint);
    if (unknown.length) fail(`question ${questionId} follow-up has unknown fields ${repr(unknown)}: ${text}`);
    if (!has(followup, "listenFor") && !has(followup, "warnIf")) fail(`question ${questionId} follow-up object needs listenFor or warnIf: ${text}`);
    for (const [field, pool] of Object.entries(pools).filter(([one]) => has(followup, one))) {
      const value = followup[field];
      if (!pool.includes(value)) fail(`question ${questionId} ${field} is not one of its ${kinds[field]}: ${str(value)}`);
      if (paired[field].has(value)) fail(`question ${questionId} pairs one signal with two follow-ups: ${value}`);
      paired[field].add(value);
    }
    return text;
  });
  rejectSlugCollisions(questionId, "follow-ups", texts);
}

function validateQuestion(question, sectionId, questionIds) {
  for (const key of ["id", "index", "title", "purpose", "ask", "followups", "positives", "negatives"]) {
    if (!has(question, key)) fail(`question in section ${sectionId} missing field: ${key}`);
  }
  const questionId = str(question.id);
  if (questionIds.has(questionId)) fail(`duplicate question id: ${questionId}`);
  questionIds.add(questionId);
  if (!str(question.ask).trim()) fail(`question ${questionId} has an empty ask field`);
  if (isListWithout(question.positives, MIN_POSITIVES)) fail(`question ${questionId} needs at least ${MIN_POSITIVES} positive signals`);
  if (isListWithout(question.negatives, MIN_NEGATIVES)) fail(`question ${questionId} needs at least ${MIN_NEGATIVES} negative signals`);
  validateFollowups(questionId, question);
}

export const NOT_A_TIMEBOX = `Use a positive timebox (e.g. 10m) or '${RESERVE_LABEL}'.`;

function validateSections(spec) {
  const sectionIds = new Set();
  const questionIds = new Set();
  let total = 0;
  for (const section of spec.sections) {
    for (const key of ["id", "title", "minutes", "meta", "coach", "questions"]) {
      if (!has(section, key)) fail(`section missing field: ${key}`);
    }
    const sectionId = str(section.id);
    if (sectionIds.has(sectionId)) fail(`duplicate section id: ${sectionId}`);
    sectionIds.add(sectionId);
    total += sectionMinutes(section.minutes) ?? fail(`section ${sectionId}: ${NOT_A_TIMEBOX}`);
    if (isListWithout(section.questions, 1)) fail(`section ${sectionId} has no questions`);
    for (const question of section.questions) validateQuestion(question, sectionId, questionIds);
  }
  if (Math.abs(total - spec.durationMinutes) > 0.01) {
    fail(`section minutes sum to ${shortNumber(total)}, expected durationMinutes ${str(spec.durationMinutes)}; reserve sections use "${RESERVE_LABEL}"`);
  }
}

function validateScoreDimensions(dimensions) {
  const keys = new Set();
  for (const dimension of dimensions) {
    if (!has(dimension, "key") || !has(dimension, "label")) fail("each score dimension needs key and label");
    const key = str(dimension.key);
    if (keys.has(key)) fail(`duplicate score dimension key: ${key}`);
    keys.add(key);
  }
}

function validateInterviewDate(value) {
  if (value === null) return;
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) fail(`interviewDate must be YYYY-MM-DD, got ${repr(value)}`);
  if (!isRealDate(...value.split("-").map(Number))) fail(`interviewDate is not a real calendar date: ${repr(value)}`);
}

export function validateSpec(spec) {
  for (const key of REQUIRED_TOP) if (!has(spec, key)) fail(`missing required field: ${key}`);
  if (!isText(spec.candidate)) fail("candidate must be a non-empty string");
  if (!isText(spec.role)) fail("role must be a non-empty string");
  if (!isWholeNumber(spec.durationMinutes) || spec.durationMinutes <= 0) fail("durationMinutes must be a positive integer");
  if (isListWithout(spec.sections, 1)) fail("sections must be a non-empty list");
  if (isListWithout(spec.scoreDimensions, 1)) fail("scoreDimensions must be a non-empty list");
  validateSections(spec);
  validateScoreDimensions(spec.scoreDimensions);
  validateInterviewDate(get(spec, "interviewDate"));

  const language = get(spec, "language", "en");
  if (typeof language !== "string" || !LANGUAGE_TAG.test(language)) fail(`language must be a BCP 47 tag such as "en" or "ru", got ${repr(language)}`);
  const instructions = get(spec, "analysisInstructions", []);
  if (!Array.isArray(instructions) || !instructions.every((one) => isText(one) && !one.includes("\n"))) {
    fail("analysisInstructions must be a list of non-empty single-line strings");
  }

  validateRequirementLinks(spec);
  validateBackground(spec);
  validateProfile(get(spec, "candidateProfile"), new Set(spec.sections.flatMap((section) => section.questions.map((question) => str(question.index)))));
  validateCareer(spec);
}

function validateBackground(spec) {
  const isRequired = get(spec, "candidateBackgroundRequired", false);
  if (typeof isRequired !== "boolean") fail("candidateBackgroundRequired must be a boolean");
  const hasContext = ["candidateFacts", "candidateInsights", "candidateCareer"].some((field) => isTrue(get(spec, field)));
  if ((isRequired || hasContext) && !isText(get(get(spec, "candidateProfile"), "portrait"))) {
    fail("professional context requires candidateProfile with a non-empty factual portrait; build Background from the supplied sources before generating");
  }
}

function validateProfileItem(item, key, indices) {
  if (!isText(get(item, "text")) || !isText(get(item, "source"))) fail(`every candidateProfile.${key} entry needs non-empty text and source`);
  if (has(item, "ask") && !isText(item.ask)) fail(`candidateProfile.${key} ask must be a non-empty string when present`);
  const index = QUESTION_REF.exec(get(item, "ask", ""))?.[1];
  if (index && !indices.has(index)) fail(`candidateProfile.${key} ask ends in → ${index}, which is no question index in the spec`);
}

function validateProfile(profile, indices) {
  if (profile === null) return;
  if (!isObject(profile) || typeof get(profile, "portrait", "") !== "string") fail("candidateProfile must be an object whose portrait is a string");
  for (const key of PROFILE_LISTS) {
    const items = get(profile, key, []);
    if (!Array.isArray(items) || items.length > MAX_PROFILE_ITEMS) fail(`candidateProfile.${key} must be a list of at most ${MAX_PROFILE_ITEMS} entries`);
    for (const item of items) validateProfileItem(item, key, indices);
  }
  validateTimeline(get(profile, "timeline", []));
  validateCareerEntries(get(profile, "additionalExperience", []), "candidateProfile.additionalExperience", ["org", "source", "reason"]);
  const isEmpty = [...PROFILE_LISTS, "timeline", "additionalExperience"].every((key) => !isTrue(get(profile, key)));
  if (isEmpty && !isText(get(profile, "portrait"))) fail("candidateProfile is empty; omit the field instead");
}

function endsBeforeItStarts(start, end) {
  const [[startYear, startMonth], [endYear, endMonth]] = [yearAndMonth(start, false), yearAndMonth(end, true)];
  return (endYear - startYear || endMonth - startMonth) < 0;
}

const isTimelineDate = (value) => typeof value === "string" && TIMELINE_DATE.test(value);

function validateCareerEntries(entries, label, required = ["org", "source"]) {
  if (!Array.isArray(entries)) fail(`${label} must be a list`);
  for (const entry of entries) {
    if (!required.every((key) => isText(get(entry, key)))) fail(`every ${label} entry needs non-empty ${required.join(", ")}`);
    for (const key of ["role", "scale", "dateNote"]) {
      if (has(entry, key) && !isText(entry[key])) fail(`${label}.${key} must be a non-empty string when present`);
    }
    for (const key of ["from", "to"]) {
      if (has(entry, key) && !isTimelineDate(entry[key]) && !(key === "to" && entry.to === "now")) {
        fail(`${label}.${key} must be YYYY or YYYY-MM; only to may be now; omit unknown dates`);
      }
    }
    const end = get(entry, "to");
    if (has(entry, "from") && end !== null && end !== "now" && endsBeforeItStarts(entry.from, end)) fail(`${label} ${repr(entry.org)} ends before it starts`);
  }
}

const profileOf = (spec) => get(spec, "candidateProfile") ?? {};
const identityOf = (entry) => JSON.stringify(CAREER_IDENTITY.map((key) => get(entry, key)));

function validateCareer(spec) {
  if (!has(spec, "candidateCareer")) {
    if (["candidateBackgroundRequired", "candidateFacts", "candidateInsights"].some((field) => isTrue(get(spec, field)))) {
      fail("candidateCareer inventory is required for professional context; extract all career entries from the full sources, or use [] when no career entries are supplied");
    }
    return;
  }
  const inventory = spec.candidateCareer;
  validateCareerEntries(inventory, "candidateCareer");
  const timeline = get(profileOf(spec), "timeline", []);
  validateCareerEntries(timeline, "candidateProfile.timeline");
  if (timeline.some((entry) => !has(entry, "to") || has(entry, "dateNote"))) {
    fail("covered timeline entries need explicit source dates, including to; keep unknown or qualified dates in additionalExperience");
  }
  const shown = [...timeline, ...get(profileOf(spec), "additionalExperience", [])];
  const expected = new Set(inventory.map(identityOf));
  const actual = new Set(shown.map(identityOf));
  if (expected.size !== inventory.length || actual.size !== shown.length) {
    fail("career coverage contains duplicate entries; each source career identity must appear exactly once");
  }
  const missing = inventory.filter((entry) => !actual.has(identityOf(entry))).map(({org}) => org);
  const extra = shown.filter((entry) => !expected.has(identityOf(entry))).map(({org}) => org);
  if (missing.length || extra.length) {
    fail(`career coverage mismatch: missing ${repr(missing)}; unexpected or changed ${repr(extra)}; cover every source entry in timeline or sourced additionalExperience with a reason`);
  }
}

export function careerCoverageStatus(spec) {
  if (!has(spec, "candidateCareer")) return "not checked: source inventory absent (legacy spec)";
  const total = spec.candidateCareer.length;
  const [timeline, additional] = ["timeline", "additionalExperience"].map((key) => get(profileOf(spec), key, []).length);
  return `${total}/${total} source entries covered (${timeline} timeline, ${additional} additional); source extraction completeness requires source review`;
}

function validateTimeline(timeline) {
  if (!Array.isArray(timeline) || timeline.length > MAX_TIMELINE) fail(`candidateProfile.timeline must be a list of at most ${MAX_TIMELINE} entries`);
  for (const entry of timeline) {
    if (!isText(get(entry, "org"))) fail("every candidateProfile.timeline entry needs a non-empty org");
    const label = `candidateProfile.timeline ${repr(entry.org)}`;
    const [start, end] = [get(entry, "from"), get(entry, "to", "now")];
    if (!isTimelineDate(start) || (end !== "now" && !isTimelineDate(end))) fail(`${label}: from and to must be YYYY or YYYY-MM; to may be "now"`);
    if (end !== "now" && endsBeforeItStarts(start, end)) fail(`${label} ends before it starts`);
    if (!["job", "parallel"].includes(get(entry, "kind", "job"))) fail(`${label}: kind must be "job" or "parallel"`);
    if (["role", "scale"].some((key) => has(entry, key) && typeof entry[key] !== "string")) fail(`${label}: role and scale must be strings`);
  }
}

function validateRequirementLinks(spec) {
  if (!has(spec, "requirements")) return;
  if (!Array.isArray(spec.requirements)) fail("requirements must be a list");
  const ids = new Set();
  for (const row of spec.requirements) {
    if (!isText(get(row, "id")) || !isText(get(row, "text"))) fail("each requirement needs non-empty id and text strings");
    if (ids.has(row.id)) fail(`duplicate requirement id: ${row.id}`);
    ids.add(row.id);
  }
  const linksOf = (item, label) => {
    const links = get(item, "requirementIds", []);
    if (!Array.isArray(links) || links.some((link) => typeof link !== "string")) fail(`${label}: requirementIds must be a list of strings`);
    if (new Set(links).size !== links.length || links.some((link) => !ids.has(link))) fail(`${label}: duplicate or unknown requirementIds`);
    return links;
  };
  for (const section of spec.sections) {
    const sectionLinks = linksOf(section, `section ${str(section.id)}`);
    for (const question of section.questions) {
      const links = linksOf(question, `question ${str(question.id)}`);
      if (has(section, "requirementIds") && links.some((link) => !sectionLinks.includes(link))) {
        fail(`question ${str(question.id)}: requirementIds must belong to its section`);
      }
    }
  }
}

function indexPlan(plan) {
  const isPlan = Array.isArray(get(plan, "sections")) && plan.sections.every((section) =>
    has(section, "id") && Array.isArray(get(section, "questions")) && section.questions.every((question) => has(question, "id")));
  if (!isPlan) return undefined;
  const sections = new Map(plan.sections.map((section) => [str(section.id), section]));
  const questions = new Map([...sections].flatMap(([sectionId, section]) => section.questions.map((question) => [str(question.id), {sectionId, question}])));
  return {sections, questions};
}

const changedFields = (fields, approved, current) =>
  fields.filter((field) => get(approved, field) !== null && approved[field] !== "" && !equal(approved[field], get(current, field)));

const hasOtherLinks = (approved, current) => has(approved, "requirementIds") && !equal(approved.requirementIds, get(current, "requirementIds"));

export function approvedPlanErrors(spec, approved) {
  const [before, now] = [indexPlan(approved), indexPlan(spec)];
  if (!before || !now) return ["approved plan is malformed: it needs sections with IDs and question lists"];
  const errors = ["candidate", "role", "durationMinutes"].filter((field) => !equal(get(approved, field), spec[field]))
    .map((field) => `${field}: approved ${repr(get(approved, field))}, spec ${repr(spec[field])}`);
  for (const [kind, old, current] of [["section", before.sections, now.sections], ["question", before.questions, now.questions]]) {
    errors.push(...[...old.keys()].filter((key) => !current.has(key)).map((key) => `${kind} ${key}: missing`));
    errors.push(...[...current.keys()].filter((key) => !old.has(key)).map((key) => `${kind} ${key}: not in the approved plan`));
  }
  if (has(approved, "requirements") && !equal(approved.requirements, get(spec, "requirements"))) errors.push("requirements: approved matrix changed");
  const shared = [...before.sections.keys()].filter((id) => now.sections.has(id));
  const order = [...now.sections.keys()].filter((id) => before.sections.has(id));
  if (!equal(shared, order)) errors.push(`section order changed: approved ${repr(shared)}, spec ${repr(order)}`);
  for (const id of shared) {
    const [old, current] = [before.sections.get(id), now.sections.get(id)];
    if (hasOtherLinks(old, current)) errors.push(`section ${id}: requirementIds changed`);
    errors.push(...changedFields(APPROVED_SECTION_FIELDS, old, current).map((field) => `section ${id}: ${field} changed`));
    const stayed = old.questions.map((question) => str(question.id)).filter((key) => now.questions.get(key)?.sectionId === id);
    if (!equal(stayed, current.questions.map((question) => str(question.id)).filter((key) => stayed.includes(key)))) errors.push(`section ${id}: question order changed`);
  }
  for (const [id, old] of before.questions) {
    const current = now.questions.get(id);
    if (!current) continue;
    if (hasOtherLinks(old.question, current.question)) errors.push(`question ${id}: requirementIds changed`);
    if (old.sectionId !== current.sectionId) errors.push(`question ${id}: moved ${old.sectionId} -> ${current.sectionId}`);
    errors.push(...changedFields(APPROVED_QUESTION_FIELDS, old.question, current.question).map((field) => `question ${id}: ${field} changed`));
  }
  return errors;
}

export function approvalErrors(approved) {
  const record = get(approved, "approval");
  if (!isObject(record)) return ["no approval record"];
  const errors = ["by", "at", "quote"].filter((key) => !isText(get(record, key))).map((key) => `approval.${key} must be a non-empty string`);
  return errors.length || parseDateTime(record.at) ? errors : [`approval.at must be an ISO-8601 datetime, got ${repr(record.at)}`];
}

function generationStamp(value) {
  if (value === undefined) return localMinute();
  const moment = parseDateTime(value) ?? fail(`--generated-at must be an ISO-8601 datetime, got ${repr(value)}`);
  if (!moment.offset) fail(`--generated-at needs a UTC offset, e.g. 2026-10-11T14:32:00+02:00, got ${repr(value)}`);
  return formatMinute(moment);
}

function skillVersion(file) {
  const text = readOr(file, (reason) => `cannot read skill version from ${file}: ${reason}`);
  const version = /^metadata:\n(?:[ \t]+.*\n)*?[ \t]+version:[ \t]*"?([^"\s]+)"?/m.exec(text)?.[1];
  return version ?? fail(`${file} has no metadata.version`);
}

export const serializeForScript = (value) =>
  dumps(value, {item: ",", colon: ":"}).replace(/[<>&\u2028\u2029]/g, (character) => `\\u${character.charCodeAt(0).toString(16).padStart(4, "0")}`);

export const rulesForPage = () => readText(RULES).replace(/^export /gm, "").trim();

const reasonFor = (error) => (isFileError(error) ? errorText(error) : error.message);

function readOr(file, describe, read = (text) => text) {
  try {
    return read(readText(file));
  } catch (error) {
    return fail(describe(reasonFor(error)));
  }
}

function buildPage(template, spec, stamp) {
  const markers = {config: "__INTERVIEW_CONFIG_JSON__", stamp: "__GENERATED_AT__", rules: "__SHARED_RULES__"};
  const language = '<html lang="en">';
  for (const marker of Object.values(markers)) if (count(template, marker) !== 1) fail(`template must contain exactly one ${marker} marker`);
  if (count(template, language) !== 1) fail(`template must contain exactly one ${language}`);
  return template
    .replace(language, () => `<html lang="${get(spec, "language", "en")}">`)
    .replace(markers.stamp, () => stamp)
    .replace(markers.rules, rulesForPage)
    .replace(markers.config, () => serializeForScript(spec));
}

function generate(files, generatedAt) {
  if (!fs.existsSync(files.template)) fail(`template not found: ${files.template}`);
  if (!fs.existsSync(files.spec)) fail(`spec not found: ${files.spec}`);
  const spec = readOr(files.spec, (reason) => `invalid JSON spec: ${reason}`, loads);
  if (!isObject(spec)) fail("spec root must be a JSON object");
  validateSpec(spec);
  const approved = readOr(files.approved, (reason) => `cannot read approved plan ${files.approved}: ${reason}`, loads);
  const unapproved = approvalErrors(approved);
  if (unapproved.length) {
    fail(`approved plan lacks evidence of the interviewer's approval; get explicit chat approval, then add approval {by, at, quote} with their words verbatim:\n- ${unapproved.join("\n- ")}`);
  }
  const drift = approvedPlanErrors(spec, approved);
  if (drift.length) fail(`spec drifts from the approved plan; fix the spec, not the approved copy:\n- ${drift.join("\n- ")}`);
  const pay = compensationError([spec, approved]);
  if (pay) fail(pay);
  const stamp = `${generationStamp(generatedAt)} · skill ${skillVersion(path.join(ROOT, "SKILL.md"))}`;
  const html = buildPage(readOr(files.template, (reason) => `cannot read template: ${reason}`), spec, stamp);
  if (untranslatedCyrillic(spec)) {
    fail("generated HTML contains Cyrillic characters outside the candidate name; translate descriptive spec content to English or set the spec language");
  }
  try {
    makeFolder(path.dirname(files.output));
    writeText(files.output, html);
  } catch (error) {
    fail(`cannot write the page: ${reasonFor(error)}`);
  }
  const {by, at, quote} = approved.approval;
  return [
    files.output,
    `Background: ${isTrue(get(spec, "candidateProfile")) ? "present" : "not required"}`,
    `Career coverage: ${careerCoverageStatus(spec)}`,
    `Approved plan: checked; approved by ${by} at ${at}: "${quote}"`,
    "Visible rendering: not checked by generator",
  ];
}

function main(args) {
  const {values} = readArguments(args, {usage: USAGE, details: DETAILS, options: OPTIONS});
  const files = {
    spec: normal(values["--spec"]),
    output: normal(values["--output"]),
    approved: normal(values["--approved"]),
    template: values["--template"] ? normal(values["--template"]) : path.join(ROOT, "assets", "interview-kit-template.html"),
  };
  process.stdout.write(`${generate(files, values["--generated-at"]).join("\n")}\n`);
  return 0;
}

if (isStarted(import.meta, process.argv[1])) process.exitCode = exitCodeOf(() => main(process.argv.slice(2)));
