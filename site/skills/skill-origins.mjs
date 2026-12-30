import {esc, inline, raw} from "../exhibits.mjs";

const origin = (label, html) => `<p class="finding-evidence"><b>${label}</b> ${html}</p>`;
const part = ({title, rule, origins}) => `<div class="finding">
<div class="finding-head"><span class="finding-id">${esc(title)}</span></div>
<p class="finding-why">${inline(rule)}</p>
${origins.join("\n")}
</div>`;

export default (skill) => {
  const map = (text) => skill.quote("references/map.md", text);
  const yourWords = (text) => origin("Your words", `<q>${esc(skill.quote("references/voice.md", text))}</q>`);
  const nameOf = new Intl.DisplayNames("en", {type: "language"});
  const languages = Object.keys(JSON.parse(skill.read("assets/strings.json"))).map((code) => nameOf.of(code)).sort();
  return {
    start: "auto",
    say: "before the agent creates a skill or changes what one does, and when you ask where a rule of a skill comes from",
    note: "Say “set up skill-origins” once in each repository. Setup adds the rule to existing root instructions (`AGENTS.md`, `CLAUDE.md`, `.claude/CLAUDE.md`) or creates `AGENTS.md`. By default, records go to `skill-records/<id>/`.",
    does: "Records where each part of a skill comes from: your words, a decision of the agent, or an outside source. An old rule with no evidence is marked as unknown. A script checks the records against the skill and builds one offline page, where you read each part beside its origin and write comments for the agent.",
    problem: "The text of a skill does not say which rules you asked for, which ones an agent made up, and which ones came from another skill.",
    why: "You see whose rule it is before you keep, change, or delete it. When the skill contradicts your recorded intent, the agent corrects the skill, not the intent.",
    facts: [
      `page in ${new Intl.ListFormat("en").format(languages)}`,
      "your words stay in the language you used",
      "records quote you — keep them out of public commits",
      "needs Node.js and Git, no network",
    ],
    exhibit: raw(`<div class="chat">${[
      {
        title: map("One line for each change"),
        rule: map("Start it with the area in brackets."),
        origins: [
          yourWords("keep it to one line per change, nobody reads the long ones"),
          origin("Outside source", `${esc(map("example/changelog-skill"))}: ${esc(map("The source starts the line with the area."))} ${esc(map("The area stands in brackets."))}`),
        ],
      },
      {
        title: map("Breaking changes come first"),
        rule: map("Say what the user must do."),
        origins: [
          yourWords("I missed a breaking change last week, it was at the very botom. put those first"),
          origin("Decision of the agent", esc(map("The agent added what the user must do."))),
        ],
      },
    ].map(part).join("\n")}</div>`),
  };
};
