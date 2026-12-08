import {chat} from "../exhibits.mjs";

export default (skill) => ({
  start: "name",
  does: "Reads the conversation, finds evidence that the task could aim higher, and ranks at most three bigger versions. Each is tagged with one lens, Speed, Altitude, Depth, or Range, and names a first step. Nothing starts until you pick one.",
  problem: "“How could this be more ambitious?” gets advice that fits any project and uses nothing that happened in the conversation.",
  why: "Each proposal starts from one piece of evidence in your own conversation: a result with its numbers, a decision, a constraint, or a dead end. A lens with no evidence produces no proposal.",
  rules: [
    skill.quote("SKILL.md", "This skill proposes; the user picks."),
    skill.quote("SKILL.md", "Present at most three candidates, ranked by value for effort, best first"),
    skill.quote("SKILL.md", "End the turn with one question: which candidate, if any, to start."),
  ],
  exhibit: chat([
    {who: "you", html: "<p>Write a script that renames my photos in <code>~/Pictures/2025</code> to <code>YYYY-MM-DD_HHMMSS.jpg</code> from EXIF.</p>"},
    {who: "agent", html: "<p>Done: <code>rename_photos.py</code>, uses Pillow, ran on 1,204 files, 3 had no EXIF and were skipped.</p>"},
    {who: "you", html: "<p>Great. I do this every year.</p><p><code>/ambition-lens</code></p>"},
    {who: "agent", html: `
<p><span class="lens">Altitude</span> You said “I do this every year”, so the task recurs. The bigger version: a photo gets its name when you import it, and the yearly rename goes away. First step: start <code>rename_photos.py</code> from a folder action on the import folder, about 30 minutes.</p>
<p><span class="lens">Depth</span> The script skips a photo without EXIF: 3 of 1,204 in this run. That rests on an assumption that nobody checked: such a photo has no other usable date. The raw data: the file creation dates of those 3 photos. The outside judge: you, with the 3 photos open. First step: print the creation date beside each of the 3 names, about 10 minutes.</p>
<p>Which of these, if any, do I start?</p>`},
  ], {note: "The first three turns are a case of the skill's eval set."}),
});
