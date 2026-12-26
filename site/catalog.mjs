export const repo = "skovtunenko/fieldcraft";

export const playground = "https://skovtunenko.github.io/skillflow/play/";

// Order and labels only. Each SKILL.md supplies its own metadata.kind and metadata.state.
export const kinds = {
  tool: {title: "Tools", label: "Tool"},
  rule: {title: "Rules", label: "Rule"},
  workflow: {title: "Workflows", label: "Workflow"},
  mode: {title: "Session modes", label: "Session mode"},
};

export const states = {stateful: "Stateful", stateless: "Stateless"};

export const starts = {
  phrase: {pill: "you say a phrase", label: "Starts when you say"},
  auto: {pill: "automatic", label: "Applies"},
};
