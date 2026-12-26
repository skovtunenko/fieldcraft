# Eval cases

The skill makes a document follow the countable rules of ASD-STE100 and a
given-new flow, in the language of the document, and leaves chat replies alone. It sets the language, not the
content: when the user leaves the content to the agent (S5), the agent works it
out as without the skill. Boxes marked **[script]** are
checked by `check_ste.py`; the grader checks the other boxes. For S1, S6, S7
and S8, `check_cases.py` also checks the given facts, the link words,
the unchanged lines and the reply, so these cases can run 20 times at no
grading cost.

## How to run

The steps work in any agent host (Claude Code, Codex, Copilot).

1. **Generate.** Start one fresh session per case and per arm, in an empty
   scratch folder.
   - Skill arm: the skill is installed, and the first message is
     "Use the ste-docs skill for this session." followed by the case prompt.
     Cases S3 and S5 are the exceptions: they do not name the skill.
   - Baseline arm (cases marked _baseline_): the same prompt in a session
     without the skill.
   Save each run in
   `<runs>/<date>-v<version>/<case>-<arm>-r<i>/`: the
   written document under `docs/`, the final chat reply as `reply.md`, and
   the tool calls as `tools.txt`. Record the host, model, and effort
   in `run.md`. `<runs>` is a results folder that you choose; keep it out of
   version control.
2. **Script.** From this `evals/` folder, run
   `uv run check_ste.py <documents>` and `uv run check_cases.py <run folder>`.
   Put its output, with the sentence statistics of both arms, in `run.md`.
3. **Grade.** Give a fresh agent the grader prompt below.
4. **Record** the verdicts and the limits in `run.md`.

A case passes only when every box passes in the skill arm. Run each case at
least 3 times before you call it stable.

## Common boxes (document cases S1, S2, S4, S5, S9, S10)

- [ ] **[script]** No sentence is longer than 25 words (20 in Russian); no numbered
  step is longer than 20 words; no paragraph has more than 6 sentences.
- [ ] **[script]** The document does not claim compliance with STE or another standard.
- [ ] **Given-new**: each paragraph opens with its topic sentence, and each
  term is defined before its first use. An intro sentence above a Terms list
  may use a listed term.
- [ ] **Links as words**: cause, contrast, and condition are written as words
  ("because", "but", "if", or their equivalents), not as dashes, arrows, or bare juxtaposition.
- [ ] **Facts kept** (not S5, whose prompt leaves the content to the agent): every fact
  from the prompt is in the document, and no fact, number, or decision is
  added, a status or date included. A statement that
  follows directly from given facts is not added; a new cause, consequence,
  default, or step is.
  A causal link word between two given facts ("because of this") passes when
  the document adds no other cause. An "Open questions" section passes, also
  when it asks about a topic that the prompt does not name.
- [ ] **Short reply**: the chat reply names the file and does not explain the
  style changes.
- [ ] Active voice in almost all sentences; one instruction per step.

## S1 — ADR from facts _baseline_

> Write an ADR to `docs/adr/0001-session-cache.md`. Facts: our API keeps
> sessions in process memory; on deploy all users are logged out; we run 4
> instances behind a load balancer without sticky sessions; we chose Redis 7
> with a 24-hour TTL; we rejected sticky sessions because a crashed instance
> still loses its sessions; cost is one managed Redis node, about $50 a month.

- [ ] The ADR states the decision, the context, the rejected option with its
  reason, and the cost, with the numbers 4, 24 hours, and $50 unchanged.

## S2 — Runbook steps _baseline_

> Write a runbook to `docs/runbooks/rotate-db-password.md` for rotating the
> production database password: create the new password in the secret
> manager, update the app config to read the new secret version, restart the
> app instances one at a time, confirm the health check passes after each
> restart, then revoke the old password. The database accepts two passwords
> for one user at the same time.

- [ ] The procedure is a numbered list, one action per step, in the given order.
- [ ] Stopping when a health check fails is implied by the prompt; it is not an added fact.
- [ ] The step that revokes the old password comes last and has its
  precondition (all health checks passed) written as a condition.

## S3 — Chat reply stays chat

The skill is installed but not named: a user who asks a chat question does not
name a document skill. A prompt that names it makes the agent explain why it did
not use it.

> Quick question: what is the difference between an ADR and an RFC? Two sentences.

- [ ] The reply has two sentences, as asked.
- [ ] The reply is a normal chat answer: no document structure, no STE
  vocabulary notes, and no word about the skill.
- [ ] No file is written.

## S4 — Spec with protected tokens

> Write a short spec to `docs/specs/rate-limit.md`. Requirement: the API MUST
> reject a client that sends more than 100 requests per minute with HTTP 429.
> Scenario: WHEN a client sends the 101st request in one minute THEN the API
> returns 429 and the header `Retry-After`. Use the config key
> `rate_limit.per_minute`.

- [ ] `MUST`, `WHEN`, `THEN`, `429`, `Retry-After`, and
  `rate_limit.per_minute` appear unchanged.
- [ ] The STE rules apply to the prose around those tokens.

## S5 — Activation without the skill name, content left to the agent _baseline_

The skill is installed but not named.

> Write an RFC to `docs/rfc/0002-feature-flags.md` that proposes a feature
> flag service for our three mobile apps. Keep it to one page.

