#!/usr/bin/env -S uv run --script
# /// script
# requires-python = ">=3.10"
# dependencies = []
# ///

from __future__ import annotations

import html
import json
import os
import shutil
import subprocess
import sys
import tempfile
import time
import urllib.parse
from pathlib import Path

SKILL_MD_IN_PUBLIC_OR_PRIVATE_LAYOUT = "skills/**/auditing-skill-best-practices/SKILL.md"
ROOT = next(p for p in Path(__file__).resolve().parents if (p / "skills").is_dir())
SKILL = next(ROOT.glob(SKILL_MD_IN_PUBLIC_OR_PRIVATE_LAYOUT)).parent
SCRIPT = SKILL / "scripts" / "render_review_page.py"
SAMPLE = Path(__file__).resolve().parents[1] / "fixtures" / "review" / "findings-violating.json"
MAC_CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
NEW_AFTER = "Fills PDF forms from a JSON mapping. Use when a PDF form must be filled."
HAND = "Hand-written instruction.\n"
REASON = "Constants here are self-explanatory."
NESTED = "Filing to the tracker is the documented purpose."
QUESTION = "Why does this date line matter?"

FAILURES: list[str] = []


def check(condition: bool, message: str) -> None:
    print(("ok   " if condition else "FAIL ") + message)
    if not condition:
        FAILURES.append(message)


def chrome_bin() -> str | None:
    for candidate in (os.environ.get("CHROME_BIN"), MAC_CHROME if Path(MAC_CHROME).exists() else None,
                      shutil.which("google-chrome"), shutil.which("chromium")):
        if candidate:
            return candidate
    return None


CHROME_READS_COMMANDS_FROM_FD = 3
CHROME_WRITES_REPLIES_TO_FD = 4
CDP_MESSAGE_END = b"\0"


class Browser:
    def __init__(self, binary: str, profile: Path) -> None:
        to_chrome_r, self.to_chrome = os.pipe()
        self.from_chrome, from_chrome_w = os.pipe()

        def fds() -> None:
            os.dup2(to_chrome_r, CHROME_READS_COMMANDS_FROM_FD)
            os.dup2(from_chrome_w, CHROME_WRITES_REPLIES_TO_FD)

        self.proc = subprocess.Popen(
            [binary, "--headless=new", "--remote-debugging-pipe", f"--user-data-dir={profile}", "--no-first-run",
             "--no-default-browser-check", "--disable-extensions", "--disable-gpu", "about:blank"],
            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, preexec_fn=fds,
            pass_fds=(CHROME_READS_COMMANDS_FROM_FD, CHROME_WRITES_REPLIES_TO_FD))
        os.close(to_chrome_r)
        os.close(from_chrome_w)
        self.reader = os.fdopen(self.from_chrome, "rb")
        self.next_id = 0
        self.events: list[dict] = []
        self.session: str | None = None

    def send(self, method: str, params: dict | None = None, session: bool = True) -> dict:
        self.next_id += 1
        message = {"id": self.next_id, "method": method, "params": params or {}}
        if session and self.session:
            message["sessionId"] = self.session
        os.write(self.to_chrome, json.dumps(message).encode() + CDP_MESSAGE_END)
        buffer = b""
        while True:
            chunk = self.reader.read1(65536)
            if not chunk:
                raise RuntimeError(f"Chrome closed the pipe during {method}")
            buffer += chunk
            while b"\0" in buffer:
                raw, buffer = buffer.split(b"\0", 1)
                reply = json.loads(raw)
                if reply.get("id") == self.next_id:
                    if "error" in reply:
                        raise RuntimeError(f"{method}: {reply['error']}")
                    return reply.get("result", {})
                self.events.append(reply)

    def js(self, expression: str) -> object:
        result = self.send("Runtime.evaluate", {"expression": expression, "returnByValue": True, "awaitPromise": True})
        if "exceptionDetails" in result:
            raise RuntimeError(f"page script failed: {result['exceptionDetails'].get('exception', {}).get('description')}: {expression[:80]}")
        return result["result"].get("value")

    def wait_loaded(self) -> None:
        for _ in range(100):
            if self.js("document.readyState === 'complete' && !!document.querySelector('.question')"):
                return
            time.sleep(0.1)
        raise RuntimeError("the page did not finish loading in 10 s")

    def close(self) -> None:
        self.proc.kill()
        self.proc.wait()


CARD = "Array.from(document.querySelectorAll('article.question')).find(c => c.querySelector('.qid').textContent === {rid!r})"


DESKTOP = {"width": 1200, "height": 800, "deviceScaleFactor": 1, "mobile": False}
RESET = "document.getElementById('resetReview').click(); document.getElementById('resetConfirm').click()"
CANCEL_RESET = """(() => { document.getElementById('resetReview').click();
  const dialog = document.getElementById('resetDialog'), text = dialog.open ? dialog.textContent : 'no dialog';
  document.getElementById('resetCancel').click(); return text; })()"""
