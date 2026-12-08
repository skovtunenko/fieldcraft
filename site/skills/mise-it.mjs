import {code} from "../exhibits.mjs";

export default (skill) => ({
  start: "phrase",
  say: "mise it",
  does: "Finds the steps that you repeat and turns each into one documented mise task; its help describes each input. A person and an agent run the same task. It writes nothing until you approve the exact scope.",
  without: "Repeated work lives in one-off scripts: positional arguments with no help, and output written before the input is checked.",
  rules: [
    skill.quote("SKILL.md", "Failed attempts shape limits and error messages, never steps."),
    skill.quote("SKILL.md", "stdout contains only result data; progress, diagnostics, and the final status go to stderr."),
    skill.quote("SKILL.md", "A request to analyze, review, or \"mise it\" approves nothing."),
  ],
  exhibit: code(skill.excerpt("references/usage-arguments.md", "#!/usr/bin/env bash", "set -euo pipefail"),
    {title: "The head of a task file: mise reads the help and the arguments from it", marker: /^#(MISE|USAGE)/}),
});
