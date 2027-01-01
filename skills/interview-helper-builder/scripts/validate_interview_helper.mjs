#!/usr/bin/env node
// Validates the generated standalone interview helper HTML. Start it with run.sh: validate_interview_helper.mjs <page.html>
import fs from "node:fs";
import vm from "node:vm";
import {Stop, exitCodeOf, isStarted, readArguments} from "./command.mjs";
import {errorText, isFileError, normal, readText} from "./files.mjs";
import {isObject, isTrue, rawDecode} from "./json.mjs";
import {careerCoverageStatus, untranslatedCyrillic, validateSpec} from "./generate_interview_helper.mjs";

const USAGE = "usage: validate_interview_helper.mjs [-h] html";
const DETAILS = `positional arguments:
  html

options:
  -h, --help  show this help message and exit`;
const WORD_START = "(?<![\\p{L}\\p{N}_])";
const CONFIG = new RegExp(`${WORD_START}const CONFIG\\s*=\\s*`, "u");
const REQUIRED = [
  ["localStorage", "LocalStorage persistence is missing"],
  ["Positive signals", "positive signal UI is missing"],
  ["Negative signals", "negative signal UI is missing"],
  ["Done + collapse", "Done + collapse control is missing"],
  ['class="btn small skip-question"', "question Skip control is missing"],
  ['class="btn small skip-section"', "section Skip control is missing"],
  ['id="requirementCoverage"', "role coverage panel is missing"],
  ["function requirementCoverage(", "role coverage calculation is missing"],
  ['id="openReqList"', "Still open requirement list is missing"],
  ['id="paceRail"', "pace rail is missing"],
  ['data-view-btn="noverdict"', "question status filter is missing"],
  ['class="probe-cues"', "follow-up probe cues are missing"],
  ["skipped by interviewer; not assessed by this question", "skipped-question prompt status is missing"],
  ["Expand all sections", "topbar expand-all-sections control is missing"],
  ["Collapse all sections", "topbar collapse-all-sections control is missing"],
  ["Generate analysis prompt", "final prompt generator is missing"],
  ['id="transcriptInput"', "optional transcript field is missing"],
  ["function xml(", "prompt XML escaping is missing"],
  ["function touched(", "touched-question filtering is missing"],
  ["function sectionTouched(", "untouched-section filtering is missing"],
  ["Save HTML With Comments", "save-HTML backup button is missing"],
  ['id="embeddedState"', "embedded-state element is missing"],
  ["function saveHtml(", "save-HTML with embedded notes is missing"],
  ["showSaveFilePicker", "File System Access save path is missing"],
  ["data-scale-key", "follow-up and positive-signal rating scale markup is missing"],
  ['id="previousFeedback"', "previous-interviewer-feedback field is missing"],
  ['id="i-partial"', "rating-scale icons are missing"],
  ["data-reasons-for", "reason-chip markup is missing"],
  ["data-time-key", "mark timestamp markup is missing"],
  ["function stampNow(", "mark timestamping is missing"],
  ["'redflag'", "red-flag overall signal is missing"],
  ["aria-disabled", "Done gating on an overall signal is missing"],
  ['id="flagMoment"', "flag-moment control is missing"],
  ['id="timerEndAt"', "local end-time correction field is missing"],
  ["function setTimerEnd(", "end-time correction handler is missing"],
  ["section-skipped-count", "live section skipped total is missing"],
  [".timer-box.ended", "stopped-timer style is missing"],
  ["function highlightSyntax(", "offline Markdown/XML highlighting is missing"],
  ['id="finalNotesPreview"', "final-notes syntax preview is missing"],
  ['id="previousFeedbackPreview"', "feedback syntax preview is missing"],
  ['id="transcriptInputPreview"', "transcript syntax preview is missing"],
  ['id="promptOutputPreview"', "analysis-prompt syntax preview is missing"],
  ['id="candidateProfile"', "candidate insights block is missing"],
  ['id="prepPeek"', "candidate-background overlay is missing"],
  ['id="openPrep"', "header Background button is missing"],
];
const FORBIDDEN = [
  [String.raw`<script\b[^>]*${WORD_START}src\s*=`, "external script dependency found"],
  [String.raw`<link\b[^>]*${WORD_START}rel\s*=\s*["']?stylesheet`, "external stylesheet dependency found"],
  [String.raw`${WORD_START}fetch\s*\(`, "network fetch call found"],
  ["XMLHttpRequest", "XMLHttpRequest network call found"],
  [String.raw`new\s+WebSocket\s*\(`, "WebSocket network call found"],
  [String.raw`@import\s+url\s*\(`, "CSS import found"],
].map(([pattern, message]) => [new RegExp(pattern, "iu"), message]);
const STAMP = String.raw`Generated \d{4}-\d{2}-\d{2} \d{2}:\d{2} [+-]\d{2}:\d{2}`;
const SCRIPT = /<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi;

