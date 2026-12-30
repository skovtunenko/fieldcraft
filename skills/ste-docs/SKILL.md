---
name: ste-docs
description: Writes design docs, RFCs, ADRs and specs in ASD-STE100 Simplified Technical English, or by the same principles in another language, with given-new flow. Use when writing or editing such a document; not for chat replies.
metadata:
  version: "2026.12.30.1"
  kind: rule
  state: stateless
  author: skovtunenko
---

# STE docs

Write the document in ASD-STE100 with given-new flow. This skill sets the language, not the content. When the user gives the facts or a text, keep every fact and add none; the definition of a term is not an added fact. When the user leaves the content to you, work it out as you would without this skill, and write it in STE style. When you edit a part of a document, change only that part.

This applies to the document only; chat replies keep their own style. Leave code, identifiers and keywords the template requires (MUST, WHEN/THEN) as they are.

## Language

Write an English document by the rules below. Edit a document in its own language. A new document is in English unless the user or the project asks for another language. For another language:

- **Russian**: use Simplified Technical Russian (GOST R 58049-2017, section 8.2). It has the rules below with these differences: 20 words or fewer in descriptions too; noun chains of 2 words or fewer; direct word order, with the subject before the verb and the object after it; each step starts with a plural imperative; few participles and adverbial participles; no foreign word where a Russian one exists.
- **Any other language**: use its own controlled or simplified technical language if one exists and you have its text. If not, apply the rules below, except those that fit only English grammar (articles, -ing words).

## Flow

- Start each paragraph with its topic sentence.
- Define every term at or before its first use, never in a later section: a Terms list comes before any text that uses its terms.
- Write every logical link as a word ("because", "but", "if", or their equivalents), also when you split a long sentence.

## Core STE rules (Issue 9)

- Sentences: 20 words or fewer in procedures, 25 or fewer in descriptions.
- One topic per paragraph, 6 sentences or fewer.
- Active voice, simple tenses, one instruction per sentence, one action per numbered step.
- Write the precondition of a step as a condition in that step ("Only after all health checks pass, …").
- -ing words only inside technical nouns; noun clusters of 3 words or fewer.
- One word, one meaning; keep articles, subjects and verbs.

## Before you reply

Read the written text next to the source, and correct the file: each fact that the user gave is there, nothing is added to them, and each reason, contrast and condition of the source still has its link word.

Then say about the document in the chat only this one line, in the user's language: "Wrote `<path>`", or "Edited <part> in `<path>`". Stop after it: the new text, the kept facts and the style changes are in the file. The full standards and the STE dictionary are not in your context: if you name the style, call it "STE style", not "STE-compliant", and do not claim compliance with any other standard.
