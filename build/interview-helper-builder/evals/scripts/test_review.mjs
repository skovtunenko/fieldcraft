import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, symlinkSync, writeFileSync} from "node:fs";
import path from "node:path";
import {test} from "node:test";
import vm from "node:vm";
import {SCRIPTS, inFolder, launch, numbered, pageTest, plain, readPageData, script, scriptOf, writeJson} from "./spec_fixture.mjs";

const {applyFeedback, approvalErrors, draftItems, fingerprint, ignoreTemporary, main, readFeedback, roundChanges} = await import(path.join(SCRIPTS, "review_plan.mjs"));
const {approvedPlanErrors, validateSpec} = await import(path.join(SCRIPTS, "generate_interview_helper.mjs"));
const {writeText} = await import(path.join(SCRIPTS, "files.mjs"));

const draft = () => ({
  candidate: "Demo Candidate", role: "Architect", durationMinutes: 30,
  analysisContext: ["Preserve this context"], outOfScope: ["Trivia"],
  deepestProbes: ["Runtime ownership"], scoreDimensions: [{key: "depth", label: "Depth"}],
  sections: [
    {id: "s1", title: "Runtime", minutes: "10m", meta: "Keep meta", coach: "Keep cue", requirementIds: ["R1"], questions: [
      {id: "q1", index: "1.1", title: "A real system", ask: "Walk through your system.", purpose: "Ownership", origin: "prepared", estimatedMinutes: 4, custom: {keep: true},
        basis: [{text: "Prepared runtime question", source: "Prepared questions · Q1"}]},
      {id: "q2", index: "1.2", title: "Recovery", ask: "What failed?", origin: "new", basis: [{text: "Only the happy path", source: "Round 1 feedback"}]},
    ]},
    {id: "s2", title: "Judgment", minutes: "20m", meta: "Trade-offs", coach: "Probe alternatives", questions: [
      {id: "q3", index: "2.1", title: "Alternative", ask: "What did you reject?", basis: [{text: "Trade-offs unclear", source: "CV"}]},
    ]},
  ],
});

const emptyFeedback = (spec = draft()) => ({format: "interview-review-v1", base: fingerprint(spec), approved: false});
const apply = (fields, spec = draft()) => plain(applyFeedback(spec, {...emptyFeedback(spec), ...fields}));
const isRefused = (fields, name = JSON.stringify(fields)) => assert.throws(() => apply(fields), {name: "Error"}, name);
const ids = (items) => items.map(({id}) => id);
const sortedKeys = (value) => {
  if (Array.isArray(value)) return value.map(sortedKeys);
  return value && typeof value === "object" ? Object.fromEntries(Object.keys(value).sort().map((key) => [key, sortedKeys(value[key])])) : value;
};
const succeeds = (done) => {
  assert.equal(done.status, 0, done.stdout + done.stderr);
  return done;
};

test("a draft may miss its enrichment, and the final spec may not", () => {
  draftItems(draft());
  assert.deepEqual(approvalErrors(draft()), []);
  assert.throws(() => validateSpec(draft()), /ERROR: /);
  assert.equal(fingerprint(draft()), fingerprint(sortedKeys(draft())));
});

test("a basis names its evidence and source", () => {
  draftItems({...draft(), outOfScope: ["Trivia", {text: "Kubernetes", source: "CV"}]});
  const withBasis = (basis) => {
    const spec = draft();
    spec.sections[0].questions[0].basis = basis;
    return spec;
  };
  for (const bad of [[{text: "No source"}], [{text: "X", source: " "}], "CV"]) assert.throws(() => draftItems(withBasis(bad)), /basis must contain/);
  assert(approvalErrors(withBasis([])).includes("Each included question needs a basis: the evidence behind it and its source."));
  assert.throws(() => draftItems({...draft(), deepestProbes: [{text: "Runtime"}]}), /deepestProbes must be/);
});

test("the list of requirements is validated", () => {
  draftItems({...draft(), requirements: [{id: "R1", text: "Owns runtime"}]});
  for (const bad of [[{id: "R1"}], [{id: "R1", text: " "}], [{id: "R1", text: "A"}, {id: "R1", text: "B"}], [{id: "R1", text: "A", extra: 1}], {R1: "A"}]) {
    assert.throws(() => draftItems({...draft(), requirements: bad}), /requirements must contain/, JSON.stringify(bad));
  }
});

