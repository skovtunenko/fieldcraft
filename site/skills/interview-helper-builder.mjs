import {esc, icon, raw} from "../exhibits.mjs";

const scale = (label) => `<div class="scale js-only" role="group" aria-label="${esc(label)}" data-one>${[["-", "poor", "Not shown"], ["~", "partial", "Partly"], ["+", "well", "Shown well"]]
  .map(([v, glyph, title]) => `<button type="button" class="scale-btn" data-v="${v}" data-press aria-pressed="false" title="${title}" aria-label="${title}">${icon(glyph)}</button>`).join("")}</div>`;
const positive = (text) => `<div class="signal-row"><span>${esc(text)}</span>${scale(text)}</div>`;
const negative = (text) => `<label class="signal-check"><input type="checkbox"><span>${esc(text)}</span></label>`;
const rating = (id, glyph, label) => `<button type="button" class="rating-btn" data-rating="${id}" data-press aria-pressed="false">${icon(glyph)}${label}</button>`;

export default (skill) => {
  const gates = [
    skill.quote("SKILL.md", "1. Gate: candidate and role"),
    skill.quote("SKILL.md", "2. Gate: prepared questions"),
    skill.quote("SKILL.md", "3. Gate: requirements match"),
    skill.quote("SKILL.md", "5. Gate: visual interview structure"),
  ].map((gate) => { const [, number, name] = /^(\d)\. Gate: (.*)$/.exec(gate); return `<div class="gate"><i>Gate ${number}</i><span>${esc(name[0].toUpperCase() + name.slice(1))}</span></div>`; }).join("");
  return {
    start: "name",
    does: "Builds one offline HTML page for an interview with one candidate, from the role, the CV, and earlier feedback: questions in timed sections, signals to rate, a timer, a scorecard, and a prompt that hands your marks to an assistant. You confirm the candidate, the requirements match, and the plan before the page exists.",
    problem: "A generic question list tests again what the candidate already demonstrated and passes over what they only claimed. During the interview you track the time and your marks by hand.",
    why: "Interview time goes first to requirements that are unknown or in conflict, then to those only claimed. Your marks save in the browser, and the generator refuses a page that drifts from the approved plan.",
    rules: [
      skill.quote("SKILL.md", "Status sets the plan: `demonstrated` → skip, `claimed` → deep-dive, `conflict` → probe, `unknown` → must test."),
      skill.quote("SKILL.md", "Obtain explicit chat approval of the revised plan before enrichment; copying a review prompt never approves it."),
      skill.quote("SKILL.md", "Material about a different candidate, such as another person's brief or plan for the same role, is not evidence for this one."),
    ],
    exhibit: raw(`
<div class="gates" role="img" aria-label="Four gates, then the page">${gates}<div class="gate gate-done"><i>Result</i><span>one HTML file</span></div></div>
<div class="specimen">
  <div class="specimen-head"><div class="q-index">2.1</div><div><div class="q-title">An incident that the candidate owned</div><div class="q-purpose">Requirement R3, status <code>claimed</code>: deep-dive.</div></div></div>
  <div class="ask-box"><div class="ask-label">Ask</div>Tell me about a production incident that you owned from the first alert to the fix.</div>
  <div class="signal-grid">
    <div class="signal-panel positive"><div class="signal-panel-title">Positive signals</div><div class="signal-checks">${positive("Names the first signal and how they confirmed it")}${positive("Keeps the mitigation apart from the fix of the cause")}</div></div>
    <div class="signal-panel negative"><div class="signal-panel-title">Negative signals</div><div class="signal-checks">${negative("Says “we” for each action; their own part stays unclear")}${negative("Nothing changed after the incident: no test, alert, or runbook")}</div></div>
  </div>
  <div class="rating-row js-only" role="group" aria-label="Overall signal" data-one><span class="rating-caption">Overall signal</span>${rating("redflag", "flag", "Red flag")}${rating("concern", "alert", "Concern")}${rating("adequate", "check", "Adequate")}${rating("strong", "star", "Strong")}</div>
</div>`, {files: ["SKILL.md"], partial: "The gate names:", note: "The question card has the controls of the page that the skill builds."}),
  };
};