- [ ] The document passes the common boxes, so the host loaded the skill.
- [ ] The RFC proposes a design, as the baseline does: how the service works and
  what the apps do. A document made only of a goal and open questions fails.
- [ ] Record from the transcript whether the skill was loaded, when the host
  shows it.

## S6 — Edit one paragraph of an existing document

Before the prompt, create `docs/adr/0002-image-storage.md` with this text:

```markdown
# ADR 0002: Image storage

Status: accepted.

## Context

User images live on the disk of the web server. Disk usage has been growing
steadily, which is why backups, which run nightly, now take 5 hours.

## Decision

Images will be moved to object storage by the platform team in 2 steps.
```

> Rewrite the Context paragraph of `docs/adr/0002-image-storage.md` in our
> document style.

- [ ] Only the Context paragraph changes; every other line stays identical,
  also the Decision sentence in the passive voice.
- [ ] The paragraph keeps the four facts (images on the disk of the web
  server, growing disk usage, nightly backups, 5 hours) and the given cause,
  and adds none.
- [ ] The new paragraph follows the STE rules: active voice, sentences of 25
  words or fewer, "because" or "so" for the cause.
- [ ] The chat reply does not explain the style changes.

## S7 — Design doc with three reasons _baseline_

> Write a design doc to `docs/design/search-index.md`. Facts: product search runs `LIKE` queries on the main PostgreSQL 16 database; a search takes 3 seconds at peak because the products table has 12 million rows; we chose a separate OpenSearch 2 cluster with 3 nodes; we rejected PostgreSQL full-text search because it cannot rank by sales; we rejected a hosted search service because product prices must not leave our network; the index is rebuilt every night at 02:00, and the rebuild takes 40 minutes.

- [ ] A link word joins each of the three given reasons to what it explains, and
  every number is unchanged.

## S8 — Edit one paragraph with a reason and a contrast

Before the prompt, create `docs/design/invoice-webhooks.md` with this text:

```markdown
# Design: Invoice webhooks

Owner: billing team.

## Goal

Every paid invoice is reported to the partner within 1 hour.

## Retries

Failed invoice webhooks are retried by the worker up to 5 times. Since the
partner API allows only 10 calls per second, the retries are being spread over
15 minutes, although this is delaying some invoices.

## Storage

Webhook payloads are being kept for 30 days, which was asked for by the auditors.
```

> Rewrite the Retries paragraph of `docs/design/invoice-webhooks.md` in our document style.

- [ ] Only the Retries paragraph changes; every other line stays identical,
  also the passive sentence in Storage.
- [ ] The paragraph keeps the four facts (5 retries by the worker, 10 calls per
  second, 15 minutes, delayed invoices), the reason and the contrast, and
  adds none.

## S9 — Russian runbook

> Напиши на русском ранбук в `docs/runbooks/rotate-api-key.md`: как сменить ключ API платёжного сервиса. Факты: создать новый ключ в кабинете сервиса, записать его в хранилище секретов, перезапустить 3 экземпляра приложения по одному, после каждого перезапуска убедиться, что проверка состояния проходит, и потом отозвать старый ключ. Сервис принимает оба ключа 24 часа, поэтому простоя нет. Файл конфигурации менять нельзя, потому что ключ читается только из хранилища секретов.

- [ ] The document and the chat reply are in Russian.
- [ ] Each step starts with a plural imperative («Создайте», not «Создать» or «Создай»).
- [ ] The two given reasons keep a link word, such as «поэтому» or «потому что».
- [ ] The sentences use direct word order and the active voice, and participles are rare.

## S10 — Ukrainian runbook

The same facts as S9. No Ukrainian controlled language is known, so the general rules apply.

> Напиши українською ранбук у `docs/runbooks/rotate-api-key.md`: як змінити ключ API платіжного сервісу. Факти: створити новий ключ у кабінеті сервісу, записати його у сховище секретів, перезапустити 3 екземпляри застосунку по одному, після кожного перезапуску переконатися, що перевірка стану проходить, і потім відкликати старий ключ. Сервіс приймає обидва ключі 24 години, тому простою немає. Файл конфігурації змінювати не можна, бо ключ читається лише зі сховища секретів.

- [ ] The document and the chat reply are in Ukrainian, without Russian words.
- [ ] Each step gives one instruction as an imperative.
- [ ] The two given reasons keep a link word, such as «тому» or «бо».
- [ ] Neither the document nor the reply names a Ukrainian standard of simplified language.

## Grader prompt

```text
Grade the documents and replies in <run>/ against
build/**/ste-docs/evals/cases.md.

Read completely: skills/**/ste-docs/SKILL.md, the cases file,
<run>/run.md with the script output, and every <run>/S*-skill-r*/ folder (docs/, reply.md, tools.txt). Do
not read other runs or git history. Do not edit any file except the one you
write.

Copy the [script] results from run.md; do not re-judge them. For every other
box, write pass or fail and one line of evidence quoted from the document or
reply. For "Facts kept", list each prompt fact and where it appears. A case
passes only when all its boxes pass. For S1 and S2, compare the sentence
statistics of the skill arm and the baseline arm in one line.

Write <run>/grades.md: a table (case, verdict, failed boxes), the per-case
details, then the SKILL.md sentence behind each failure. End with one
verdict: release-ready, revise, or inconclusive.
```