test("edits, moves, exclusions and comments preserve the other data", () => {
  const spec = draft();
  const comments = [{kind: "question", id: "q1", text: "Добавить пример </script>"}];
  const {updated, report} = apply({
    edits: [{kind: "question", id: "q1", field: "ask", value: "Explain your own runtime."}],
    layout: [{id: "s2", questions: ["q1", "q3"]}, {id: "s1", questions: ["q2"]}],
    excluded: ["q2"], comments,
  }, spec);
  assert.deepEqual(ids(updated.sections), ["s2"]);
  const [question] = updated.sections[0].questions;
  assert.equal(question.id, "q1");
  assert.equal(question.index, "1.1");
  assert.equal(question.ask, "Explain your own runtime.");
  assert.deepEqual(question.custom, {keep: true});
  assert.deepEqual(updated.analysisContext, draft().analysisContext);
  assert.deepEqual(report.comments, comments);
  assert(!("comments" in updated));
  assert.deepEqual(spec, draft());
  assert(report.approvalErrors.length);
});

test("bad payloads are rejected and leave the input as it was", () => {
  for (const fields of [
    {base: "stale"}, {approved: "yes"}, {unexpected: true},
    {edits: [{kind: "question", id: "q1", field: "id", value: "q9"}]},
    {edits: [{kind: "question", id: "missing", field: "ask", value: "X"}]},
    {layout: [{id: "s1", questions: ["q1", "q1", "q2"]}, {id: "s2", questions: ["q3"]}]},
    {layout: [{id: "s1", questions: ["q1", "q2"]}]},
    {excluded: ["missing"]}, {excluded: ["q1", "q1"]},
    {comments: [{kind: "question", id: "q9", text: "Fix"}]},
    {edits: [{kind: [], id: "q1", field: "ask", value: "X"}]},
    {edits: [{kind: "constructor", id: "q1", field: "ask", value: "X"}]},
    {edits: [{kind: "question", id: "__proto__", field: "ask", value: "X"}]},
  ]) {
    const spec = draft();
    assert.throws(() => apply(fields, spec), {name: "Error"}, JSON.stringify(fields));
    assert.deepEqual(spec, draft());
  }
});

test("approval is explicit and checked", () => {
  assert.equal(apply({approved: true}).report.approved, true);
  for (const fields of [
    {comments: [{kind: "section", id: "s1", text: "Add a question"}]},
    {edits: [{kind: "section", id: "s1", field: "minutes", value: "5m"}]},
    {excluded: ["q1", "q2", "q3"]},
    {edits: [{kind: "question", id: "q1", field: "ask", value: ""}]},
  ]) isRefused({...fields, approved: true});
});

test("the removal of a section keeps its rescued questions", () => {
  const {updated, report} = apply({excludedSections: ["s1"], layout: [{id: "s1", questions: ["q2"]}, {id: "s2", questions: ["q1", "q3"]}]});
  assert.deepEqual(ids(updated.sections), ["s2"]);
  assert.deepEqual(ids(updated.sections[0].questions), ["q1", "q3"]);
  assert.deepEqual(report.excludedSections, ["s1"]);
  const addition = {id: "review-section-1", title: "New", minutes: ""};
  for (const fields of [{excludedSections: ["missing"]}, {excludedSections: ["s1", "s1"]}, {excludedSections: "s1"}, {addedSections: [addition], excludedSections: [addition.id]}]) isRefused(fields);
});

test("requests about time set the minutes and reach the report", () => {
  const timing = [{kind: "question", id: "q1", minutes: 15}, {kind: "section", id: "s2", minutes: 20}];
  const {updated, report} = apply({timing});
  assert.equal(updated.sections[0].questions[0].estimatedMinutes, 15);
  assert.equal(updated.sections[1].minutes, "20m");
  assert.deepEqual(report.timing, timing);
  for (const bad of [
    [{kind: "question", id: "q9", minutes: 5}], [{kind: "question", id: "q1", minutes: 0}],
    [{kind: "question", id: "q1", minutes: 2.5}], [{kind: "section", id: "s1", minutes: true}],
    [timing[0], timing[0]], [{kind: "question", id: "q1"}], {q1: 5},
  ]) isRefused({timing: bad});
});

