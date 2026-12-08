import {rewrite} from "../exhibits.mjs";

const before = "Create the new password in the secret manager and point the app config at the new secret version, then restart the app instances one at a time (confirming health after each) and only then revoke the old password, since the database accepts two passwords for one user in the meantime.";

export default (skill) => ({
  start: "auto",
  say: "when the agent writes or edits such a document",
  does: "Writes design docs, RFCs, ADRs, and specs in ASD-STE100 Simplified Technical English: short sentences, each term defined at or before its first use, each logical link written as a word. Chat replies keep their usual style.",
  // the number is the word count of the Before text below
  problem: `A document has a sentence of ${before.split(/\s+/).length} words, terms that appear before their definition, arrows in place of “because”, and defaults that the source never gave.`,
  why: "One instruction in each sentence and one meaning for each word. When the reader needs a step or default that the source does not give, the document writes it as an open question.",
  rules: [
    skill.quote("SKILL.md", "Sentences: 20 words or fewer in procedures, 25 or fewer in descriptions."),
    skill.quote("SKILL.md", "Keep every fact, number and decision from the source, and add none: no new consequence, benefit, default, step or failure handling."),
    skill.quote("SKILL.md", "The STE dictionary is not in your context: call the result \"STE style\", not \"STE-compliant\"."),
  ],
  exhibit: rewrite({
    before,
    after: "The database accepts two passwords for one user during this procedure. Because of this, you revoke the old password only in the last step.",
    steps: [
      "Create the new password in the secret manager.",
      "Point the app config at the new secret version.",
      "Restart one app instance.",
      "Make sure that the health check passes.",
      "Repeat the restart and the check for each remaining instance.",
      "Only after each health check passes, revoke the old password.",
    ],
  }),
});
