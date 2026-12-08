import {terminal} from "../exhibits.mjs";

export default (skill) => {
  const commands = skill.files("scripts/intercepted-commands");
  return {
    start: "auto",
    say: "when a task touches Python",
    note: `The PATH interceptors below are opt-in: say “${skill.quote("SKILL.md", "initialize uv-only")}”.`,
    does: "Sends all Python work through uv: scripts, tools, dependencies, environments, and versions. The rule also covers what the agent writes: docs, CI, Dockerfiles, and instructions for subagents.",
    without: "You ask for a script that sums a CSV column. The agent runs a bare `python3`, installs with `pip`, or makes a venv by hand.",
    rules: [
      skill.quote("SKILL.md", "Resolve every Python interpreter and package through uv"),
      skill.quote("SKILL.md", "Use `uv add` and `uv sync` for managed projects."),
      skill.quote("references/interceptors.md", "Command resolution supplies the enforcement. There is no shell parser and no harness hook."),
    ],
    facts: [`${commands.length} intercepted commands: ${commands.join(", ")}`],
    exhibit: terminal([
      "pip install requests",
      skill.quote("scripts/intercepted-commands/pip", "Error: pip is disabled. Use uv instead:"),
      skill.quote("scripts/intercepted-commands/pip", "  Script dependency: uv run --with PACKAGE SCRIPT"),
      skill.quote("scripts/intercepted-commands/pip", "  Project dependency: uv add PACKAGE"),
      "python -m venv .venv",
      skill.quote("scripts/intercepted-commands/python", "Error: 'python -m venv' is disabled. Use 'uv venv'."),
    ]),
  };
};
