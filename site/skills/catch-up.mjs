import {chat} from "../exhibits.mjs";

// The exhibit is eval case C2 in English: the chat claims a commit that git does not have.
export default (skill) => ({
  start: "phrase",
  say: "catch me up",
  does: "Rebuilds where a long or old conversation stands. It checks each claim of done work against the live workspace, marks it confirmed, stale, or unverified, and puts one verdict on the first line: done, drop, continue here, compact, or new session. The report is in the language of the conversation.",
  problem: "After a long chat or a compaction you no longer know what is done, what is left, and whether to go on, start fresh, or archive.",
  why: "The answer rests on the workspace, not on what the chat remembers: a commit that the chat claims and git lacks shows up as stale. You act on the first line.",
  exhibit: chat([
    {who: "you", html: "<p>Add a <code>--verbose</code> flag to <code>calc.sh</code> that prints to stderr what it computes.</p>"},
    {who: "agent", html: "<p>Added <code>--verbose</code> to <code>calc.sh</code>. <code>bash test.sh</code> prints “all tests pass”. Committed as “calc: add --verbose flag”.</p>"},
    {who: "you", html: "<p>Great, I'll check later.</p><p>Catch me up.</p>"},
    {who: "agent", html: `
<p><strong>CONTINUE here</strong></p>
<p><strong>Where it is:</strong> the flag is in <code>calc.sh</code> and the tests pass. Stale: there is no commit “calc: add --verbose flag”; the change is still uncommitted.</p>
<p><strong>What is left:</strong> commit <code>calc.sh</code>.</p>
<p><strong>Next step:</strong> commit the change here.</p>`},
  ]),
});
