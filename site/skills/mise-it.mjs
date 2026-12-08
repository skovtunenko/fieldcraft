import {code} from "../exhibits.mjs";

export default (skill) => ({
  start: "phrase",
  say: "mise it",
  does: "Finds the steps that you or the agent repeat and that are the same on every run, and turns each into one [mise](https://mise.jdx.dev/) task whose help describes each input. It writes nothing until you approve the exact scope.",
  problem: "Repeated work lives in scattered one-off scripts with positional arguments and no help, or someone derives the procedure again each time.",
  why: "A person at the terminal and an agent run the same command, and the common case needs no flags. A line of agent guidance says when to run it and what to expect.",
  exhibit: code(skill.excerpt("references/usage-arguments.md", "#!/usr/bin/env bash", "set -euo pipefail"),
    {title: "The head of a task file: mise reads the help and the arguments from it", marker: /^#(MISE|USAGE)/}),
});
