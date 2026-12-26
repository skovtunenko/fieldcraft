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
| `claude-code-skills.md` | <https://code.claude.com/docs/en/skills.md> | bytes | d6488dd722900ad86c403c8e276a272e35220aab835ab2060ca97d9398c1a999 |
| `overview.md` | <https://platform.claude.com/docs/en/agents-and-tools/agent-skills/overview.md> | bytes | 87bbc804146281f0a67a38124a1c404842456ab241c1555b683943ee66e8c5b2 |
| `enterprise.md` | <https://platform.claude.com/docs/en/agents-and-tools/agent-skills/enterprise.md> | bytes | bcdd3e77725d8442466fb04015779821c993e6eda4e37597bcf7a367c0c0112b |
| `skills-guide.md` | <https://platform.claude.com/docs/en/build-with-claude/skills-guide.md> | bytes | aa25cf62054342b50297dc07c37d5411f02f0282af72bfc5f1e3cc1db5fd400e |
| `plugins-api.md` | <https://platform.claude.com/docs/en/manage-claude/plugins-api.md> | bytes | 17275775dc098aedd00eb30c470023d73ec7765d41ae2bf5afb16e5454ec3048 |
| `using-skills-in-claude.html` | <https://support.claude.com/en/articles/12512180-using-skills-in-claude> | text | eec35e9a53ba46d48cdb38e1b1d9206074e24a13035bd18e31b8204e198548be |
| `create-custom-skills.md` | <https://claude.com/docs/skills/how-to.md> | bytes | aef1be5f90b177ba1332c2d6da8b9b2e720170ec3870af3644fb336fbb35c6a1 |
| `quick_validate.py` | <https://raw.githubusercontent.com/anthropics/skills/main/skills/skill-creator/scripts/quick_validate.py> | bytes | 67cf5703402013936c8fb75ad6a1afecd8841d45cc5e606b634eb05825fde365 |
| `skill-creator.md` | <https://raw.githubusercontent.com/anthropics/skills/main/skills/skill-creator/SKILL.md> | bytes | dcd4803e61e913e6fc27294184cd3a71f09f5e924ff20c8a9a20173e7b3c2bcf |
| `specification.md` | <https://agentskills.io/specification.md> | bytes | acbdc4d59714f24ec5a47031c9ea1e55c7f7074388406dbf5a11135f7d95b788 |
| `using-scripts.md` | <https://agentskills.io/skill-creation/using-scripts.md> | bytes | 0420bb40ba68f7ac091afac77d2eb24de55cbf0fd68554050e73e4f3665c15c9 |
| `optimizing-descriptions.md` | <https://agentskills.io/skill-creation/optimizing-descriptions.md> | bytes | e3ad7c05f489824568196ced60f473a4e2786ed2ffb24845def9aaf874f89378 |