test("a drift from the approved plan is listed, and enrichment is not", () => {
  const spec = draft();
  spec.sections[0].questions[1].purpose = "Filled during enrichment";
  for (const question of spec.sections.flatMap((section) => section.questions)) {
    Object.assign(question, {followups: ["Why?"], positives: Array(8).fill("p"), negatives: Array(6).fill("n"), cue: "Timebox it", index: "9.9"});
  }
  assert.deepEqual(approvedPlanErrors(spec, draft()), []);
  const [s1, s2] = spec.sections;
  Object.assign(s1.questions[0], {ask: "Reworded", estimatedMinutes: 6});
  s2.questions.push(...s1.questions.splice(1, 1));
  s1.minutes = "15m";
  assert.deepEqual(approvedPlanErrors(spec, draft()), [
    "section s1: minutes changed", "question q1: ask changed",
    "question q1: estimatedMinutes changed", "question q2: moved s1 -> s2",
  ]);
  const reversed = draft();
  reversed.sections.reverse();
  reversed.sections[0].questions = [{id: "q9", title: "New", ask: "?"}];
  assert.deepEqual(approvedPlanErrors(reversed, draft()), [
    "question q3: missing", "question q9: not in the approved plan",
    "section order changed: approved ['s1', 's2'], spec ['s2', 's1']",
  ]);
  assert.deepEqual(approvedPlanErrors(reversed, {sections: "x"}), ["approved plan is malformed: it needs sections with IDs and question lists"]);
});

test("identities and types are checked before a render", () => {
  for (const mutate of [
    (spec) => { spec.sections[0].questions.push({id: "q3"}); },
    (spec) => { spec.sections[0].title = []; },
    (spec) => { spec.durationMinutes = true; },
    (spec) => { spec.sections[0].questions[0].estimatedMinutes = "4"; },
    (spec) => { spec.candidateFacts = [{text: "A claim", source: ""}]; },
    (spec) => { spec.candidateInsights = ["An unsourced guess"]; },
  ]) {
    const spec = draft();
    mutate(spec);
    assert.throws(() => draftItems(spec), {name: "Error"}, String(mutate));
  }
});

test("added sections keep their identity, scope and questions", () => {
  const addition = {id: "review-section-1", title: "Incident ownership", minutes: ""};
  const request = {addedSections: [addition], comments: [{kind: "section", id: addition.id, text: "Нужен пример восстановления"}]};
  const {updated, report} = apply(request);
  assert.deepEqual(updated.sections.at(-1), {...addition, index: "3", requirementIds: [], questions: []});
  assert.deepEqual(report.comments, request.comments);
  assert(report.approvalErrors.length);
  assert.equal(apply({}, updated).updated.sections.at(-1).id, addition.id);
  const placed = {...request, layout: [{id: addition.id, questions: ["q1"]}, {id: "s2", questions: ["q3"]}, {id: "s1", questions: ["q2"]}]};
  assert.equal(apply(placed).updated.sections[0].questions[0].id, "q1");
  for (const fields of [
    {addedSections: [addition, addition]},
    {addedSections: [{...addition, id: "s1"}]},
    {addedSections: [{...addition, title: " "}]},
    {addedSections: [{...addition, minutes: 5}]},
    {addedSections: [{...addition, questions: []}]},
    {approved: true},
    {layout: [{id: "s1", questions: ["q1", "q2"]}, {id: "s2", questions: ["q3"]}]},
  ]) isRefused({...placed, ...fields});
});

test("added questions are placed by the layout and reported", () => {
  const ask = {id: "review-question-1", text: "Ask about on-call ownership"};
  const layout = [{id: "s1", questions: ["q1", "q2"]}, {id: "s2", questions: [ask.id, "q3"]}];
  const {updated, report} = apply({addedQuestions: [ask], layout});
  assert.deepEqual(updated.sections[1].questions[0], {id: ask.id, origin: "new", title: "", ask: "", index: "2.1"});
  assert.deepEqual(report.addedQuestions, [ask]);
  assert(report.approvalErrors.includes("Each included question needs a title and wording."));
  const emptied = [{id: "s1", questions: []}, {id: "s2", questions: ["q1", "q2", "q3"]}];
  assert.deepEqual(ids(apply({layout: emptied}).updated.sections), ["s2"], "a draft section emptied by moves is dropped");
  isRefused({addedQuestions: [ask]});
  for (const fields of [
    {addedQuestions: [ask, ask]},
    {addedQuestions: [{...ask, id: "q1"}]},
    {addedQuestions: [{...ask, text: 5}]},
    {addedQuestions: [{...ask, section: "s2"}]},
    {approved: true},
    {layout: [{id: "s1", questions: ["q1", "q2"]}, {id: "s2", questions: ["q3"]}]},
  ]) isRefused({addedQuestions: [ask], layout, ...fields});
});

