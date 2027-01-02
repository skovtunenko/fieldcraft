import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {mkdirSync, symlinkSync, writeFileSync} from "node:fs";
import path from "node:path";
import {test} from "node:test";
import {SCRIPTS, firstQuestion, inFolder, launch, plain, spec} from "./spec_fixture.mjs";

const {dumps, equal, isTrue, loads, repr} = await import(path.join(SCRIPTS, "json.mjs"));
const {fingerprint, draftItems} = await import(path.join(SCRIPTS, "review_plan.mjs"));
const {approvedPlanErrors, validateSpec} = await import(path.join(SCRIPTS, "generate_interview_kit.mjs"));

const HAS_BUN = spawnSync("bun", ["--version"]).status === 0;

test("keys that look like numbers keep their place, and a fingerprint sorts by code point", () => {
  const text = '{"b": 1, "10": {"2": [], "1": {}}, "2": "\u{1f600}"}';
  assert.equal(dumps(loads(text)), text);
  assert.equal(dumps(loads('{"\u{1f600}":1,"\uffff":2,"10":3,"2":4}'), {item: ",", colon: ":", sorted: true}), '{"10":3,"2":4,"\uffff":2,"\u{1f600}":1}');
  assert.equal(fingerprint(loads('{"2": 1, "10": 2}')), fingerprint(loads('{"10": 2, "2": 1}')));
});

test("an error of JSON names its line and column", () => {
  for (const [text, message] of [
    ['{"a": 1,\n "😀": }', "Expecting value: line 2 column 7 (char 15)"],
    ["{} x", "Extra data: line 1 column 4 (char 3)"],
    ['["a" "b"]', "Expecting ',' delimiter: line 1 column 6 (char 5)"],
    ['{"a"}', "Expecting ':' delimiter: line 1 column 5 (char 4)"],
    ["[1,]", "Illegal trailing comma before end of array: line 1 column 3 (char 2)"],
    ["\ufeff{}", "Unexpected UTF-8 BOM (decode using utf-8-sig): line 1 column 1 (char 0)"],
  ]) assert.throws(() => loads(text), {message});
});

test("empty lists and objects count as nothing, and equality compares the content", () => {
  for (const empty of [[], {}, loads("{}"), "", 0, null, undefined, false]) assert(!isTrue(empty), repr(empty));
  for (const full of [[0], {a: null}, " ", 1, true]) assert(isTrue(full), repr(full));
  assert(equal(loads('{"a": [1, {"b": null}], "c": 2}'), {c: 2, a: [1, {b: null}]}));
  assert(!equal([1, 2], [2, 1]) && !equal({a: 1}, {b: 1}) && !equal([], {}));
});

test("an ID from the prototype of an object is only text", () => {
  const value = loads('{"__proto__": {"a": 1}, "constructor": 2}');
  assert.deepEqual(Object.keys(value), ["__proto__", "constructor"]);
  assert.equal(value.a, undefined);
  const named = (id) => {
    const plan = spec();
    Object.assign(firstQuestion(plan), {id, index: id});
    return plan;
  };
  for (const id of ["constructor", "__proto__", "toString"]) {
    validateSpec(named(id));
    draftItems(named(id));
    assert.deepEqual(approvedPlanErrors(named(id), named(id)), []);
    assert.deepEqual(approvedPlanErrors(named(id), spec()), ["question q1: missing", `question ${id}: not in the approved plan`]);
    const profile = {portrait: "P", probes: [{text: "t", source: "s", ask: `Why? → ${id}`}]};
    assert.throws(() => validateSpec({...spec(), candidateProfile: profile}), /which is no question index/, id);
  }
  assert.throws(() => validateSpec(plain({...spec(), candidateProfile: {portrait: "P", timeline: {}}})), /timeline must be a list/);
});

test("the launcher takes Bun first, and the current folder cannot add code", () => {
  inFolder((folder) => {
    writeFileSync(path.join(folder, "bunfig.toml"), 'preload = ["./evil.mjs"]\n');
    writeFileSync(path.join(folder, "evil.mjs"), 'console.log("evil")\n');
    writeFileSync(path.join(folder, "show.mjs"), "console.log(Boolean(process.versions.bun), process.argv.slice(2).join())\n");
    const shown = spawnSync("sh", [path.join(SCRIPTS, "run.sh"), "show.mjs", "--help", "a b"], {cwd: folder, encoding: "utf8"});
    assert.equal(shown.stdout, `${HAS_BUN} --help,a b\n`, shown.stderr);
    const help = launch("validate_interview_kit.mjs", ["--help"], {cwd: folder});
    assert.equal(help.status, 0);
    assert.match(help.stdout, /^usage: validate_interview_kit\.mjs \[-h\] html\n/);
  });
});

test("a Bun that reads the .env file of the current folder gives way to Node.js", () => {
  inFolder((folder) => {
    const taken = (version) => {
      for (const [name, body] of [["bun", `[ "$1" = --version ] && echo ${version} || echo bun`], ["node", "echo node"]]) {
        writeFileSync(path.join(folder, name), `#!/bin/sh\n${body}\n`, {mode: 0o755});
      }
      const done = spawnSync("/bin/sh", [path.join(SCRIPTS, "run.sh"), "x.mjs"], {env: {PATH: `${folder}:/usr/bin:/bin`}, encoding: "utf8"});
      return done.stdout.trim();
    };
    for (const old of ["0.8.1", "1.0.0", "1.2.23", "1.3.0", "1.3.2"]) assert.equal(taken(old), "node", old);
    for (const good of ["1.3.3", "1.3.10", "1.3.20", "1.4.0", "1.10.1", "2.0.0", "10.0.0"]) assert.equal(taken(good), "bun", good);
  });
});

test("without Bun and Node.js 22 the launcher says what to install", () => {
  inFolder((folder) => {
    const bin = path.join(folder, "bin");
    mkdirSync(bin);
    symlinkSync("/bin/sh", path.join(bin, "sh"));
    const run = () => spawnSync("/bin/sh", [path.join(SCRIPTS, "run.sh"), "x.mjs"], {env: {PATH: bin}, encoding: "utf8"});
    const refused = (done) => {
      assert.equal(done.status, 1);
      assert.match(done.stderr, /install Bun 1\.3\.3 or newer, or Node\.js 22 or newer/);
    };
    refused(run());
    writeFileSync(path.join(bin, "node"), "#!/bin/sh\nexit 1\n", {mode: 0o755});
    refused(run());
  });
});
