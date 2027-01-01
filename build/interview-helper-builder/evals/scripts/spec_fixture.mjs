// What the tests of the scripts share: where the skill is, a small complete spec, and how to start a script in the runtime of the test.
import {spawnSync} from "node:child_process";
import {existsSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import path from "node:path";

const HERE = import.meta.dirname;

function findSkill(folder) {
  const skills = path.join(folder, "skills");
  if (!existsSync(skills)) return findSkill(path.dirname(folder));
  const inPublicOrPrivateLayout = [".", ...readdirSync(skills)].map((bucket) => path.join(skills, bucket, "interview-helper-builder"));
  return inPublicOrPrivateLayout.find((skill) => existsSync(path.join(skill, "SKILL.md")));
}

export const SKILL = findSkill(HERE);
export const SCRIPTS = path.join(SKILL, "scripts");
export const APPROVAL = {by: "Interviewer", at: "2026-10-28T11:55:00+01:00", quote: "Plan approved, generate it."};

export const numbered = (name, count) => Array.from({length: count}, (_, index) => `${name} ${index}`);

export const spec = () => ({
  candidate: "Test Candidate", role: "Platform Engineer", durationMinutes: 20,
  analysisContext: [], outOfScope: ["Motivation"],
  scoreDimensions: [{key: "ownership", label: "Ownership"}],
  sections: [{
    id: "s1", index: "1", title: "Systems", minutes: "20m", meta: "", coach: "",
    questions: [{
      id: "q1", index: "1.1", title: "Ownership", purpose: "Decisions", ask: "Which failure did you resolve?", estimatedMinutes: 10,
      basis: [{text: "Recovery story is missing", source: "CV"}],
      followups: [], positives: numbered("Positive", 8), negatives: numbered("Negative", 6),
    }],
  }],
});

export const firstQuestion = (value) => value.sections[0].questions[0];

export const plain = (value) => JSON.parse(JSON.stringify(value));

export const start = (file, args, options = {}) => spawnSync(process.execPath, [file, ...args.map(String)], {encoding: "utf8", ...options});

export const script = (name, ...args) => start(path.join(SCRIPTS, name), args);

export const pageTest = (name, ...args) => start(path.join(HERE, name), args);

export const launch = (name, args, options) =>
  spawnSync("sh", [path.join(SCRIPTS, "run.sh"), path.join(SCRIPTS, name), ...args.map(String)], {encoding: "utf8", ...options});

export const writeJson = (file, value) => writeFileSync(file, JSON.stringify(value));

export const readPageData = (file) => JSON.parse(readFileSync(file, "utf8").split('id="reviewData">')[1].split("</script>")[0]);

export const scriptOf = (html) => [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(([, code]) => code).join("\n");

export function inFolder(work) {
  const folder = realpathSync(mkdtempSync(path.join(tmpdir(), "interview-helper-")));
  try {
    return work(folder);
  } finally {
    rmSync(folder, {recursive: true, force: true});
  }
}
