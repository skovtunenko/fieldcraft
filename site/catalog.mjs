// The order of the page: groups, and the skills in each group.
// build.mjs stops when a published skill is in no group, or a group names a skill that is not published.

export const repo = "skovtunenko/fieldcraft";

export const groups = [
  {title: "Replies and documents", skills: ["reply-contract", "blunt-tone", "ste-docs"]},
  {title: "Contract before implementation", skills: ["go-contract-mode", "python-contract-mode"]},
  {title: "How a session runs", skills: ["orchestrator", "ambition-lens"]},
  {title: "Python and task tooling", skills: ["uv-only", "mise-it"]},
  {title: "Skill audits and interviews", skills: ["auditing-skill-best-practices", "interview-helper-builder"]},
];

// How a skill starts. `name` skills have disable-model-invocation in their frontmatter; build.mjs checks it.
export const starts = {
  name: {pill: "you call it", label: "Starts when you call it by name"},
  phrase: {pill: "you say a phrase", label: "Starts when you say"},
  auto: {pill: "automatic", label: "Applies"},
};
