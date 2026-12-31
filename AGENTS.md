# Fieldcraft

- Use the `pr` skill for every pull request. If it is missing, run `kst sync` at the repository root with [Kasetto](https://kasetto.dev/). Title the pull request with what changed. For a release, use `<product> v<version> — <what changed>` with the product name from the README heading. Follow the skill’s template for the description.
- Keep each installed skill self-contained in `skills/<name>/`. Put maintenance tools, evals and fixtures in `build/<name>/`. Keep run results outside the repository.
- Write instructions, examples, metadata and flows in English. Specify the response language in English. Keep only required literals in runtime files. Test translations in evals.
- Describe the skill in one sentence, then give its start phrase (`Use when the user says "use <name>".`, or an everyday phrase such as "catch up") or automatic condition. Update its README row and site card together.
- When adding or changing a skill, set `metadata.kind` below `version` using the [first matching behavior](https://github.com/skovtunenko/fieldcraft/blob/main/README.md#skill-classification). On the next line, set `metadata.state` to `stateful` or `stateless` by the same section.
- Submit changes by issue or pull request so the maintainer can apply them upstream. Each export replaces the entire public tree.
- State a fact about the code in a name, a type or a test, not in a comment: a comment that explains odd behavior marks a defect to fix. A file header may say what the file is for and how a person uses it; a test file has no comment at all. Older comments are debt, not a model. Exempt: vendored and forked code, fixtures, files that a skill writes into other projects, and the three contract-mode skills.
