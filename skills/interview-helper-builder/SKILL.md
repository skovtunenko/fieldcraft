---
name: interview-helper-builder
description: Builds one offline HTML page for an interview with one candidate, from the role, the CV, and earlier feedback. Use when the user says "use interview helper builder".
metadata:
  version: "2026.12.30.1"
  kind: workflow
  state: stateless
  author: skovtunenko
---

# Interview Helper Builder

Create a candidate-specific interview plan and render it into a stable, reusable local HTML interview helper.

The UI mechanics stay consistent across candidates. The interview sections, questions, follow-ups, positive/negative signals, timeboxes, score dimensions, and analysis context must adapt to the role, candidate, and evidence already available.

## Modes

- **Help**: when invoked with `help` or `--help`, or asked how to use this skill, what its flow is, or what it takes in and produces, read [references/usage-help.md](references/usage-help.md). Explain in the conversation language. A help-only request ends with the explanation and preserves any active draft and approvals; candidate gates and artifact generation belong to Build. When the user asks for help and building together, explain briefly, then continue Build from the existing confirmed state.
- **Build**: for interview preparation, follow Workflow below.

## Workflow

Follow these steps in order. Steps 1, 2, 3, and 5 are **gates**: each asks the interviewer for one thing and ends on its completion criterion.

Gate rules:
- Skip a gate only when the user's own statements in this conversation already meet its criterion in full, and name the skipped gate in one line. Gate 5 is met only by explicit chat approval or a complete supplied structure (step 5).
- Every other skip is the interviewer's call. Ask in one line, for example "Skip the visual review and go straight to the final helper? yes/no", and wait for the answer.
- Confirm inferred interview decisions and logistics from files or connected sources. Readable professional evidence is reusable as sourced claims or observations; extracting it for the candidate card or Background needs no separate confirmation.
- Ask one gate per message and wait for the answer. Write gate messages in the user's conversation language.
- Candidate and matrix gates carry their full content as text. The structure gate uses the bundled visual reviewer; link or open its generated page instead of repeating the plan in chat. When the harness has a structured question tool, a form answer confirms only the fields the form itself showed.

Prefer user-provided text and files. Use connected Calendar, Slack, Drive, or other sources only when the user explicitly asks for them or clearly references them as necessary context. When files contain relevant context, read them rather than inferring unseen content.