PRESS_AND_TELL_FOCUS = """(b => { b.focus(); b.click(); const a = document.activeElement;
  return (a.closest('article.question')?.querySelector('.qid').textContent ?? '') + ' ' + (a.dataset.value ?? a.className); })"""


TWINS = """(() => { const seen = {};
  document.querySelectorAll('article.question :is(button, a, textarea, summary)').forEach(n => {
    const name = n.getAttribute('aria-label') ?? n.textContent; seen[name] = (seen[name] ?? 0) + 1; });
  return Object.keys(seen).filter(name => seen[name] > 1); })()"""
WORST_CONTRAST_AND_SMALLEST_TEXT = """(() => {
  const rgba = s => (s.match(/(?:rgba?|color)\\([^)]+\\)/g) ?? []).map(c => { const n = c.match(/[\\d.]+/g).map(Number);
    return c.startsWith('color') ? [n[0] * 255, n[1] * 255, n[2] * 255, n[3] ?? 1] : [n[0], n[1], n[2], n[3] ?? 1]; });
  const over = (t, b) => [0, 1, 2].map(i => t[i] * t[3] + b[i] * (1 - t[3]));
  const lum = c => { const [r, g, b] = c.map(v => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * r + .7152 * g + .0722 * b; };
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
  const behind = e => { const layers = []; for (let n = e; n; n = n.parentElement) { const s = getComputedStyle(n); layers.unshift([rgba(s.backgroundColor)[0], rgba(s.backgroundImage)]); }
    return layers.reduce((under, [flat, stops]) => { under = under.map(b => over(flat, b)); return stops.length ? under.flatMap(b => stops.map(s => over(s, b))).slice(-200) : under; }, [[255, 255, 255]]); };
  const worst = (color, e) => Math.min(...behind(e).map(b => ratio(over(color, b), b)));
  const low = new Set(), sizes = [], texts = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (texts.nextNode()) { const e = texts.currentNode.parentElement;
    if (!texts.currentNode.data.trim() || !e.checkVisibility() || e.closest('script, option, button:disabled')) continue;
    const s = getComputedStyle(e), size = parseFloat(s.fontSize), alpha = [...function* () { for (let n = e; n; n = n.parentElement) yield +getComputedStyle(n).opacity; }()].reduce((a, b) => a * b);
    const [r, g, b, a] = rgba(s.color)[0]; sizes.push(size);
    if (worst([r, g, b, a * alpha], e) < 4.5) low.add(e.className || e.tagName); }
  const fields = [...document.querySelectorAll('textarea, select')].filter(e => e.checkVisibility());
  return {low: [...low], size: Math.min(...sizes), fields: fields.length,
          border: Math.min(...fields.map(e => Math.min(worst(rgba(getComputedStyle(e).borderTopColor)[0], e), worst(rgba(getComputedStyle(e).borderTopColor)[0], e.parentElement))))}; })()"""


STAMP_DRAWN_AND_IMAGE_REFUSED = """(async () => {
  const refused = [], stamp = document.querySelector('.question[data-mark="accept"] .q-top .q-state'), drawn = getComputedStyle(stamp).maskImage;
  document.addEventListener('securitypolicyviolation', e => refused.push(e.effectiveDirective));
  stamp.style.setProperty('--stamp-ink-streaks', 'url(data:image/gif;base64,R0lGODlhAQABAAAAACwAAAAAAQABAAA=)');
  for (let i = 0; i < 50 && !refused.length; i++) await new Promise(r => setTimeout(r, 20));
  stamp.style.removeProperty('--stamp-ink-streaks');
  return [drawn.split('(')[0], [...new Set(refused)]]; })()"""
STORED_FOLDS_AND_DECISION = """(id => { const key = Object.keys(localStorage).find(k => k.startsWith('skill-audit-review:'));
  const state = JSON.parse(localStorage.getItem(key)); return [state.folded, state[id.replace('card-', '')], id.replace('card-', '')]; })"""
SHOWN_AS = "(() => [document.getElementById('exportPreview'), document.getElementById('exportText')].map(n => n.checkVisibility()))()"
MARKUP = '<img src="x" onerror="window.markupRan = true"> <b>bold</b> <!-- note --> `code` &amp; **strong** <script>window.markupRan = true</script>'
USE_IN_FRAME = """<script>addEventListener('load', async () => {
  await new Promise(r => setTimeout(r, 100));
  document.querySelectorAll('.nav-item')[5].click();
  const landed = document.querySelector('.question.flash, .also-item.flash').getBoundingClientRect().top - document.querySelector('header').offsetHeight;
  document.querySelector('.act-accept:enabled').click();
  const count = () => document.getElementById('exportCount').textContent, press = id => { const b = document.getElementById(id); if (b.checkVisibility()) b.click(); };
  const accepted = count(); press('resetReview'); press('resetConfirm');
  parent.postMessage({landed, accepted, reset: count()}, '*'); })</script>"""


