import assert from "node:assert/strict";
import {existsSync, readFileSync, rmSync, writeFileSync} from "node:fs";
import path from "node:path";
import {test} from "node:test";
import {APPROVAL, SCRIPTS, firstQuestion, inFolder, pageTest, plain, script, spec, writeJson} from "./spec_fixture.mjs";

const {approvalErrors, approvedPlanErrors, validateSpec} = await import(path.join(SCRIPTS, "generate_interview_helper.mjs"));
const {applyFeedback, fingerprint} = await import(path.join(SCRIPTS, "review_plan.mjs"));
const {validateEmbeddedSpec} = await import(path.join(SCRIPTS, "validate_interview_helper.mjs"));

const cvProfile = () => ({
  portrait: "According to cv.md, a platform engineer who claims ownership of a payment runtime.",
  timeline: [{from: "2020", to: "2023", org: "Example & Co", role: "Engineer", scale: "CV: three services", source: "cv.md"}],
  standouts: [{text: "Claims payment runtime ownership", source: "cv.md"}],
  inconsistencies: [], probes: [],
});

const embed = (value) => `const CONFIG=${JSON.stringify(value)};`;

const succeeds = (done) => {
  assert.equal(done.status, 0, done.stdout + done.stderr);
  return done;
};

test("context requires a portrait even in legacy specs", () => {
  for (const evidence of [
    {candidateBackgroundRequired: true},
    {candidateCareer: [{org: "Example role", source: "CV"}]},
    {candidateFacts: [{text: "Claims service ownership", source: "CV"}]},
    {candidateInsights: [{text: "Interpretation: possible depth", source: "CV"}]},
    {candidateBackgroundRequired: false, candidateFacts: [{text: "Owns services", source: "CV"}]},
  ]) {
    for (const profile of [null, {}, {portrait: " "}, {standouts: [{text: "Owns services", source: "CV"}]}]) {
      const value = {...spec(), ...evidence, candidateProfile: profile};
      const label = JSON.stringify({evidence, profile});
      assert.throws(() => validateSpec(value), /professional context requires candidateProfile/, label);
      assert.match(validateEmbeddedSpec(embed(value))[0], /professional context requires/, label);
    }
  }
});

test("the flag is a boolean", () => {
  for (const flag of ["false", 0, null, []]) {
    assert.throws(() => validateSpec({...spec(), candidateBackgroundRequired: flag}), /must be a boolean/, JSON.stringify(flag));
  }
});

test("background survives the review and preserves the approved plan", () => {
  const draft = {...spec(), candidateBackgroundRequired: true, candidateCareer: cvProfile().timeline, candidateFacts: [{text: "Claims service ownership", source: "CV"}]};
  const approved = plain(draft);
  const enriched = {...draft, candidateProfile: cvProfile()};
  const updated = plain(applyFeedback(enriched, {format: "interview-review-v1", base: fingerprint(enriched), approved: false}).updated);
  assert.equal(updated.candidateBackgroundRequired, true);
  assert.deepEqual(updated.candidateCareer, enriched.candidateCareer);
  assert.deepEqual(updated.candidateProfile, enriched.candidateProfile);
  assert.deepEqual(updated.sections, approved.sections);
  assert.deepEqual(approvedPlanErrors(updated, approved), []);
  for (const [field, value] of [["id", "q2"], ["ask", "Changed?"], ["estimatedMinutes", 15]]) {
    const changed = plain(updated);
    firstQuestion(changed)[field] = value;
    assert(approvedPlanErrors(changed, approved).length, field);
  }
  const changed = plain(updated);
  changed.sections[0].minutes = "25m";
  assert(approvedPlanErrors(changed, approved).length);
  const two = plain(updated);
  two.sections.push({...plain(two.sections[0]), id: "s2", questions: []});
  assert(approvedPlanErrors({...two, sections: [...two.sections].reverse()}, two).length);
  const pair = plain(updated);
  pair.sections[0].questions.push({...plain(firstQuestion(pair)), id: "q2"});
  const reordered = plain(pair);
  reordered.sections[0].questions.reverse();
  assert(approvedPlanErrors(reordered, pair).length);
});

test("the approved copy needs an approval record", () => {
  assert.deepEqual(approvalErrors({...spec(), approval: APPROVAL}), []);
  for (const record of [null, "yes", {}, {...APPROVAL, quote: " "}, {...APPROVAL, by: 1}, {...APPROVAL, at: "today"}, {...APPROVAL, at: "2026-02-30T10:00:00+01:00"}]) {
    assert(approvalErrors({...spec(), approval: record}).length, JSON.stringify(record));
  }
  assert.deepEqual(approvalErrors(spec()), ["no approval record"]);
  inFolder((folder) => {
    const [draft, output] = ["spec.json", "out.html"].map((name) => path.join(folder, name));
    writeJson(draft, spec());
    const unapproved = script("generate_interview_helper.mjs", "--spec", draft, "--approved", draft, "--output", output);
    assert.notEqual(unapproved.status, 0);
    assert.match(unapproved.stderr, /no approval record/);
    assert(!existsSync(output));
    const withoutCopy = script("generate_interview_helper.mjs", "--spec", draft, "--output", output);
    assert.notEqual(withoutCopy.status, 0);
    assert.match(withoutCopy.stderr, /--approved/);
    assert(!existsSync(output));
  });
});

