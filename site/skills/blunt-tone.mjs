import {esc, rewrite} from "../exhibits.mjs";

export default (skill) => {
  // the list of forms comes from the skill, so the count cannot go stale
  const forms = skill.excerpt("SKILL.md", "Named forms:", "range, and empty closer.").text
    .replace(/\s+/g, " ").replace(/^Named forms: /, "").replace(/\.$/, "").split(", ").map((form) => form.replace(/^and /, ""));
  const chips = forms.map((form) => `<span class="form${form === "setup-reversal" ? " hit" : ""}">${esc(form)}</span>`).join("");
  return {
    start: "name",
    does: "Rewrites prose so that it is easier to read. Each fact, condition, number, and degree of certainty stays.",
    without: "The prose has filler: “It is worth noting”, “robust and innovative”, a slogan in three beats, the takeaway said twice.",
    rules: [
      skill.quote("SKILL.md", "Rewrite wording and layout while keeping every selected fact."),
      skill.quote("SKILL.md", "Self-audit: ask what still marks the output as machine-generated."),
      skill.quote("SKILL.md", "Emit no em dash and no en dash."),
    ],
    exhibit: rewrite({
      before: "Ten integrations. One click. Everything about our billing changed. Your invoice didn't. Migration runs in the background and finishes within 24 hours.",
      after: "Ten integrations, one click. Our billing changed, but your invoice did not. Migration runs in the background and finishes within 24 hours.",
      extra: `<div class="forms"><div class="forms-title">${forms.length} named forms that it scans for, from <code>SKILL.md</code>. The example above is a setup-reversal.</div>${chips}</div>`,
      note: "The input is a case of the skill's eval set.",
    }),
  };
};