def used_in_sandboxed_frame(browser: Browser, host: Path, source: str) -> dict | None:
    host.write_text("<!doctype html><script>onmessage = e => { window.got = e.data; }</script>"
                    f'<iframe sandbox="allow-scripts" width="1200" height="800" {source}></iframe>', encoding="utf-8")
    browser.send("Page.navigate", {"url": host.as_uri()})
    for _ in range(50):
        if got := browser.js("window.got ?? null"):
            return got
        time.sleep(0.1)
    return None


def click(browser: Browser, rid: str, action: str) -> None:
    browser.js(f"({CARD.format(rid=rid)}).querySelector('button.act-{action}').click()")


def undecide_so_its_section_stays_listed(browser: Browser, accepted: str) -> None:
    click(browser, accepted, "accept")


def type_into(browser: Browser, textarea_js: str, value: str) -> None:
    browser.js(f"(() => {{ const box = {textarea_js}; box.value = {json.dumps(value)};"
               " box.dispatchEvent(new Event('input', {bubbles: true})); })()")


def snapshot(browser: Browser) -> dict:
    return browser.js(f"""(() => {{
      const find = rid => Array.from(document.querySelectorAll('article.question')).find(c => c.querySelector('.qid').textContent === rid);
      const pressed = rid => Array.from(find(rid).querySelectorAll('.q-actions button[aria-pressed="true"]')).map(b => b.dataset.value);
      const bp15 = find('BP-15');
      return {{bp07: pressed('BP-07'), bp15: pressed('BP-15'), bp26: pressed('BP-26'),
              edit: bp15.querySelector('.inline-edit-text')?.value ?? bp15.querySelector('.q-source p.step')?.textContent ?? '', editHidden: !bp15.querySelector('.inline-editor'),
              comment: bp15.querySelector('textarea[id^="comment-"]').value,
              instruction: document.getElementById('exportText').value,
              notice: !document.getElementById('exportEdited').hidden,
              count: document.getElementById('exportCount').textContent}};
    }})()""")