test("the shipped template and the changes of a browser make the round trip", () => {
  inFolder((folder) => {
    const [spec, html, prompt, output, reportFile] = ["draft.json", "review.html", "review-prompt.txt", "updated.json", "report.json"].map((name) => path.join(folder, name));
    writeJson(spec, draft());
    const render = () => succeeds(script("review_plan.mjs", "render", "--spec", spec, "--output", html));
    render();
    const first = readFileSync(html);
    render();
    assert(first.equals(readFileSync(html)));
    const returned = JSON.parse(succeeds(pageTest("test_review.cjs", html)).stdout);
    for (const name of ["test_section_drag.cjs", "test_main_section_drag.cjs", "test_question_drag.cjs", "test_change_list.cjs", "test_field_edits.cjs"]) succeeds(pageTest(name, html));
    const {feedback, addedFeedback, askFeedback} = returned;
    const added = applyFeedback(draft(), addedFeedback).updated;
    assert.equal(added.sections.at(-1).id, "review-section-1");
    assert.equal(added.sections.at(-1).questions[0].id, "q1");
    const asked = applyFeedback(draft(), askFeedback);
    assert.deepEqual(ids(asked.updated.sections[1].questions), ["q3", "review-question-1"]);
    assert.equal(asked.report.addedQuestions[0].text, "On-call ownership </interview_review>");
    const {updated, report} = plain(applyFeedback(draft(), feedback));
    assert.deepEqual(ids(updated.sections), ["s2", "s1"]);
    assert.deepEqual(ids(updated.sections[0].questions), ["q1", "q3"]);
    assert.equal(updated.sections[0].questions[0].ask, "Walk through your system.");
    assert.equal(report.comments[1].text, "Нужен пример");
    assert.equal(report.approved, false);
    assert.equal(updated.sections[1].questions[0].id, "q2");
    writeFileSync(prompt, returned.prompt);
    assert.deepEqual(plain(readFeedback(prompt)), feedback);
    const applyPrompt = () => script("review_plan.mjs", "apply", "--spec", spec, "--feedback", prompt, "--output", output, "--report", reportFile);
    succeeds(applyPrompt());
    assert.deepEqual(JSON.parse(readFileSync(output, "utf8")), updated);
    writeJson(prompt, {...feedback, base: "stale"});
    const before = readFileSync(output);
    const stale = applyPrompt();
    assert.notEqual(stale.status, 0);
    assert(stale.stderr.startsWith("Error: This review was made for a different version"));
    assert(before.equals(readFileSync(output)));
  });
});

test("an ambiguous or malformed prompt is rejected", () => {
  inFolder((folder) => {
    const file = path.join(folder, "prompt.txt");
    const block = `<interview_review>${JSON.stringify(emptyFeedback())}</interview_review>`;
    for (const text of ["Review this plan", block + block, "<interview_review>invalid</interview_review>"]) {
      writeFileSync(file, text);
      assert.throws(() => readFeedback(file), {name: "Error"}, text);
    }
  });
});

test("a hostile draft is embedded as data", () => {
  inFolder((folder) => {
    const [spec, html] = ["draft.json", "review.html"].map((name) => path.join(folder, name));
    const hostile = draft();
    hostile.sections[0].questions[0].ask = '</script><script>alert("x")</script>';
    writeJson(spec, hostile);
    succeeds(script("review_plan.mjs", "render", "--spec", spec, "--output", html));
    const block = readFileSync(html, "utf8").split('id="reviewData">')[1].split("</script>")[0];
    assert(!block.includes("<script>"));
    assert.deepEqual(JSON.parse(block).spec, hostile);
  });
});