function embeddedSpec(text) {
  const start = CONFIG.exec(text);
  if (!start) throw new Error("embedded interview CONFIG is missing");
  const rest = text.slice(start.index + start[0].length);
  const [spec, end] = invalidConfigUnless(() => rawDecode(rest));
  if (!rest.slice(end).trimStart().startsWith(";") || !isObject(spec)) throw new Error("embedded interview CONFIG must be a JSON object followed by a semicolon");
  return spec;
}

function invalidConfigUnless(read) {
  try {
    return read();
  } catch (error) {
    throw new Error(`invalid embedded interview CONFIG: ${error.message}`);
  }
}

export function validateEmbeddedSpec(text) {
  try {
    const spec = embeddedSpec(text);
    validateSpec(spec);
    return untranslatedCyrillic(spec) ? ["Cyrillic text found outside the candidate name; translate English-page descriptive content"] : [];
  } catch (error) {
    return [error.message];
  }
}

function stampProblem(text) {
  if (text.includes("__GENERATED_AT__")) return "generation stamp marker was not replaced";
  if (!new RegExp(STAMP).test(text)) return "generation stamp is missing";
  return new RegExp(`${STAMP} · skill \\d`).test(text) ? undefined : "generation stamp has no skill version; regenerate the page with the current skill";
}

function syntaxProblem(text) {
  const scripts = [...text.matchAll(SCRIPT)].map(([, code]) => code);
  if (!scripts.length) return "embedded JavaScript not found";
  try {
    new vm.Script(scripts.join("\n"), {filename: "embedded.js"});
    return undefined;
  } catch (error) {
    const place = error.stack.split("\n").slice(0, 3).join("\n");
    return `embedded JavaScript failed syntax check: ${place}\n\n${error.name}: ${error.message}`;
  }
}

export function problemsOf(text) {
  return [
    ...validateEmbeddedSpec(text),
    ...REQUIRED.filter(([part]) => !text.includes(part)).map(([, message]) => message),
    !/<html lang="[A-Za-z0-9-]+"/.test(text) && "document language is missing",
    ...FORBIDDEN.filter(([pattern]) => pattern.test(text)).map(([, message]) => message),
    text.includes("__INTERVIEW_CONFIG_JSON__") && "template configuration marker was not replaced",
    stampProblem(text),
    syntaxProblem(text),
  ].filter(Boolean);
}

function report(file) {
  if (!fs.existsSync(file)) throw new Stop(1, `ERROR: file not found: ${file}`);
  const text = textOrStop(file);
  const problems = problemsOf(text);
  if (problems.length) return ["VALIDATION FAILED", ...problems.map((problem) => `- ${problem}`)];
  const spec = embeddedSpec(text);
  return [
    `VALID: ${file}`,
    `Background data: ${isTrue(spec.candidateProfile ?? null) ? "present" : "not required"}`,
    `Career coverage: ${careerCoverageStatus(spec)}`,
    "Static HTML: checked",
    "JavaScript syntax: checked",
    "Approved plan: not checked by HTML validator; use generator --approved",
    "Visible rendering: not checked; requires a browser check",
  ];
}

function textOrStop(file) {
  try {
    return readText(file);
  } catch (error) {
    throw new Stop(1, `ERROR: cannot read ${file}: ${isFileError(error) ? errorText(error) : error.message}`);
  }
}

function main(args) {
  const {free: [file]} = readArguments(args, {usage: USAGE, details: DETAILS, positional: {name: "html"}});
  const lines = report(normal(file));
  process.stdout.write(`${lines.join("\n")}\n`);
  return lines[0].startsWith("VALID:") ? 0 : 1;
}

if (isStarted(import.meta, process.argv[1])) process.exitCode = exitCodeOf(() => main(process.argv.slice(2)));
