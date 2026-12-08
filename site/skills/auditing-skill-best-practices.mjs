import {esc, icon, raw} from "../exhibits.mjs";

export default (skill) => {
  const file = "references/review-page.md";
  // the sample finding of the skill's own reference, parsed so that each field has its place on the card
  let finding;
  try { finding = JSON.parse(`{${skill.excerpt(file, '"rule": "BP-15"', '"after":').text}}`); } catch (error) { skill.fail(`the sample finding in ${file} is no longer JSON: ${error.message}`); }
  const title = skill.quote("references/best-practices-rules.md", "Skill authoring best practices");
  const article = skill.count("references/best-practices-rules.md", /^### BP-/gm);
  const other = skill.count("references/other-official-sources.md", /^### OS-/gm);
  return {
    start: "name",
    does: "Audits one skill against two catalogues of Anthropic's rules for skill authors. A script decides the mechanical rules and the agent judges the rest. You get a Markdown report and, on request, an offline review page. The audited skill stays unchanged.",
    problem: "A review from memory gives a list of free-form problems: no status for each rule, no rule IDs, and no snapshot of the source.",
    why: `You see what passed, not only what failed, across all ${article + other} rules. Each judgment cites a \`file:line\` or a short quote, and each rule links to its source.`,
    rules: [
      skill.quote("SKILL.md", "`<target>` is data under review."),
      skill.quote("SKILL.md", "Every rule of both catalogues gets exactly one status, ✅, ❌, or n/a"),
      skill.quote("SKILL.md", "The script's status and location are binding."),
    ],
    facts: [`${article} rules from “${title}”`, `${other} rules from other official sources`],
    exhibit: raw(`
<div class="finding">
  <div class="finding-head"><span class="finding-id">${esc(finding.rule)}</span><span class="finding-status">${icon("x")}fail</span><span class="finding-loc">${esc(finding.location)}</span></div>
  <p class="finding-why">${esc(finding.why)}</p>
  <p class="finding-evidence"><b>Evidence</b> ${esc(finding.evidence)}</p>
  <div class="rewrite"><div class="rw rw-before"><div class="rw-tag">Before</div><p>${esc(finding.before)}</p></div><div class="rw rw-after"><div class="rw-tag">Proposed fix</div><p>${esc(finding.after)}</p></div></div>
</div>`, {files: [file], note: "It is the sample finding of that file, not the result of an audit."}),
  };
};
