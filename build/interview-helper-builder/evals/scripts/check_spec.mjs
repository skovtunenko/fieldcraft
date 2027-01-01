#!/usr/bin/env node
// Checks an interview spec against the eval cases C11 and C17 (hard failures) and C15 (warnings): check_spec.mjs <spec.json>
import path from "node:path";
import {SCRIPTS} from "./spec_fixture.mjs";

const fromSkill = (name) => import(path.join(SCRIPTS, name));
const {NOT_A_TIMEBOX, shortNumber, untranslatedCyrillic} = await fromSkill("generate_interview_helper.mjs");
const {errorText, isFileError, readText} = await fromSkill("files.mjs");
const {isObject, isTrue, keysOf, loads, repr, str} = await fromSkill("json.mjs");
const {isStarted} = await fromSkill("command.mjs");
const {sectionMinutes} = await fromSkill("rules.mjs");

const SIGNAL_RANGES = {positives: [8, 12], negatives: [6, 10]};
const MAX_WORDS = 12;
const BRIEF_MAX = 4;
const DURATION_TEXT = /(?<![\p{L}\p{N}_])\p{Nd}+\s*-?\s*min(?:ute)?s?(?![\p{L}\p{N}_])/iu;
const CYRILLIC = /[Ѐ-ӿ]/;
const STOPWORDS = new Set([
  "about", "after", "answer", "before", "being", "candidate", "could", "every",
  "their", "there", "these", "those", "which", "while", "would", "whether",
  "should", "other", "where", "without", "within",
]);

function cyrillicPaths(node, place = "$") {
  if (typeof node === "string") return CYRILLIC.test(node) ? [place] : [];
  if (Array.isArray(node)) return node.flatMap((value, index) => cyrillicPaths(value, `${place}[${index}]`));
  if (!isObject(node)) return [];
  const keys = keysOf(node);
  return [
    ...keys.filter((key) => CYRILLIC.test(key)).map((key) => `${place} (key ${repr(key)})`),
    ...keys.flatMap((key) => cyrillicPaths(node[key], `${place}.${key}`)),
  ];
}

const listOr = (value) => (Array.isArray(value) ? value : []);

const wordsOf = (text) => text.match(/\S+/g) ?? [];

const fiveLetterStems = (text) =>
  new Set((text.toLowerCase().match(/[a-z]+/g) ?? []).filter((word) => word.length >= 5 && !STOPWORDS.has(word)).map((word) => word.slice(0, 5)));

const mayJoinTwoClauses = (signal) =>
  [...signal.matchAll(/(?<!,) and /g)].some(({0: and, index}) => wordsOf(signal.slice(index + and.length)).length >= 3 && wordsOf(signal.slice(0, index)).length >= 2);

const sameText = (signal) => wordsOf(str(signal).toUpperCase().toLowerCase()).join(" ").replace(/\.+$/, "");

function checkQuestion(question, sectionId, failures, warnings) {
  const id = str(question.id === undefined ? "?" : question.id);
  const signals = Object.keys(SIGNAL_RANGES).flatMap((kind) => {
    const list = listOr(question[kind]);
    const [least, most] = SIGNAL_RANGES[kind];
    if (list.length < least || list.length > most) failures.push(`${id}: ${list.length} ${kind}, expected ${least}-${most}`);
    return list;
  });
  const seen = new Set();
  for (const signal of signals) {
    if (seen.has(sameText(signal))) failures.push(`${id}: duplicate signal ${repr(signal)}`);
    seen.add(sameText(signal));
    if (wordsOf(str(signal)).length > MAX_WORDS) warnings.push(`${id}: signal over ${MAX_WORDS} words: ${repr(signal)}`);
    if (mayJoinTwoClauses(str(signal))) warnings.push(`${id}: signal may join two clauses with 'and': ${repr(signal)}`);
  }
  const stems = new Set(signals.flatMap((signal) => [...fiveLetterStems(str(signal))]));
  if (![...fiveLetterStems(str(question.purpose ?? ""))].some((stem) => stems.has(stem))) {
    warnings.push(`${id} (section ${sectionId}): no signal shares a distinctive word with its purpose`);
  }
}

export function check(spec) {
  const failures = [];
  const warnings = [];
  if (!isObject(spec)) return [["spec root is not a JSON object"], warnings, 0];
  if (untranslatedCyrillic(spec)) {
    const {candidate, ...rest} = spec;
    failures.push(...cyrillicPaths(rest).map((place) => `Cyrillic text at ${place}`));
  }
  let total = 0;
  let questions = 0;
  const hasSections = Array.isArray(spec.sections) && spec.sections.length > 0;
  if (!hasSections) failures.push("sections missing or empty");
  for (const section of hasSections ? spec.sections : []) {
    const sectionId = str(section.id === undefined ? "?" : section.id);
    const minutes = sectionMinutes(section.minutes);
    if (minutes === undefined) failures.push(`section ${sectionId}: ${NOT_A_TIMEBOX}`);
    total += minutes ?? 0;
    for (const question of listOr(section.questions)) {
      questions += 1;
      checkQuestion(question, sectionId, failures, warnings);
    }
  }
  const brief = listOr(spec.candidateBriefing);
  if (isTrue(spec.candidateBriefing) && !Array.isArray(spec.candidateBriefing)) failures.push("candidateBriefing is not a list");
  if (brief.length > BRIEF_MAX) failures.push(`candidateBriefing has ${brief.length} items, expected at most ${BRIEF_MAX}`);
  for (const item of brief) if (DURATION_TEXT.test(str(item))) failures.push(`candidateBriefing states the duration: ${repr(item)}`);
  const duration = spec.durationMinutes;
  if (typeof duration !== "number") failures.push(`durationMinutes is not a number: ${repr(duration)}`);
  else if (Math.abs(total - duration) > 0.01) failures.push(`section minutes sum to ${shortNumber(total)}, durationMinutes is ${duration}`);
  return [failures, warnings, questions];
}

function main(args) {
  if (args.length !== 1) {
    console.error("usage: check_spec.mjs <spec.json>");
    return 2;
  }
  let spec;
  try {
    spec = loads(readText(args[0]));
  } catch (error) {
    console.log(`FAIL: cannot read spec: ${isFileError(error) ? errorText(error) : error.message}`);
    return 1;
  }
  const [failures, warnings, questions] = check(spec);
  const verdict = failures.length ? "FAIL" : "PASS";
  console.log([
    ...failures.map((failure) => `FAIL: ${failure}`),
    ...warnings.map((warning) => `WARN: ${warning}`),
    `${verdict}: ${questions} questions, ${failures.length} failures, ${warnings.length} warnings`,
  ].join("\n"));
  return failures.length ? 1 : 0;
}

if (isStarted(import.meta, process.argv[1])) process.exitCode = main(process.argv.slice(2));
