import {chat, inline} from "../exhibits.mjs";

export default (skill) => {
  const heading = skill.quote("SKILL.md", "What I need from you");
  const ask = skill.quote("SKILL.md", "In the vendor dashboard → API Keys, create a key, put it in `.env` as `VENDOR_KEY`, reply 'done'");
  const last = skill.quote("SKILL.md", "⏩ Needed from you: 2️⃣ ⤴️");
  return {
    start: "auto",
    say: "on every reply",
    does: "Each reply ends with a fixed status line and, when the agent needs something from you, a numbered list of asks. After work that changed files or ran commands, it adds the evidence, how it checked the result, and what it decided alone.",
    problem: "A reply ends in no fixed form, so you read it all to learn whether you owe an action. An ask says “I need SSH access”, not what to send.",
    why: "The last line tells you whether you owe an action, and how many. Before it asks, the agent checks files, tools, and config, and where a sensible default exists, it uses it and says so.",
    exhibit: chat([{who: "agent", html: `
<p>The export job now tries a failed upload three times.</p>
<p><b>Evidence</b>: the log of a run with two failed uploads ends with <code>uploaded on try 3</code>. To see it, run <code>make export-demo</code>.</p>
<p><b>How it was checked</b>: a new test fails the upload twice and expects the third try; all 48 tests pass. Not checked: a real network failure.</p>
<p><b>Decided without me</b>: the wait between tries is 2 seconds, the value that the other jobs use. The other option was a wait that grows with each try.</p>
<h4>${heading}</h4>
<p>1️⃣ ${inline(ask)}.</p>
<p>2️⃣ In the tracker, open the ticket of the export job and send me its number.</p>
<p>Meanwhile I write the test for a full disk.</p>
<p class="last-line">${last}</p>`}]),
  };
};