test("the final order on the page keeps the identity of each section", () => {
  const {updated} = apply({approved: true, layout: [{id: "s2", questions: ["q3"]}, {id: "s1", questions: ["q2", "q1"]}]});
  for (const question of updated.sections.flatMap((section) => section.questions)) {
    question.purpose ??= "Probe a concrete example";
    Object.assign(question, {followups: [], positives: numbered("Explains observation", 8), negatives: numbered("Cannot explain observation", 6)});
  }
  validateSpec(updated);
  inFolder((folder) => {
    const [spec, approved, html] = ["final.json", "approved.json", "live.html"].map((name) => path.join(folder, name));
    writeJson(spec, updated);
    writeJson(approved, {...updated, approval: {by: "Interviewer", at: "2026-10-28T11:55:00+01:00", quote: "Approved."}});
    succeeds(script("generate_interview_helper.mjs", "--spec", spec, "--approved", approved, "--output", html));
    const nodes = new Map();
    const querySelector = (selector) => {
      if (!nodes.has(selector)) nodes.set(selector, {classList: {toggle() {}}, setAttribute() {}});
      return nodes.get(selector);
    };
    const context = vm.createContext({document: {addEventListener() {}, querySelector}});
    vm.runInContext(scriptOf(readFileSync(html, "utf8")), context);
    vm.runInContext("renderStatic();renderSections();", context);
    assert.match(nodes.get("#sectionsRoot").innerHTML, /id="section-s2"[\s\S]*?class="section-number">1<\/div>/);
    assert.match(nodes.get("#navList").innerHTML, /data-nav="s2"[\s\S]*?1\. Judgment/);
  });
});

test("the changes of a round are compared by ID", () => {
  const current = draft();
  const [s1, s2] = current.sections;
  Object.assign(s1, {title: "Runtime systems", minutes: "10"});
  Object.assign(s1.questions[0], {ask: "Walk through one system.", index: "9.9"});
  current.sections.push({id: "s3", title: "New", minutes: "if time", questions: []});
  s1.questions = [s1.questions[0], s2.questions.pop()];
  const marks = plain(roundChanges(draft(), current));
  assert.deepEqual(marks.sections.s1, ["edited"]);
  assert(!("s2" in marks.sections));
  assert.deepEqual(marks.sections.s3, ["added"]);
  assert.deepEqual(marks.questions.q1, ["edited"]);
  assert.deepEqual(marks.questions.q3, ["moved"]);
  assert.deepEqual(marks.removed, [{kind: "question", title: "Recovery"}]);
  const renumbered = draft();
  renumbered.sections[0].index = "7";
  renumbered.sections[0].questions[0].index = "7.7";
  assert.deepEqual(plain(roundChanges(draft(), renumbered)), {sections: {}, questions: {}, removed: []}, "a new index alone must not mark an item");
  const timeOnly = draft();
  timeOnly.sections[0].minutes = "15m";
  timeOnly.sections[0].questions[0].estimatedMinutes = 8;
  assert.deepEqual(roundChanges(draft(), timeOnly).sections.s1, ["time"]);
  assert.deepEqual(roundChanges(draft(), timeOnly).questions.q1, ["time"]);
});

test("the moves of a round keep the IDs of sections and questions apart", () => {
  const sameId = (id) => {
    const spec = draft();
    spec.sections[0].questions[0].id = id;
    return spec;
  };
  const marksAfter = (previous, change) => {
    const current = plain(previous);
    change(current.sections);
    const {sections, questions} = plain(roundChanges(previous, current));
    return {sections, questions};
  };
  assert.deepEqual(marksAfter(sameId("s1"), (sections) => sections.reverse()), {sections: {s1: ["moved"]}, questions: {}}, "moving a section must not mark a same-ID question");
  assert.deepEqual(marksAfter(sameId("s2"), (sections) => sections[0].questions.reverse()), {sections: {}, questions: {s2: ["moved"]}}, "moving a question must not mark a same-ID section");
  assert.deepEqual(marksAfter(sameId("s2"), (sections) => sections[1].questions.push(sections[0].questions.shift())), {sections: {}, questions: {s2: ["moved"]}}, "real parent changes still need a mark");
});

