// markdown.mjs: turns the Markdown of VOICE.md and INTENT.md into data for the page, so that the page shows no Markdown sign.
// It knows what these two files use: headings, paragraphs, numbered and bulleted lists, quotes, fenced blocks, bold, inline code and links.
// Only an http(s) link stays a link; another target is a path that the page cannot open, so its text stays. In a quote the line breaks stay: the words are verbatim.
// The mark of an assumption of the agent, in English, Russian or Ukrainian, becomes a badge without its parentheses.
const INLINE = /(`+)(?!`)([^]*?[^`])\1(?!`)|\*\*((?:`[^`]*`|[^`])+?)\*\*|\[((?:[^[\]]|\[[^\]]*\])*)\]\(([^()\s]*(?:\([^()\s]*\))?[^()\s]*)\)|[ \t]*\(((?:предположение агента|припущення агента|agent['’]s assumption)(?:[^()]|\([^()]*\))*)\)/g;
const ITEM = /^( *)([-*+]|\d+[.)])[ \t]+/;
const FENCE = /^ *(```+|~~~+)/, HEADING = /^ *(#{1,6})[ \t]+(.*)$/, QUOTE = /^ *>/;
const startsBlock = (line) => FENCE.test(line) || HEADING.test(line) || QUOTE.test(line) || ITEM.test(line);

export function inline(text) {
  const out = []; let at = 0;
  for (const m of text.matchAll(INLINE)) {
    const [all, ticks, code, bold, label, href, assumed] = m;
    if (m.index > at) out.push(text.slice(at, m.index));
    if (ticks) out.push({ code: /^ [^]* $/.test(code) ? code.slice(1, -1) : code });
    else if (bold) out.push({ b: inline(bold) });
    else if (assumed) out.push(' ', { badge: assumed.replaceAll('`', '') });
    else out.push(/^https?:/.test(href) ? { href, inl: inline(label) } : { inl: inline(label) });
    at = m.index + all.length;
  }
  if (at < text.length) out.push(text.slice(at));
  return out;
}

export function markdown(text, verbatim = false) {
  const lines = text.split('\n'), out = []; let i = 0;
  const take = (fits) => { const taken = []; while (i < lines.length && fits(lines[i])) taken.push(lines[i++]); return taken; };
  while (i < lines.length) {
    const line = lines[i], fence = FENCE.exec(line), heading = HEADING.exec(line), item = ITEM.exec(line);
    if (!line.trim()) i++;
    else if (fence) { i++; const body = take((l) => !l.trimStart().startsWith(fence[1])); i++; out.push({ t: 'pre', text: body.join('\n') }); }
    else if (heading) { i++; out.push({ t: 'h', level: heading[1].length, raw: heading[2].trim(), inl: inline(heading[2].trim()) }); }
    else if (QUOTE.test(line)) out.push({ t: 'q', blocks: markdown(take((l) => QUOTE.test(l)).map((l) => l.replace(/^ *> ?/, '')).join('\n'), true) });
    else if (item) out.push(list(item));
    else { i++; const raw = [line, ...take((l) => l.trim() && !startsBlock(l))].map((l) => l.trim()).join(verbatim ? '\n' : ' '); out.push({ t: 'p', raw, inl: inline(raw) }); }
  }
  return out;

  function list([, indent, marker]) {
    const ordered = /\d/.test(marker), items = [];
    const sibling = (l) => { const m = ITEM.exec(l ?? ''); return m && m[1] === indent && /\d/.test(m[2]) === ordered ? m : null; };
    const deeper = (l) => l !== undefined && l.length - l.trimStart().length > indent.length;
    for (let m = sibling(lines[i]); m; m = sibling(lines[i])) {
      const body = [lines[i++].slice(m[0].length)];
      while (i < lines.length) {
        const next = lines.slice(i).find((l) => l.trim());
        if (!lines[i].trim() ? !deeper(next) : !deeper(lines[i]) && startsBlock(lines[i])) break;
        body.push(lines[i++].replace(new RegExp(`^ {0,${m[0].length}}`), ''));
      }
      items.push({ ...(ordered && { n: Number.parseInt(m[2], 10) }), raw: body[0], blocks: markdown(body.join('\n'), verbatim) });
      const blank = i; take((l) => !l.trim()); if (!sibling(lines[i])) i = blank;
    }
    return { t: ordered ? 'ol' : 'ul', items };
  }
}