test("the generated data and the executed render of Background", () => {
  const feedback = {
    portrait: "Round 1 feedback (feedback.md) observed clear incident reasoning.",
    probes: [{text: "Ownership remains untested", source: "Round 1 feedback"}],
  };
  const cases = {
    cv: {candidateBackgroundRequired: true, candidateCareer: cvProfile().timeline, candidateProfile: cvProfile()},
    feedback: {candidateBackgroundRequired: true, candidateCareer: [], candidateProfile: feedback},
    none: {candidateBackgroundRequired: false, candidateCareer: []},
  };
  inFolder((folder) => {
    const file = (name) => path.join(folder, name);
    for (const [name, context] of Object.entries(cases)) {
      const value = {...spec(), ...context};
      const output = file(`${name}.html`);
      writeJson(file("spec.json"), value);
      writeJson(file("approved.json"), {...spec(), approval: APPROVAL});
      const generate = () => succeeds(script("generate_interview_helper.mjs", "--spec", file("spec.json"), "--approved", file("approved.json"), "--output", output, "--generated-at", "2026-10-28T12:00:00+01:00"));
      generate();
      const first = readFileSync(output, "utf8");
      generate();
      assert.equal(first, readFileSync(output, "utf8"));
      succeeds(script("validate_interview_helper.mjs", output));
      succeeds(pageTest("test_background.cjs", output, name));
      if (name !== "cv") continue;
      const broken = file("broken.html");
      writeFileSync(broken, first.replace("function renderProfile(){", "function renderProfile(){return;"));
      assert.notEqual(pageTest("test_background.cjs", broken, name).status, 0);
      const {candidateProfile, ...missing} = value;
      const embedded = JSON.stringify(value).replaceAll("&", "\\u0026");
      assert(candidateProfile && first.includes(embedded));
      writeFileSync(broken, first.replace(embedded, () => JSON.stringify(missing)));
      const result = script("validate_interview_helper.mjs", broken);
      assert.notEqual(result.status, 0);
      assert.match(result.stdout, /professional context requires/);
    }
  });
});

test("the career inventory requires full identity coverage", () => {
  const roles = Array.from({length: 7}, (_, index) => ({org: `Employer ${index}`, role: "Engineer", from: String(2000 + index), to: String(2002 + index), source: `cv.md · role ${index}`}));
  const value = {...spec(), candidateBackgroundRequired: true, candidateCareer: roles, candidateProfile: {portrait: "According to cv.md, seven professional positions.", timeline: plain(roles)}};
  const withTimeline = (timeline) => ({...value, candidateProfile: {...value.candidateProfile, timeline: plain(timeline)}});
  validateSpec(value);
  inFolder((folder) => {
    const [draft, approved, output] = ["spec.json", "approved.json", "seven.html"].map((name) => path.join(folder, name));
    writeJson(draft, value);
    writeJson(approved, {...value, approval: APPROVAL});
    const generate = () => script("generate_interview_helper.mjs", "--spec", draft, "--approved", approved, "--output", output);
    const {stdout} = succeeds(generate());
    assert.match(stdout, /Career coverage: 7\/7 source entries covered/);
    assert.match(stdout, /Approved plan: checked/);
    succeeds(pageTest("test_background.cjs", output, "seven"));
    writeJson(draft, withTimeline(roles.slice(0, 2)));
    rmSync(output);
    const refused = generate();
    assert.notEqual(refused.status, 0);
    assert(!existsSync(output));
    assert.match(refused.stderr, /career coverage mismatch/);
  });
  for (const variant of [roles.slice(0, 2), [...roles.slice(0, 6), roles[0]]]) {
    assert.throws(() => validateSpec(withTimeline(variant)), /career coverage/);
    assert(validateEmbeddedSpec(embed(withTimeline(variant))).length);
  }
  for (const field of ["org", "role", "from", "to", "source"]) {
    const changed = withTimeline(roles);
    changed.candidateProfile.timeline[0][field] = ["from", "to"].includes(field) ? "2001" : "Changed";
    assert.throws(() => validateSpec(changed), /career coverage mismatch/, field);
  }
  const {candidateCareer, ...withoutInventory} = value;
  assert(candidateCareer);
  assert.throws(() => validateSpec(withoutInventory), /candidateCareer inventory is required/);
  for (const invalid of [null, {}, "summary", [null]]) {
    assert.throws(() => validateSpec({...value, candidateCareer: invalid}), /^Error: ERROR: /, JSON.stringify(invalid));
  }
});

test("overflow and unknown dates stay visible", () => {
  const roles = Array.from({length: 13}, (_, index) => ({org: `Employer ${index}`, role: "Engineer", from: String(2000 + index), to: String(2001 + index), source: "cv.md"}));
  const unknown = {org: "Independent <lab>", role: "Maintainer", dateNote: "Around 1999; end date not supplied", source: "cv.md"};
  const value = {
    ...spec(), candidateBackgroundRequired: true, candidateCareer: [...roles, unknown],
    candidateProfile: {
      portrait: "According to cv.md, thirteen positions and a lab.",
      timeline: plain(roles.slice(0, 12)),
      additionalExperience: [{...roles[12], reason: "Timeline limited to 12 entries"}, {...unknown, reason: "Exact career dates unavailable"}],
    },
  };
  validateSpec(value);
  for (const [list, field] of [["timeline", "to"], ["additionalExperience", "reason"]]) {
    const broken = plain(value);
    delete broken.candidateProfile[list][0][field];
    assert.throws(() => validateSpec(broken), /^Error: ERROR: /, field);
  }
  inFolder((folder) => {
    const [draft, approved, output] = ["spec.json", "approved.json", "overflow.html"].map((name) => path.join(folder, name));
    writeJson(draft, value);
    writeJson(approved, {...value, approval: APPROVAL});
    succeeds(script("generate_interview_helper.mjs", "--spec", draft, "--approved", approved, "--output", output));
    succeeds(pageTest("test_background.cjs", output, "overflow"));
  });
});