test("a previous draft never blocks a render", () => {
  inFolder((folder) => {
    const [spec, html, previous] = ["draft.json", "review.html", "prev.json"].map((name) => path.join(folder, name));
    writeJson(spec, draft());
    const renderAfter = (file) => succeeds(script("review_plan.mjs", "render", "--spec", spec, "--previous", file, "--output", html)).stderr;
    assert.match(renderAfter(path.join(folder, "gone.json")), /Previous draft not found/);
    assert(!("changes" in readPageData(html)));
    writeFileSync(previous, "{not json");
    assert.match(renderAfter(previous), /cannot be compared/);
    writeJson(previous, draft());
    assert.match(renderAfter(previous), /identical/);
    const earlier = draft();
    earlier.sections[0].title = "Old title";
    writeJson(previous, earlier);
    renderAfter(previous);
    assert.deepEqual(readPageData(html).changes.sections.s1, ["edited"]);
    assert(readFileSync(html, "utf8").includes("Edited"));
  });
});

const inRepository = (work) => inFolder((folder) => {
  const repository = realpathSync(folder);
  const git = (...args) => spawnSync("git", ["-C", repository, ...args]);
  assert.equal(git("init", "-q").status, 0);
  const output = path.join(repository, "artifacts [custom]");
  const isIgnored = (file) => git("check-ignore", "-q", "--", file).status === 0;
  const run = (...args) => launch("review_plan.mjs", args, {cwd: repository});
  return work({repository, git, output, isIgnored, run, at: (...names) => path.join(output, ...names)});
});

const touch = (file) => {
  mkdirSync(path.dirname(file), {recursive: true});
  writeFileSync(file, "");
};

test("a registration comes before the files, is exact and idempotent, and preserves the rules of the user", () => {
  inRepository(({git, output, isIgnored, run, at}) => {
    mkdirSync(output);
    const ignore = at(".gitignore");
    const rulesWithoutFinalNewline = "# User rules\r\nuser-cache/";
    writeFileSync(ignore, rulesWithoutFinalNewline);
    const files = ["draft.json", "draft-v4.json", "nested [x]/!#draft*?\\.json ", "юзер [a]?.txt", ":(glob)draft.json"].map((name) => at(name));
    const register = () => succeeds(run("ignore", "--output-dir", output, "--", ...files));
    register();
    const first = readFileSync(ignore, "utf8");
    assert(first.startsWith(`${rulesWithoutFinalNewline}\n`));
    assert(files.every((file) => !existsSync(file) && isIgnored(file)));
    register();
    assert.equal(readFileSync(ignore, "utf8"), first);
    files.forEach(touch);
    for (const name of [
      "interview-helper.html", "interview-spec.json", "approved-plan.json", "CV.pdf",
      "feedback.txt", "evidence.json", "requirements.json", "preparation-state.json",
      "unrelated.html", "draft-v5.json", "nested [x]/!#draftZZ\\.json ", "other/draft.json",
    ]) {
      touch(at(name));
      assert(!isIgnored(at(name)), name);
    }
    assert(!isIgnored(ignore));
    assert(isIgnored(at("user-cache/file")));
    const status = git("status", "--porcelain", "--untracked-files=all").stdout.toString();
    assert(status.includes("interview-helper.html") && status.includes(".gitignore"));
  });
});