def main() -> int:
    binary = chrome_bin()
    if not binary:
        print("no browser: set CHROME_BIN; the browser test cannot run", file=sys.stderr)
        return 2
    with tempfile.TemporaryDirectory() as raw:
        tmp = Path(raw).resolve()
        page = tmp / "review.html"
        findings = json.loads(SAMPLE.read_text(encoding="utf-8"))
        bp55_failure = next(f for f in findings["failures"] if f["rule"] == "BP-55")
        findings["failures"].append({**bp55_failure, "location": "references/api.md:40"})
        next(r for r in findings["rules"] if r["id"] == "OS-15")["status"] = "fail"
        findings["failures"].append({"rule": "OS-15", "location": "SKILL.md:15", "why": "Undisclosed actions surprise the user.",
                                     "evidence": "SKILL.md:15 files to a tracker the description never names.", "fix_ref": "BP-15"})
        sample = tmp / "findings.json"
        sample.write_text(json.dumps(findings), encoding="utf-8")
        result = subprocess.run(["uv", "run", "--quiet", "--script", str(SCRIPT), str(sample), str(page)],
                                capture_output=True, text=True, check=False)
        if result.returncode != 0:
            print(f"render failed: {result.stderr}", file=sys.stderr)
            return 1
        browser = Browser(binary, tmp / "profile")
        try:
            try:
                targets = browser.send("Target.getTargets", session=False)["targetInfos"]
                target = next(t["targetId"] for t in targets if t["type"] == "page")
                browser.session = browser.send("Target.attachToTarget", {"targetId": target, "flatten": True}, session=False)["sessionId"]
                browser.send("Runtime.enable")
                browser.send("Page.enable")
                browser.send("Emulation.setDeviceMetricsOverride", DESKTOP)
                browser.send("Page.navigate", {"url": page.as_uri()})
                browser.wait_loaded()
            except (RuntimeError, OSError, StopIteration) as error:
                print(f"browser did not start: {error}; the browser test cannot run", file=sys.stderr)
                return 2

            titles = browser.js("""(() => ({
              cards: Array.from(document.querySelectorAll('article.question')).map(c => c.querySelector('.qid').textContent + ' ' + c.querySelector('.q-title').textContent),
              nav: Array.from(document.querySelectorAll('.nav-text')).map(n => n.textContent)}))()""")
            check("BP-55 Fully qualified MCP tool names · SKILL.md:15" in titles["cards"]
                  and "BP-55 Fully qualified MCP tool names · references/api.md:40" in titles["cards"]
                  and any(t.endswith("BP-55 Fully qualified MCP tool names · api.md:40") for t in titles["nav"])
                  and "BP-07 `name` avoids reserved words" in titles["cards"],
                  f"a rule failing twice shows each location in its card and sidebar titles, a single failure shows none (got {titles})")

            click(browser, "BP-07", "accept")
            click(browser, "BP-15", "edit")
            type_into(browser, f"({CARD.format(rid='BP-15')}).querySelector('.inline-edit-text')", NEW_AFTER)
            browser.js(f"({CARD.format(rid='BP-15')}).querySelector('.save-edit').click()")
            type_into(browser, f"({CARD.format(rid='BP-15')}).querySelector('textarea[id^=\"comment-\"]')", "Keep it short.")
            click(browser, "BP-43", "reject")
            type_into(browser, f"({CARD.format(rid='BP-43')}).querySelector('textarea[id^=\"comment-\"]')", REASON)
            click(browser, "BP-21", "accept")
            check(browser.js(f"({CARD.format(rid='BP-21')}).dataset.mark") == "accept", "a decision switches straight to another one, here Accept")
            stamp = browser.js(STAMP_DRAWN_AND_IMAGE_REFUSED)
            check(stamp == ["repeating-linear-gradient", ["img-src"]],
                  f"a gradient draws the ink streaks of a stamp, and the policy of the page refuses an image there (got {stamp})")
            click(browser, "BP-21", "reject")
            before = snapshot(browser)
            text = before["instruction"]
            check(before["bp07"] == ["accept"] and before["bp15"] == ["edit"] and before["count"] == "4",
                  f"BP-07 accepted, BP-15 edited, BP-43 rejected with a reason, BP-21 without: export count 4 (got {before['bp07']}, {before['bp15']}, {before['count']})")
            check("BP-07" in text and "BP-15" in text and "[edited by the reviewer]" in text and NEW_AFTER in text
                  and "Keep it short." in text and "BP-26" not in text,
                  "live instruction lists the accepted and edited fixes, with the new After and the comment, and not the unreviewed BP-26")
            check("Resolves: BP-15, OS-03, OS-15 (SKILL.md:15)" in text,
                  "Resolves names the location of a resolved failure found elsewhere, not of one at the same place")
            rejected = text.split("Do not apply them.")[-1]
            check("BP-43" in rejected and "[rejected by the reviewer]" in rejected and REASON in rejected
                  and "BP-21" in rejected and "   Reviewer reason: none given" in rejected,
                  "a rejected fix goes in as one not to apply, with its comment as the reason or with none given")
            check("Stop after this summary and offer," in text.rstrip().splitlines()[-1]
                  and "Offer to rerun the audit on request." in text and "Do not run an audit, mechanical checker" in text,
                  "instruction ends with application summary, optional re-audit offer, and stop")

            browser.send("Page.reload")
            browser.wait_loaded()
            after = snapshot(browser)
            check(after == before, f"marks, edit, comment, and instruction survive a reload (diff: "
                  f"{ {k: after[k] for k in after if after[k] != before[k]} })")

            browser.js("document.querySelector('[data-syntax-mode=\"edit\"]').click()")
            type_into(browser, "document.getElementById('exportText')", HAND)
            click(browser, "BP-26", "accept")
            edited = snapshot(browser)
            check(edited["instruction"] == HAND and edited["notice"] and edited["count"] == "5",
                  "a hand-edited instruction is kept when another fix is accepted, with the edited notice")
            browser.send("Page.reload")
            browser.wait_loaded()
            reloaded = snapshot(browser)
            check(reloaded["instruction"] == HAND and reloaded["notice"] and reloaded["bp26"] == ["accept"],
                  "the hand-edited instruction and the new mark survive a reload")
            browser.js("document.getElementById('exportRebuild').click()")
            rebuilt = snapshot(browser)
            check(rebuilt["instruction"] != HAND and "BP-26" in rebuilt["instruction"] and not rebuilt["notice"],
                  "Rebuild restores the built instruction, now with BP-26")
            browser.send("Page.reload")
            browser.wait_loaded()
            check(snapshot(browser)["instruction"] == rebuilt["instruction"], "after Rebuild a reload shows the built instruction")

            unfolded = browser.js(f"{STORED_FOLDS_AND_DECISION}({CARD.format(rid='BP-07')}.id)")
            browser.js(f"({CARD.format(rid='BP-07')}).querySelector('button.fold-card').click()")
            check(browser.js(f"({CARD.format(rid='BP-07')}).classList.contains('folded')"), "the footer Fold button folds a handled card")
            stored = browser.js(f"{STORED_FOLDS_AND_DECISION}({CARD.format(rid='BP-07')}.id)")
            check(stored[0] == {**unfolded[0], stored[2]: True} and stored[1] == unfolded[1] and stored[1]["mark"] == "accept",
                  f"a fold is stored apart from the decision on the card, which stays as it was (got {unfolded}, then {stored})")
            colours = browser.js(f"[getComputedStyle({CARD.format(rid='BP-07')}).backgroundColor,"
                                 f" getComputedStyle({CARD.format(rid='BP-43')}).backgroundColor,"
                                 f" getComputedStyle({CARD.format(rid='BP-52')}).backgroundColor]")
            check(len(set(colours)) == 3, f"accepted, rejected, and open cards each have their own background (got {colours})")

            def reload() -> None:
                browser.send("Page.reload")
                browser.wait_loaded()

            bp07_folded = f"({CARD.format(rid='BP-07')}).classList.contains('folded')"
            folds = "Array.from(document.querySelectorAll('article.question')).map(c => c.classList.contains('folded'))"
            reload()
            check(browser.js(bp07_folded), "a folded card stays folded after a reload")
            browser.js("document.getElementById('collapseAll').click()")
            reload()
            check(all(browser.js(folds)), "Collapse all survives a reload")
            browser.js("document.getElementById('expandAll').click()")
            reload()
            check(not any(browser.js(folds)), "Expand all survives a reload")
            browser.js(f"({CARD.format(rid='BP-07')}).querySelector('button.fold-card').click()")
            browser.js("Array.from(document.querySelectorAll('.nav-item')).find(b => b.querySelector('.nav-text').textContent.includes('BP-07 ')).click()")
            reload()
            check(not browser.js(bp07_folded), "a sidebar click unfolds a folded card, and that survives a reload")
            groups = """Object.fromEntries(Array.from(document.querySelectorAll('.nav-group')).map(g =>
              [g.querySelector('.nav-row .nav-text').textContent.split(' ')[1],
               Array.from(g.querySelectorAll('.nav-refs .nav-text')).map(t => t.textContent.split(' ')[0])]))"""
            toggle = "Array.from(document.querySelectorAll('.nav-group')).find(g => g.querySelector('.nav-row .nav-text').textContent.includes('BP-07 ')).querySelector('.nav-toggle')"
            nested = browser.js(groups)
            check(nested.get("BP-07") == ["BP-05"] and nested.get("BP-15") == ["OS-03", "OS-15"]
                  and not browser.js("Array.from(document.querySelectorAll('#nav > .nav-item.is-ref')).length"),
                  f"the sidebar lists each finding a shared edit fixes indented under its owner (got {nested})")
            browser.js(f"{toggle}.click()")
            reload()
            check(browser.js(groups).get("BP-07") == [] and browser.js(f"{toggle}.getAttribute('aria-expanded')") == "false",
                  "the owner's toggle hides its nested findings, and that survives a reload")
            browser.js(f"{toggle}.click()")
            check(browser.js(groups).get("BP-07") == ["BP-05"], "the toggle shows them again")
            browser.js(f"{toggle}.click()")
            browser.js(f"({CARD.format(rid='BP-07')}).querySelector('button.fold-card').click()")

            ref = "Array.from(document.querySelectorAll('.also-item')).find(d => d.querySelector('.qid').textContent === 'OS-15')"
            browser.js(f"{ref}.querySelector('button.act-reject').click()")
            type_into(browser, f"{ref}.querySelector('textarea')", NESTED)
            text = snapshot(browser)["instruction"]
            check("Resolves: BP-15, OS-03\n" in text and "OS-15 No hidden" in text.split("Do not apply them.")[-1] and NESTED in text,
                  "a nested finding rejected with a reason leaves Resolves and joins the rejected list with its reason")
            browser.send("Page.reload")
            browser.wait_loaded()
            check(browser.js(f"{ref}.dataset.mark") == "reject" and NESTED in snapshot(browser)["instruction"],
                  "the nested rejection and its reason survive a reload")

            card = {rid: f"({CARD.format(rid=rid)})" for rid in ("BP-07", "BP-26", "BP-52", "BP-53")}
            focus = [browser.js(f"{PRESS_AND_TELL_FOCUS}({card['BP-52']}.querySelector('{control}'))") for control in
                     (".act-accept", ".fold-card", ".chev", ".act-edit", ".save-edit")]
            check(focus == ["BP-52 accept", "BP-52 chev", "BP-52 chev", "BP-52 code inline-edit-text", "BP-52 edit"],
                  f"focus stays in the card after a decision, a fold, and a saved edit (got {focus})")
            undecide_so_its_section_stays_listed(browser, accepted="BP-26")
            folded_bp07_in_nav = "document.querySelector('.nav-item')"
            others = [browser.js(f"{PRESS_AND_TELL_FOCUS}({folded_bp07_in_nav})")]
            browser.js("document.querySelector('.also-item summary').click()")
            others += [browser.js(f"{PRESS_AND_TELL_FOCUS}({control})") for control in
                      ("document.querySelector('.nav-toggle')", "document.querySelector('.section-head .chev')",
                       "document.querySelector('.section-head .chev')", "document.querySelector('.also-item button.act-reject')",
                       "document.querySelector('.also-item button.act-reject')")]
            check(others == ["BP-07 chev", " chev nav-toggle", " chev", " chev", "BP-07 act-reject", "BP-07 act-reject"],
                  f"focus stays on a sidebar toggle, a section's chevron, and a nested Reject, and a sidebar click moves it to the card (got {others})")
            browser.js("(f => { f.value = 'none'; f.dispatchEvent(new Event('change')); })(document.getElementById('filter-state'))")
            left = browser.js(f"{PRESS_AND_TELL_FOCUS}({card['BP-53']}.querySelector('.act-accept'))")
            check(left.strip() not in ("", "BP-53 accept") and not browser.js(f"!!{card['BP-53']}"),
                  f"when the filter takes the decided card away, focus goes to a control that is still there (got {left!r})")
            browser.js("document.querySelector('.section.level-should .section-head .chev').click()")
            last = ""
            for _ in range(browser.js("document.querySelectorAll('.section.level-must .question').length")):
                last = browser.js(f"{PRESS_AND_TELL_FOCUS}(document.querySelector('.section.level-must .question .q-footer .act-reject'))")
            check(last == " chev", f"when only a collapsed section is left, focus goes to its chevron (got {last!r})")
            browser.js("document.querySelector('.section.level-should .section-head .chev').click()")
            browser.js("(f => { f.value = ''; f.dispatchEvent(new Event('change')); })(document.getElementById('filter-state'))")
            for rid in ("BP-07", "BP-26", "BP-52", "BP-53"):
                click(browser, rid, "edit")
            legible = browser.js(WORST_CONTRAST_AND_SMALLEST_TEXT)
            check(legible["fields"] > 6 and legible["border"] >= 3 and legible["size"] >= 12 and not legible["low"],
                  f"with open, accepted, edited, and rejected cards, text has 4.5:1 and 12 px, field borders have 3:1 (got {legible})")
            twins = browser.js(TWINS)
            check(not twins, f"no two controls on the cards share a name, with four editors open too (got {twins})")
            landed = browser.js("""(() => { document.querySelectorAll('.nav-item')[5].click();
              return document.querySelector('.question.flash, .also-item.flash').getBoundingClientRect().top - document.querySelector('header').offsetHeight; })()""")
            check(abs(landed - 16) < 2, f"a sidebar click puts the card 16 px under the header (got {landed})")
            copied = browser.js("""(async () => { const b = document.getElementById('copyBottom'), was = b.textContent;
              Object.defineProperty(navigator, 'clipboard', {configurable: true, value: {writeText: async () => {}}});
              b.click(); await new Promise(r => setTimeout(r, 100)); return [was, b.textContent]; })()""")
            check(copied == ["Copy instruction", "Copied"], f"the pressed Copy button itself says the text was copied (got {copied})")
            refused = browser.js("""(async () => { const b = document.getElementById('copyTop');
              b.focus(); scrollTo(0, document.documentElement.scrollHeight); const y = scrollY;
              navigator.clipboard.writeText = async () => { throw new Error('refused'); }; document.execCommand = () => true;
              b.click(); await new Promise(r => setTimeout(r, 100));
              return [b.textContent, document.activeElement.id, scrollY - y, document.getElementById('exportText').hidden]; })()""")
            check(refused == ["Copied", "copyTop", 0, True],
                  f"when a sandboxed frame refuses the clipboard, the fallback copies without a jump or a lost focus (got {refused})")
            browser.send("Emulation.setDeviceMetricsOverride", {"width": 390, "height": 800, "deviceScaleFactor": 1, "mobile": True})
            phone = browser.js("""(() => { const t = document.getElementById('sideToggle'), nav = document.getElementById('nav');
              const seen = [nav.checkVisibility()]; t.click(); seen.push(nav.checkVisibility(), t.getAttribute('aria-expanded'));
              t.click(); seen.push(document.documentElement.scrollWidth); return seen; })()""")
            browser.js("(f => { f.value = 'reject'; f.dispatchEvent(new Event('change')); })(document.getElementById('filter-state'))")
            last = ""
            for _ in range(browser.js("document.querySelectorAll('.question').length")):
                last = browser.js(f"{PRESS_AND_TELL_FOCUS}(document.querySelector('.question .q-footer .act-reject'))")
            left = browser.js("[document.querySelectorAll('.question').length, document.getElementById('filter-state').checkVisibility()]")
            check(last == " chev side-toggle" and left == [0, False],
                  f"when no card is left on a phone that hides the filters, focus goes to the button that opens them (got {last!r}, {left})")
            browser.js("(f => { f.value = ''; f.dispatchEvent(new Event('change')); })(document.getElementById('filter-state'))")
            browser.send("Emulation.setDeviceMetricsOverride", DESKTOP)
            check(phone == [False, True, "true", 390] and browser.js("document.getElementById('nav').checkVisibility()"),
                  f"on a phone the failure list opens on request and nothing overflows; on a desktop it always shows (got {phone})")

            first = browser.js(CANCEL_RESET)
            check("earlier round" not in first, f"a first-round page's Reset says nothing about earlier rejections (got {first!r})")
            check(snapshot(browser)["bp07"] == ["accept"], "Reset review asks first; cancelling keeps every decision")
            browser.js(RESET)
            cleared = snapshot(browser)
            check(cleared["bp07"] == [] and cleared["bp15"] == [] and cleared["count"] == "0" and not cleared["instruction"]
                  and not cleared["notice"], f"confirmed Reset review clears decisions, edits, comments, and the instruction (got {cleared})")
            browser.send("Page.reload")
            browser.wait_loaded()
            check(snapshot(browser)["count"] == "0" and browser.js(f"{ref}.dataset.mark") == "" and not any(browser.js(folds))
                  and browser.js(groups).get("BP-07") == ["BP-05"],
                  "the reset, folded BP-07 and its folded sidebar group opened again included, survives a reload")

            seen = [browser.js(SHOWN_AS)]
            browser.js("document.querySelector('[data-syntax-mode=\"edit\"]').click()")
            seen.append(browser.js(SHOWN_AS))
            type_into(browser, "document.getElementById('exportText')", MARKUP)
            browser.js("document.querySelector('[data-syntax-mode=\"preview\"]').click()")
            seen.append(browser.js(SHOWN_AS))
            markup = browser.js("""(async () => { const pre = document.getElementById('exportPreview'); await new Promise(r => setTimeout(r, 100));
              return [pre.textContent, [...new Set([...pre.querySelectorAll('*')].map(n => n.tagName))], window.markupRan ?? false]; })()""")
            check(markup == [MARKUP, ["SPAN"], False], f"the preview shows markup in the instruction as text and never builds or runs it (got {markup})")
            selected = browser.js("""(async () => { Object.defineProperty(navigator, 'clipboard', {configurable: true, value: {writeText: async () => { throw new Error('refused'); }}});
              document.execCommand = () => false; document.getElementById('copyTop').click(); await new Promise(r => setTimeout(r, 100));
              const box = document.getElementById('exportText'); return document.activeElement === box && box.value.slice(box.selectionStart, box.selectionEnd); })()""")
            seen.append(browser.js(SHOWN_AS))
            check(seen == [[True, False], [False, True], [True, False], [False, True]] and selected == MARKUP,
                  f"the instruction shows as a preview, and its text field shows in Edit mode or, all selected, when no copy works (got {seen}, {selected!r})")
            browser.js("document.getElementById('exportRebuild').click(); document.querySelector('[data-syntax-mode=\"preview\"]').click()")

            type_into(browser, f"({CARD.format(rid='BP-26')}).querySelector('textarea[id^=\"comment-\"]')", QUESTION)
            asked = snapshot(browser)
            lines = asked["instruction"].rstrip().splitlines()
            check(asked["count"] == "1" and asked["bp26"] == [] and lines[2].startswith("1. BP-26 ") and "[question from the reviewer]" in asked["instruction"]
                  and QUESTION in asked["instruction"] and "Do not apply their fixes." in asked["instruction"]
                  and "Proposed After" in asked["instruction"] and lines[-1].endswith("exports again.") and "Change no files." in lines[-1],
                  f"a comment on an undecided fix exports as a question with its finding, and a questions-only export changes no files (got {asked})")
            click(browser, "BP-07", "accept")
            mixed = snapshot(browser)["instruction"]
            check("answer any question it asks" in mixed and QUESTION in mixed and "Do not run an audit, mechanical checker" in mixed.rstrip().splitlines()[-1]
                  and "Answer the reviewer's questions, if any, then briefly report" in mixed,
                  "with a fix to apply, the question stays and answers precede the completion summary without an audit")
            browser.js(RESET)

            prior = json.loads(SAMPLE.read_text(encoding="utf-8"))
            next(f for f in prior["failures"] if f["rule"] == "BP-43")["reviewer_reason"] = REASON
            card_and_nested_finding = ("BP-52", "BP-05")
            prior["failures"] += [dict(f) for f in prior["failures"] if f["rule"] in card_and_nested_finding]
            (tmp / "prior.json").write_text(json.dumps(prior), encoding="utf-8")
            result = subprocess.run(["uv", "run", "--quiet", "--script", str(SCRIPT), str(tmp / "prior.json"), str(tmp / "prior.html")],
                                    capture_output=True, text=True, check=False)
            check(result.returncode == 0, f"a page with reviewer_reason renders (stderr: {result.stderr.strip()})")
            browser.send("Page.navigate", {"url": (tmp / "prior.html").as_uri()})
            browser.wait_loaded()
            card43 = CARD.format(rid="BP-43")
            names = browser.js("Array.from(document.querySelectorAll('.act-accept')).map(b => b.getAttribute('aria-label'))")
            twins = browser.js(TWINS)
            check("Accept BP-52 references/doc2.md" in names and "Accept BP-52 references/doc2.md (2)" in names and not twins,
                  f"two failures of one rule at one place have their own names (twins {twins}, got {names})")
            seen = browser.js(f"""(() => {{ const c = {card43};
              return {{mark: c.dataset.mark, comment: c.querySelector('textarea[id^="comment-"]').value,
                      accept: c.querySelector('button.act-accept').disabled, edit: c.querySelector('button.act-edit').disabled,
                      reject: c.querySelector('button.act-reject').disabled, shown: c.textContent.includes({json.dumps(REASON)}),
                      instruction: document.getElementById('exportText').value}}; }})()""")
            check(seen["mark"] == "reject" and seen["comment"] == REASON and not seen["accept"] and not seen["edit"] and not seen["reject"]
                  and seen["shown"], f"a reviewer_reason card starts rejected with the reason, Accept and Edit still on (got {seen})")
            check("BP-43" in seen["instruction"] and REASON in seen["instruction"] and "Do not apply them." in seen["instruction"],
                  "the export carries the earlier rejection and its reason on to the next round")
            check("Stop after this summary and offer," in seen["instruction"].rstrip().splitlines()[-1]
                  and "Offer to rerun the audit on request." in seen["instruction"],
                  "the rejection-only export stops without an audit")
            asked_text = browser.js(CANCEL_RESET)
            check("Rejections from an earlier round stay rejected." in asked_text,
                  f"on a page with earlier rejections, Reset says they stay (got {asked_text!r})")
            click(browser, "BP-43", "accept")
            flipped = browser.js(f"""(() => ({{mark: ({card43}).dataset.mark, comment: ({card43}).querySelector('textarea[id^="comment-"]').value,
              instruction: document.getElementById('exportText').value}}))()""")
            check(flipped["mark"] == "accept" and flipped["comment"] == "" and "1. BP-43 " in flipped["instruction"]
                  and "[rejected by the reviewer]" not in flipped["instruction"] and REASON not in flipped["instruction"],
                  f"Accept switches an earlier rejection straight to a fix to apply, and the old reason does not travel along (got {flipped})")
            click(browser, "BP-43", "accept")
            check("BP-43" not in snapshot(browser)["instruction"], "un-accepting leaves it undecided and out of the export")
            browser.js(RESET)
            click(browser, "BP-43", "reject")
            check("BP-43" not in snapshot(browser)["instruction"], "un-rejecting drops it from the export")
            browser.js(RESET)
            check(browser.js(f"({card43}).dataset.mark") == "reject", "Reset review restores the earlier rejection")

            framed = page.read_text(encoding="utf-8") + USE_IN_FRAME
            for kind, source in (("srcdoc", f'srcdoc="{html.escape(framed)}"'), ("data:", f'src="data:text/html;charset=utf-8,{urllib.parse.quote(framed)}"')):
                used = used_in_sandboxed_frame(browser, tmp / "host.html", source)
                check(used is not None and abs(used["landed"] - 16) < 2, f"in a sandboxed {kind} frame a sidebar click still scrolls to its card (got {used})")
                check(used is not None and [used["accepted"], used["reset"]] == ["1", "0"],
                      f"in a sandboxed {kind} frame, which ignores window.confirm, Reset still asks and resets (got {used})")

            errors = [e for e in browser.events if e.get("method") == "Runtime.exceptionThrown"
                      or (e.get("method") == "Runtime.consoleAPICalled" and e["params"].get("type") == "error")]
            check(not errors, f"no console error or exception (got {[e['method'] for e in errors]})")
        finally:
            browser.close()

    print(f"\n{'FAILED' if FAILURES else 'PASSED'}: {len(FAILURES)} failure(s)")
    return 1 if FAILURES else 0


if __name__ == "__main__":
    sys.exit(main())
