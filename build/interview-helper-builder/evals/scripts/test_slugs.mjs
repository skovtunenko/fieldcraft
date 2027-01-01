import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import path from "node:path";
import {test} from "node:test";
import vm from "node:vm";
import {SCRIPTS, SKILL, firstQuestion, numbered, spec} from "./spec_fixture.mjs";

const {rulesForPage, validateSpec} = await import(path.join(SCRIPTS, "generate_interview_helper.mjs"));
const {QUESTION_REF, slug} = await import(path.join(SCRIPTS, "rules.mjs"));

const beforeUnicodeSlugs = (text) => (text || "interview").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "interview";

const ENGLISH = ["Owns the rollback decision", "Names a metric, e.g. p99 < 200ms", "Blames the team; no 'I' statements",
  "Why?", "Uses 3 retries & backoff", "  Leading and trailing  ", "A--B__C", "", "---"];

const KEYS_IN_THE_STORAGE_OF_EXISTING_PAGES = [
  ["Owns the rollback decision", "owns-the-rollback-decision"],
  ["Names a metric, e.g. p99 < 200ms", "names-a-metric-e-g-p99-200ms"],
  ["Blames the team; no 'I' statements", "blames-the-team-no-i-statements"],
  ["Why?", "why"],
  ["Uses 3 retries & backoff", "uses-3-retries-backoff"],
  ["  Leading and trailing  ", "leading-and-trailing"],
  ["A--B__C", "a-b-c"],
  ["", "interview"],
  ["---", "interview"],
  ["Почему так?", "почему-так"],
  ["Что бы вы изменили?", "что-бы-вы-изменили"],
  ["ПОЧЕМУ ТАК", "почему-так"],
  ["caf\u00e9", "caf\u00e9"],
  ["cafe\u0301", "caf\u00e9"],
  ["日本語のテキスト", "日本語のテキスト"],
  ["中文 测试", "中文-测试"],
  ["🔥 only emoji 🔥", "only-emoji"],
  ["🔥", "interview"],
  ["Ünïcödé 123", "ünïcödé-123"],
  ["ǅ", "ǆ"],
  ["İstanbul", "i\u0307stanbul"],
  ["ΟΔΥΣΣΕΥΣ", "οδυσσευς"],
  ["हिन्दी पाठ", "हिन्दी-पाठ"],
  ["x²y", "x²y"],
  ["٣٤٥", "٣٤٥"],
];

const ASKS_AND_THEIR_INDEX = [
  ["How did it end? → 1.1", "1.1"], ["→2.10", "2.10"], ["A → 1.1 then → 2.1", "2.1"], ["Why → 1.1?", "1.1?"], ["→ 1.1  ", "1.1"],
  ["→ 1.1\n", "1.1"], ["→ q one", null], ["No arrow 1.1", null], ["→", null], ["", null],
];

const ruleOfPage = (expression) => vm.runInNewContext(`${rulesForPage()};${expression}`);

const withSignals = (kind, texts) => {
  const value = spec();
  const missing = {followups: 0, positives: 8, negatives: 6}[kind] - texts.length;
  firstQuestion(value)[kind] = [...texts, ...numbered("Other", Math.max(missing, 0))];
  return value;
};

test("keys of plain English match the old expression", () => {
  for (const text of ENGLISH) assert.equal(slug(text), beforeUnicodeSlugs(text), text);
});

test("texts in other scripts get distinct keys", () => {
  assert.notEqual(slug("Почему так?"), slug("Что бы вы изменили?"));
  assert(!["interview", ""].includes(slug("日本語のテキスト")));
});

test("texts of one question that share a key are refused", () => {
  for (const [kind, texts] of Object.entries({
    followups: ["Why?", "Why!"], positives: ["Clear owner", "clear  owner!"], negatives: ["Blames others", "Blames others?"],
  })) {
    assert.throws(() => validateSpec(withSignals(kind, texts)), ({message}) => ["q1", ...texts].every((part) => message.includes(part)), kind);
  }
  validateSpec(withSignals("followups", ["Почему так?", "Что бы вы изменили?"]));
});

test("the storage keys of existing pages stay the same, in the scripts and in a page", () => {
  const inPage = ruleOfPage("slug");
  for (const [text, key] of KEYS_IN_THE_STORAGE_OF_EXISTING_PAGES) {
    assert.equal(slug(text), key, text);
    assert.equal(inPage(text), key, text);
  }
});

test("the scripts and a page read the same question index from an ask", () => {
  const inPage = ruleOfPage("QUESTION_REF");
  for (const [ask, index] of ASKS_AND_THEIR_INDEX) {
    assert.equal(ask.match(QUESTION_REF)?.[1] ?? null, index, ask);
    assert.equal(ask.match(inPage)?.[1] ?? null, index, ask);
  }
});

test("each template takes the shared rules and defines none of them again", () => {
  const names = [...readFileSync(path.join(SCRIPTS, "rules.mjs"), "utf8").matchAll(/^(?:export )?(?:const|function) (\w+)/gm)].map(([, name]) => name);
  assert(names.includes("slug") && names.includes("timeboxMinutes"));
  for (const file of ["interview-helper-template.html", "interview-review-template.html"]) {
    const template = readFileSync(path.join(SKILL, "assets", file), "utf8");
    assert.equal(template.split("__SHARED_RULES__").length, 2, file);
    for (const name of names) assert.doesNotMatch(template, new RegExp(`(?:function|const|let|var) ${name}\\b`), file);
    assert.doesNotMatch(template, /normalize\('NFC'\)|\\d\+\(\?:\\\.\\d\+\)\?|→\\s\*/, file);
  }
});