The CV, prior feedback, and interviewer remarks arrive in any form: pasted text, images or screenshots, PDF, DOCX, or other files. Tell the form from the content itself, extract its text (read images visually; render a scanned PDF's pages and read them), and pull out the facts the workflow needs. Ask only about a specific unreadable part, material contradiction, or decision the sources cannot resolve. Omit an optional unknown detail and continue with supported material.

The bundled scripts need only Python 3.9 or newer and its standard library. Run `uv --version` before the first script call: when uv works, run every script with `uv run --script` as written; otherwise run the same commands with `python3` in place of `uv run --script` after `python3 --version` shows 3.9 or newer. Install no Python packages: the scripts need none. With neither available, ask the user to install uv or Python 3.9+.

Material about a different candidate, such as another person's brief or plan for the same role, is not evidence for this one. Use it only as far as the interviewer explicitly asks, or as an inferred guess for shared facts (duration, employer) that gate 1 confirms.

Keep every artifact free of compensation data: rates, salary, pay ranges, and other pay terms. The scripts refuse a draft or spec that carries them.

### 1. Gate: candidate and role

Build the card and your reading of the role from the working context before asking anything: the conversation, attached files (CV, job description, prior feedback), and sources the user pointed at, such as a calendar invite. Then show both and ask the interviewer to confirm them and fill only the gaps using the [Candidate and role template](references/gate-templates.md#candidate-and-role).

The role understanding is your reading of the position, so the interviewer confirms it every time. When the user's own statements already meet the card, show the role understanding alone.

Duration has no default. Take it from the context (a stated length, the calendar slot) or ask for it; a length read from a file or connector is inferred and needs confirmation. So is a date read from a file or connector, such as a calendar invite.

Done when candidate, role, duration, hiring bar, and experience are known, the interviewer confirms the role understanding, and inferred decisions/logistics are confirmed; experience read from supplied sources needs no re-approval. Accept explicitly unavailable experience without inventing it. Employer, date, role pitch, and prior feedback are optional: ask once and accept "none" or "unknown". Language is English unless the interviewer names another; it sets the language of the plan, the spec, and the page content, while comments may use any language. Build the role pitch only from what the user states or confirms, never from a file alone; when the user's statements already meet this gate, leave the role pitch and any inferred date `unknown` rather than opening the gate for them.

### 2. Gate: prepared questions

Open this gate's message with a short candidate portrait in the conversation language: the **Chat summary** in `references/candidate-insights.md`, built from the confirmed card and this candidate's sources (CV, prior feedback, interviewer remarks). It states who this professional is by the facts and surfaces what stands out, what does not add up, and what is worth probing. It is information for the interviewer, not a gate: apply any correction they give, and carry its entries into gate 3 evidence and `candidateProfile`. When this gate is skipped, show the portrait in the next message anyway.

Ask whether the interviewer already has questions they want to use. A rough list, pasted notes, or bare topics all count; "none, generate them" is a valid answer.

When prepared questions name an owner ("Peter asks this"), also ask who is in the room: a block whose owner is absent drops out.

Done when the interviewer supplies a list or says to generate the questions, and the panel is known whenever a question names an owner.

### 3. Gate: requirements match

Match the role's requirements against every piece of evidence about this candidate: the CV, prior feedback, the prepared questions, and any other file found for this candidate. Take the requirements from the job description; without one, from the hiring bar confirmed in step 1. Show the result using the [Requirements match template](references/gate-templates.md#requirements-match).

Cite a source for every evidence cell, or write `none`. Status sets the plan: `demonstrated` → skip, `claimed` → deep-dive, `conflict` → probe, `unknown` → must test. Write requirement labels in the confirmed content language: they become section and score-dimension names.

One row per requirement. Split a requirement into lettered sub-rows under the same number (R1a, R1b) only when its parts get different statuses; parts with the same status stay one row.

Done when the interviewer confirms the matrix, with corrections applied and the matrix re-shown after each correction.

### 4. Build the interview strategy

Read `references/interview-design.md` before drafting questions: it holds time allocation, deep-dive patterns, and signal wording.

The matrix sets priority: `must test` and `probe` rows first, `deep-dive` next; `skip` rows get no meaningful interview time.

Place every prepared question by the first rule that matches:
1. The interviewer explicitly declined it → drop it.
2. Low value for this bar → list it under "Intentionally omitted" in the skeleton; the interviewer can restore it at step 5.
3. Fits the bar but not the time → reserve section. The interviewer's own time estimates, when given, are the fit test.
4. Otherwise → a timeboxed section.

Tighten a prepared question's wording without changing its intent. Generate new questions only for `must test`, `probe`, and `deep-dive` rows that no prepared question covers.

Prioritize discriminating questions over broad knowledge coverage. Favor questions that reveal how the candidate reasons and makes implementation decisions.

For senior architecture roles, distinguish strategy/reference-architecture fluency from implementation/runtime depth. For backend or data engineering roles, distinguish framework or tool familiarity from data-model, consistency, and failure-recovery depth.

Do not include generic coding, trivia, framework definitions, certifications, or theory quizzes unless they materially affect the hiring decision for this role.

Derive the score dimensions from the matrix requirements.

Before writing, choose the output directory from step 6 and follow [Temporary files and Draft](references/plan-review.md). In Git, register each temporary path with `ignore` before its first write. Reuse paths across revisions. Start the final JSON shape with known fields and stable IDs. Carry card and matrix evidence into sourced `candidateFacts` and tentative `candidateInsights` when available. Defer signals and follow-ups until approval.

Set `candidateBackgroundRequired` to `true` in the draft when a readable CV or substantive professional context is available (including prior feedback alone), and to `false` when none is available. Preserve it through review and enrichment. Read `references/candidate-insights.md` and prepare the sourced factual `candidateProfile` automatically; facts/insights in preparation cards do not populate the live Background. A separate insights request is unnecessary. Extract the complete `candidateCareer` inventory from the full professional sources, independently of the 3-5-line candidate card. Preserve every role, engagement, and supplied project with its source and original date precision; use `[]` only when sources contain no career entries. Preserve this inventory through review and enrichment, and reconcile every entry with the source before generating. The profile must account for each identity exactly once as a timeline row or visible `additionalExperience` with a reason; see the reference for limits.

### 5. Gate: visual interview structure

Place all proposed questions in timeboxed sections. Derive their number, order, titles and minutes from the role, matrix, prepared questions and confirmed duration. Include opening, closing and candidate-question sections only as needed. Each section needs a question.

Follow [Draft](references/plan-review.md#draft) for the full matrix, requirement links, question origins, sourced probes and omissions. For each question, give one to three `basis` entries with the concrete observation (numbers, names and dates) and precise source, e.g. `{"text": "CV claims a 55-65% inference cost cut", "source": "CV · Freelance, 2025"}`. Exclude questions without evidence. In one short `purpose` line, say what the answer decides. Change a supplied question estimate only when the interviewer changes that estimate. Section timing edits change only `minutes`, even if the review shows an overrun.

Use [Render and collect comments](references/plan-review.md#render-and-collect-comments) with the bundled template unchanged. Ask for **Copy review prompt** in chat. A pasted prompt requests changes and never approves the plan.

Follow [Apply requests and continue](references/plan-review.md#apply-requests-and-continue) on the same draft. Apply wording edits exactly or ask if they break the plan. Resolve comments, complete additions and rebalance other timeboxes around reviewer timings. Retain IDs. Render again with the same page as `--previous` and `--output`. Ask only about unresolved decisions. Get explicit chat approval before enrichment.

When the interviewer supplied the whole structure (every section with a timebox, together covering the confirmed duration), place the questions into it and skip the approval prompt and review generation unless they ask for visual review. Keep that supplied structure as the approved draft. A partial instruction, such as "sections 1-2 like X's plan", supplies only those sections, so this gate runs.

On approval, save `<output-dir>/<candidate>-approved-plan.json`: the unchanged draft plus a top-level `approval` record `{"by": "<approver>", "at": "<ISO-8601 datetime with offset>", "quote": "<approving words, verbatim>"}`. Copy `quote` from the interviewer's own chat message that approves this plan, supplies its complete structure, or answers yes to skipping the review; without such a message the plan is not approved yet. Never edit the copy afterward; step 7 checks the spec against it. When the interviewer changes the plan after approval, re-save the copy with a new record once they approve the change.

Done when the visual plan is approved with feedback applied and comments resolved, or the supplied structure holds every question, and the approved copy carries its approval record. Draft JSON and review HTML may exist before approval; generate the final live interview HTML only afterward.

### 6. Create the interview spec

After approval, read the [spec schema](references/spec-schema.md) and enrich the same draft. Keep the approved questions, wording, sections, order, matrix and links. Add missing question `requirementIds` only for requirements directly tested within the section (`[]` for none).

Save the spec and HTML in the user's output directory, else the host's output directory, else the working directory. Never write into the skill folder.

- Use concise professional prose in the confirmed language, set its tag for non-English content and keep the candidate's name in its original script.
- Give sections positive minute strings such as `"10m"` totaling the confirmed duration. Use `"if time"` for reserves. Include `interviewDate` only if gate 1 confirmed it.
- In `candidateBriefing`, give up to four opening bullets covering the confirmed pitch, approved blocks in order and expectations for answers. Omit unknowns and familiar logistics such as duration and names.
- Build `candidateProfile` from [candidate insights](references/candidate-insights.md) and the schema. Preserve sources and uncertainty. Ask only about unresolved specifics under Gate rules. Later corrections update the same spec and page without changing approved questions, IDs, order or timing.

Done when each question has targeted follow-ups, 8-12 positive and 6-10 negative signals (one observation each, per [Signals](references/interview-design.md)), and a probe pair for each follow-up that elicits a specific signal. Where drift or timing needs a cue, add only what the section's `coach` omits.

### 7. Generate the HTML deterministically

Resolve `scripts/` and `assets/` against this skill's directory (the folder containing this `SKILL.md`), not the current working directory. Run with the script runner picked under Workflow:

```bash
uv run --script <skill-dir>/scripts/generate_interview_helper.py --spec <output-dir>/<candidate>-interview-spec.json --approved <output-dir>/<candidate>-approved-plan.json --output <output-dir>/<candidate>-interview-helper.html
```

The generator refuses an approved copy without a complete `approval` record, and a spec whose candidate, role, duration, sections, questions, wording, order, or timing drift from the approved copy, listing each difference. Fix the spec, never the copy; a missing record means step 5 is unfinished. Without `--approved` it exits with a usage error and writes no page.

The generator stamps the page with the current local time and this skill's `metadata.version`; pass `--generated-at <ISO-8601 datetime with offset>` only to reproduce an exact stamp.

Use the bundled `assets/interview-helper-template.html`. Keep the template's UI as is. Do not read either template or any generated HTML page: the scripts render and validate them, and each file costs tens of thousands of tokens. When the user explicitly asks to change it, edit the template and read `references/ux-contract.md` first: every item there must survive the change.

### 8. Validate before sharing

Run:

```bash
uv run --script <skill-dir>/scripts/validate_interview_helper.py <output-dir>/<candidate>-interview-helper.html
```

Fix all validation errors before returning the artifact.

The validator checks Background presence and career coverage against the full inventory separately from HTML structure and JavaScript syntax. Verify inventory extraction against the full sources; a passing comparison cannot detect entries already lost during extraction. Report approved-plan preservation, Background presence, career coverage, and visible rendering as separate results. Then use an available browser preview to open Background and verify that the portrait and available career data are visible, not merely embedded in CONFIG. If browser inspection is unavailable, state that rendering was not verified; static/data checks alone are not visual verification.

### 9. Return only the useful deliverable

Open the generated HTML in the host's preview when available and return a direct clickable file link; attach it when the host supports file delivery. Add a short summary of what was adapted for this candidate, and quote the approval record the generator printed. When step 5 skipped the approval prompt, list the `new` questions you added.

Do not dump the full interview spec into chat unless the user asks for it.

End that reply with one question: may you delete the [temporary files](references/plan-review.md#clean-up) of this run? Name their paths. Delete them only after a yes.
