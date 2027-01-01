import assert from "node:assert/strict";
import path from "node:path";
import {test} from "node:test";
import {SCRIPTS, firstQuestion, spec} from "./spec_fixture.mjs";

const {validateSpec} = await import(path.join(SCRIPTS, "generate_interview_helper.mjs"));

const probeSpec = (...followups) => {
  const value = spec();
  firstQuestion(value).followups = followups;
  return value;
};
const {positives: [positive, otherPositive], negatives: [negative]} = firstQuestion(spec());

test("strings and probe objects are valid", () => {
  validateSpec(probeSpec("Plain follow-up?"));
  validateSpec(probeSpec(
    {text: "Both?", listenFor: positive, warnIf: negative},
    {text: "Positive only?", listenFor: otherPositive},
    "Plain follow-up?",
  ));
});

test("invalid probes fail", () => {
  for (const [message, ...followups] of [
    [/must be text or an object/, 1],
    [/non-empty text/, {text: " ", listenFor: positive}],
    [/needs listenFor or warnIf/, {text: "No pair?"}],
    [/unknown fields/, {text: "Typo?", listenfor: positive}],
    [/listenFor is not one of its positives/, {text: "Wrong pool?", listenFor: negative}],
    [/warnIf is not one of its negatives/, {text: "Wrong pool?", warnIf: positive}],
    [/pairs one signal with two follow-ups/, {text: "A?", listenFor: positive}, {text: "B?", listenFor: positive}],
    [/follow-ups that share one state key/, "Same?", {text: "Same?", warnIf: negative}],
  ]) assert.throws(() => validateSpec(probeSpec(...followups)), message);
});

test("analysis instructions are single lines of text", () => {
  validateSpec({...spec(), analysisInstructions: ["Score against the L1-L5 ladder."]});
  for (const bad of ["one string", [""], ["two\nlines"], [3]]) {
    assert.throws(() => validateSpec({...spec(), analysisInstructions: bad}), /analysisInstructions/, JSON.stringify(bad));
  }
});
