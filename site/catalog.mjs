export const repo = "skovtunenko/fieldcraft";

// The SkillFlow playground: a card links its skill's flow there, with the flow's text in the address.
export const playground = "https://skovtunenko.github.io/skillflow/play/";

// Order and labels only. Each SKILL.md supplies its own metadata.kind.
export const kinds = {
  tool: {title: "Tools", label: "Tool"},
  rule: {title: "Rules", label: "Rule"},
  workflow: {title: "Workflows", label: "Workflow"},
  mode: {title: "Session modes", label: "Session mode"},
};

// How a skill starts.
export const starts = {
  phrase: {pill: "you say a phrase", label: "Starts when you say"},
  auto: {pill: "automatic", label: "Applies"},
};
