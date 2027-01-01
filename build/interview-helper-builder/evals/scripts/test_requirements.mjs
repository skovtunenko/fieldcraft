import assert from "node:assert/strict";
import path from "node:path";
import {test} from "node:test";
import {SCRIPTS, firstQuestion, spec} from "./spec_fixture.mjs";

const {approvedPlanErrors, validateSpec} = await import(path.join(SCRIPTS, "generate_interview_helper.mjs"));

const mappedSpec = () => {
  const value = spec();
  value.requirements = [{id: "R1", text: "Ownership"}, {id: "R2", text: "Runtime"}];
  value.sections[0].requirementIds = ["R1"];
  firstQuestion(value).requirementIds = ["R1"];
  return value;
};

test("legacy and explicit maps are valid", () => {
  validateSpec(spec());
  validateSpec(mappedSpec());
  const legacy = mappedSpec();
  delete firstQuestion(legacy).requirementIds;
  validateSpec(legacy);
});

test("an invalid catalogue fails", () => {
  for (const rows of [null, {}, [{id: "R1"}], [{id: " ", text: "x"}], [{id: "R1", text: "x"}, {id: "R1", text: "y"}]]) {
    assert.throws(() => validateSpec({...mappedSpec(), requirements: rows}), /requirement/, JSON.stringify(rows));
  }
});

test("unknown, duplicate and out-of-section links fail", () => {
  for (const targetOf of [(value) => value.sections[0], firstQuestion]) {
    for (const links of ["R1", [1], ["missing"], ["constructor"], ["R1", "R1"]]) {
      const value = mappedSpec();
      targetOf(value).requirementIds = links;
      assert.throws(() => validateSpec(value), /requirementIds/, JSON.stringify(links));
    }
  }
  const value = mappedSpec();
  firstQuestion(value).requirementIds = ["R2"];
  assert.throws(() => validateSpec(value), /must belong to its section/);
});

test("the approved matrix and links cannot drift", () => {
  const approved = mappedSpec();
  assert.deepEqual(approvedPlanErrors(approved, mappedSpec()), []);
  for (const mutate of [
    (value) => { value.requirements[0].text = "Changed"; },
    (value) => { value.sections[0].requirementIds = ["R1", "R2"]; },
    (value) => { firstQuestion(value).requirementIds = []; },
  ]) {
    const value = mappedSpec();
    mutate(value);
    assert(approvedPlanErrors(value, approved).length);
  }
  const draft = mappedSpec();
  delete firstQuestion(draft).requirementIds;
  assert.deepEqual(approvedPlanErrors(approved, draft), []);
});