test("a round trip in a new folder registers all outputs before each write", () => {
  inRepository(({output, isIgnored, run, at}) => {
    const [base, review, feedback, report] = [at("nested", "draft.json"), at("review.html"), at("review-prompt.txt"), at("nested", "report.json")];
    succeeds(run("ignore", "--output-dir", output, "--", base));
    assert(existsSync(at(".gitignore")));
    assert(!existsSync(base));
    mkdirSync(path.dirname(base));
    writeJson(base, draft());
    const original = readFileSync(base, "utf8");
    const invoke = (args, outputs) => {
      const written = [];
      const code = main(args, (file, text) => {
        assert(outputs.every(isIgnored), "All outputs must be ignored before the first write");
        written.push(file);
        writeText(file, text);
      });
      assert.equal(code, 0);
      assert.deepEqual(written, outputs);
    };
    const render = (...previous) => invoke(["render", "--output-dir", output, "--spec", base, ...previous, "--output", review], [review]);
    const applyPrompt = () => invoke(["apply", "--output-dir", output, "--spec", base, "--feedback", feedback, "--output", base, "--report", report], [base, report]);
    render();
    succeeds(run("ignore", "--output-dir", output, "--", feedback));
    writeJson(feedback, {...emptyFeedback(), edits: [{kind: "question", id: "q1", field: "ask", value: "Describe recovery."}]});
    applyPrompt();
    assert.notEqual(readFileSync(base, "utf8"), original);
    render("--previous", review);
    const result = JSON.parse(readFileSync(base, "utf8"));
    assert.equal(result.sections[0].questions[0].ask, "Describe recovery.");
    assert.equal(result.sections[0].questions[0].id, "q1");
    assert.deepEqual(readPageData(review).changes.questions, {q1: ["edited"]});
    assert([base, review, feedback, report].every(isIgnored));
    const contents = () => [at(".gitignore"), base, review, report].map((file) => readFileSync(file, "utf8"));
    const before = contents();
    const stale = run("apply", "--spec", base, "--feedback", feedback, "--output", base, "--report", report);
    assert.notEqual(stale.status, 0);
    assert.match(stale.stderr, /different version/);
    assert.deepEqual(contents(), before);
    writeJson(feedback, {...emptyFeedback(result), edits: [{kind: "section", id: "s1", field: "title", value: "New title"}]});
    applyPrompt();
    render("--previous", review);
    const {changes} = readPageData(review);
    assert.deepEqual(changes.sections, {s1: ["edited"]});
    assert.deepEqual(changes.questions, {}, "Compare to the immediately preceding round");
    assert.equal(contents()[0], before[0]);
    const files = readdirSync(output, {recursive: true, withFileTypes: true}).filter((entry) => entry.isFile()).map((entry) => entry.name);
    assert.deepEqual(files.sort(), [".gitignore", "draft.json", "report.json", "review-prompt.txt", "review.html"]);
  });
});

test("an apply in place still rejects a feedback or a report at the path of another file", () => {
  inRepository(({output, run, at}) => {
    mkdirSync(output);
    const files = [at("draft.json"), at("feedback.txt"), at("report.json")];
    const [base, feedback, report] = files;
    writeJson(base, draft());
    writeJson(feedback, emptyFeedback());
    writeFileSync(report, "original report");
    const contents = () => files.map((file) => readFileSync(file, "utf8"));
    const original = contents();
    for (const [prompt, target, log] of [[base, base, report], [feedback, base, base], [feedback, feedback, report], [feedback, report, report], [feedback, base, feedback]]) {
      const result = run("apply", "--spec", base, "--feedback", prompt, "--output", target, "--report", log);
      assert.notEqual(result.status, 0);
      assert.match(result.stderr, /separate files/);
      assert.deepEqual(contents(), original);
    }
  });
});

test("a tracked temporary file gives a warning and leaves the index as it was", () => {
  inRepository(({output, git, run, at}) => {
    mkdirSync(output);
    const file = at("draft[1].json");
    writeFileSync(file, "original");
    assert.equal(git("add", "--", file).status, 0);
    const index = () => git("ls-files", "--stage", "-z").stdout.toString();
    const before = index();
    assert.match(succeeds(run("ignore", "--output-dir", output, "--", file)).stderr, /already tracked/);
    assert.equal(index(), before);
    assert.equal(readFileSync(file, "utf8"), "original");
  });
});

test("a folder outside a repository needs no .gitignore", () => {
  inFolder((folder) => {
    const output = path.join(folder, "output");
    ignoreTemporary(output, [path.join(output, "draft.json")]);
    assert(!existsSync(path.join(output, ".gitignore")));
    assert(!existsSync(path.join(output, "draft.json")));
  });
});

test("unsafe paths and nested overrides stop before the output", () => {
  inRepository(({repository, output, run, at}) => {
    mkdirSync(output);
    symlinkSync(path.join(repository, "not-there-yet.json"), at("link.json"));
    for (const file of [path.join(repository, "outside.json"), at(".gitignore"), at("bad\nname"), at("link.json"), output]) {
      assert.throws(() => ignoreTemporary(output, [file]), {name: "Error"}, file);
    }
    assert(!existsSync(at(".gitignore")));
    mkdirSync(at("nested"));
    writeFileSync(at("nested", ".gitignore"), "!draft.json\n");
    writeJson(at("base.json"), draft());
    const target = at("nested", "draft.json");
    const result = run("render", "--output-dir", output, "--spec", at("base.json"), "--output", target);
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /does not ignore/);
    assert(!existsSync(target));
  });
});
