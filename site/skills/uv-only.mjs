import {terminal} from "../exhibits.mjs";

export default (skill) => {
  const commands = skill.files("scripts/intercepted-commands");
  return {
    start: "auto",
    say: "when a task touches Python",
    note: `The PATH interceptors below are opt-in: say “${skill.quote("SKILL.md", "initialize uv-only")}”.`,
    does: "Sends all Python work through uv: `uv run` for project code, scripts, and project tools, `uvx` for one-off tools, and uv subcommands for dependencies, environments, and Python versions.",
    problem: "The agent runs a bare `python3`, installs with `pip`, or runs `python -m venv`. Which interpreter and which packages a run gets then depends on the machine.",
    why: "uv resolves the interpreter and the packages of each run. The same holds for a Python command that the agent writes into docs, CI, Docker files, task runners, or subagent instructions.",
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
