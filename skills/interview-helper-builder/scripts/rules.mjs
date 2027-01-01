// The rules that the scripts and both pages share. The scripts import this file.
// The generator and the reviewer also put its text into each page, so it imports nothing and uses only what a browser has.

export const RESERVE_LABEL = "if time";
export const REVIEW_FORMAT = "interview-review-v1";
export const QUESTION_REF = /\s*→\s*(\S+)\s*$/;

export function slug(value) {
  return String(value || "interview").toLowerCase().normalize("NFC").replace(/[^\p{L}\p{M}\p{N}]+/gu, "-").replace(/^-|-$/g, "") || "interview";
}

export function timeboxMinutes(value) {
  const match = /^(\d+(?:\.\d+)?)\s*m?$/.exec(String(value ?? "").trim());
  return match ? Number(match[1]) : undefined;
}

export function sectionMinutes(value) {
  if (typeof value !== "string") return undefined;
  if (value.trim() === RESERVE_LABEL) return 0;
  const minutes = timeboxMinutes(value);
  return minutes > 0 && Number.isFinite(minutes) ? minutes : undefined;
}

export function yearAndMonth(value, isEnd) {
  const [year, month] = String(value).split("-").map(Number);
  return [year, month || (isEnd ? 12 : 1)];
}

export function planProblems(plan) {
  const found = new Set();
  const hasDuration = Number.isInteger(plan.durationMinutes);
  let total = 0;
  if (!plan.candidate || !plan.role) found.add("identity");
  if (!hasDuration || plan.durationMinutes <= 0) found.add("duration");
  for (const section of plan.sections) {
    if (!section.title?.trim()) found.add("title");
    if (!section.questions.length) found.add("questions");
    const minutes = sectionMinutes(section.minutes);
    if (minutes === undefined) found.add("timebox");
    total += minutes ?? 0;
    for (const question of section.questions) {
      if (!question.title?.trim() || !question.ask?.trim()) found.add("wording");
      if (!question.basis?.length) found.add("basis");
    }
  }
  if (hasDuration && Math.abs(total - plan.durationMinutes) > 0.01) found.add("total");
  if (!plan.sections.length) found.add("empty");
  return {problems: [...found], total};
}

export function keptSections(sections, {excludedSections, excludedQuestions, mayBeEmpty}) {
  return sections.filter((section) => !excludedSections.has(section.id))
    .map((section) => ({...section, questions: section.questions.filter((question) => !excludedQuestions.has(question.id))}))
    .filter((section) => section.questions.length || mayBeEmpty.has(section.id))
    .map((section, s) => ({...section, index: String(s + 1), questions: section.questions.map((question, q) => ({...question, index: `${s + 1}.${q + 1}`}))}));
}

export function hasOnlyKeys(value, names) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value)
    && Object.keys(value).length === names.length && names.every((name) => Object.hasOwn(value, name));
}

const isNewId = (id, known) => typeof id === "string" && Boolean(id.trim()) && !known.has(id);

export function addedSectionProblem(addition, known) {
  if (!hasOnlyKeys(addition, ["id", "title", "minutes"])) return "invalid added section";
  if (!isNewId(addition.id, known)) return "duplicate or invalid added section ID";
  if (typeof addition.title !== "string" || typeof addition.minutes !== "string" || !addition.title.trim()) return "added section needs a title and text timebox";
  return undefined;
}

export function addedQuestionProblem(ask, known) {
  if (!hasOnlyKeys(ask, ["id", "text"])) return "invalid added question";
  if (!isNewId(ask.id, known)) return "duplicate or invalid added question ID";
  return typeof ask.text === "string" ? undefined : "added question text must be text";
}

const isEachOnce = (ids, known) => ids.length === known.size && new Set(ids).size === known.size;

export function layoutProblem(layout, sections, questions) {
  if (!Array.isArray(layout)) return "layout must be an array";
  for (const row of layout) {
    if (!hasOnlyKeys(row, ["id", "questions"])) return "invalid layout row";
    if (!sections.has(row.id)) return "unknown layout section";
    if (!Array.isArray(row.questions) || !row.questions.every((id) => questions.has(id))) return "unknown layout question";
  }
  if (!isEachOnce(layout.map((row) => row.id), sections)) return "layout must contain every section exactly once";
  if (!isEachOnce(layout.flatMap((row) => row.questions), questions)) return "layout must contain every question exactly once";
  return undefined;
}
