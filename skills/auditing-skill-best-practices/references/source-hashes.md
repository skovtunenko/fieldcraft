# Source hashes

The stored fingerprint of every document the two catalogues were distilled
from, as fetched on the catalogues' snapshot date. Refresh compares the live
documents with these hashes first and reads only the documents that changed.
`scripts/source_hashes.py` reads this table; keep its columns. Only refresh
needs this file.

The article is the primary source: the first two rows feed the article
catalogue. Every other row feeds the other official sources catalogue.

Mode `bytes` hashes the file as served. Mode `text` hashes an HTML page's
visible article text and element ids, because its markup differs between
fetches. Mode `none` is fetched for a later step and never compared.

| File | URL | Mode | sha256 |
| --- | --- | --- | --- |
| `best-practices.md` | <https://platform.claude.com/docs/en/agents-and-tools/agent-skills/best-practices.md> | bytes | ffc4f3747f0928f4f73b3582b3ab145c7bf80e171bf90bc42f0ba4d035aa0d3a |
| `best-practices.html` | <https://platform.claude.com/docs/en/agents-and-tools/agent-skills/best-practices> | none | — |
| `claude-code-skills.md` | <https://code.claude.com/docs/en/skills.md> | bytes | a33cfd58d67b9583f9554d5225373421c5b0096c0ca757e10d55e9d3a7968bd4 |
| `overview.md` | <https://platform.claude.com/docs/en/agents-and-tools/agent-skills/overview.md> | bytes | a136d153bec979c2d7ad0acd6997f0278729ad889fe6d78c3d6acfc0bfea3cd3 |
| `enterprise.md` | <https://platform.claude.com/docs/en/agents-and-tools/agent-skills/enterprise.md> | bytes | bcdd3e77725d8442466fb04015779821c993e6eda4e37597bcf7a367c0c0112b |
| `skills-guide.md` | <https://platform.claude.com/docs/en/build-with-claude/skills-guide.md> | bytes | b34d077c7ebe1736ae47a7153e8bf9f145f0913899ff9f9442bc030637584a75 |
| `plugins-api.md` | <https://platform.claude.com/docs/en/manage-claude/plugins-api.md> | bytes | 9dd5ec548bcb13b01ad6c8b2b4cdcd2a8815d9c9e5c44e918c2e0ea89708b23e |
| `using-skills-in-claude.html` | <https://support.claude.com/en/articles/12512180-using-skills-in-claude> | text | 9635bfaffa5cc61327065a67ceeab2c4bc4a734d608196c7df38d08be60c3200 |
| `quick_validate.py` | <https://raw.githubusercontent.com/anthropics/skills/main/skills/skill-creator/scripts/quick_validate.py> | bytes | 67cf5703402013936c8fb75ad6a1afecd8841d45cc5e606b634eb05825fde365 |
| `skill-creator.md` | <https://raw.githubusercontent.com/anthropics/skills/main/skills/skill-creator/SKILL.md> | bytes | dcd4803e61e913e6fc27294184cd3a71f09f5e924ff20c8a9a20173e7b3c2bcf |
| `specification.md` | <https://agentskills.io/specification.md> | bytes | acbdc4d59714f24ec5a47031c9ea1e55c7f7074388406dbf5a11135f7d95b788 |
| `using-scripts.md` | <https://agentskills.io/skill-creation/using-scripts.md> | bytes | 0420bb40ba68f7ac091afac77d2eb24de55cbf0fd68554050e73e4f3665c15c9 |
| `optimizing-descriptions.md` | <https://agentskills.io/skill-creation/optimizing-descriptions.md> | bytes | e3ad7c05f489824568196ced60f473a4e2786ed2ffb24845def9aaf874f89378 |
