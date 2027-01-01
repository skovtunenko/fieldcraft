// Keep comments out of the body of the code that this repository runs.
//
// A comment may stand only in the file header, before the first line of code. A test file has no header either.
// The file comment-debt.json of the one skill that has older comments holds their hashes; that debt only shrinks.
// .mise/comment-exempt.json holds, by reason, the path parts of the code that the rule leaves out.
// The scanners read just enough of each language to tell a comment from a string, a template, a regular expression or a heredoc.
//
// check_comments.mjs               fail on a new comment, or on debt that is already paid
// check_comments.mjs --lower       drop the paid debt from the file
// check_comments.mjs --list PATH   print the comments that are left under PATH
import {execFileSync} from "node:child_process";
import {createHash} from "node:crypto";
import {existsSync, lstatSync, readFileSync, writeFileSync} from "node:fs";
import path from "node:path";
import {parseArgs} from "node:util";

const DEBT = "comment-debt.json";
const EXEMPT_PATH_PARTS_BY_REASON = ".mise/comment-exempt.json";
export const TEST_FILE = /(?:^|\/)test[_-][^/]*$|\.(?:test|suite)\.[^/.]+$/;
const SCRIPT_METADATA = /^# \/\/\/ script\n(?:#.*\n)*?# \/\/\/$/gm;
const DIRECTIVE = new RegExp(
  String.raw`^(?:(?:#|//|/\*|<!--)\s*(?:!|MISE\b|USAGE\b|/// |noqa\b|type: ignore|fmt: |ruff: |pragma: |nosec\b|shellcheck |eslint-|@ts-|biome-ignore|go:|[@#]__PURE__|# sourceMappingURL|SPDX-|@license)`
  + String.raw`|<!--[\p{L}\p{N}_:.\-]+-->|/\*[A-Z_]+\*/)`, "u");

const anyOf = (...parts) => new RegExp(parts.map((part) => part.source).join("|"), "uy");
const BLANK = /(?<blank>\s+)/;
const OTHER = /(?<mark>[\s\S])/;
const SLASH_COMMENT = /(?<comment>\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|$))/;
const LINE_STRING = /"(?:\\[\s\S]|[^"\\\n])*"|'(?:\\[\s\S]|[^'\\\n])*'/;

function* tokens(source, patternNow) {
  for (let at = 0; at < source.length;) {
    const pattern = patternNow();
    pattern.lastIndex = at;
    const match = pattern.exec(source);
    at = pattern.lastIndex;
    yield {at: match.index, text: match[0], ...match.groups};
  }
}

const flat = (pattern) => function* (source) {
  for (const {at, blank, comment} of tokens(source, () => pattern)) if (!blank) yield [at, comment];
};

const cssComments = flat(anyOf(BLANK, /(?<comment>\/\*[\s\S]*?(?:\*\/|$))/, LINE_STRING, /url\(\s*[^"'\s)][^)]*\)/, OTHER));
const goComments = flat(anyOf(BLANK, SLASH_COMMENT, LINE_STRING, /`[^`]*`/, OTHER));

const PYTHON_CODE = anyOf(
  /(?<blank>[ \t\f]+|\\\n)/,
  /(?<comment>#[^\n]*)/,
  /(?<newline>\n)/,
  /(?:[rR]?[fFtT]|[fFtT][rR])(?<format>"""|'''|"|')/,
  /(?<string>[rRuU]?(?:"""(?:[^"\\]|\\[\s\S]|"(?!""))*"""|'''(?:[^'\\]|\\[\s\S]|'(?!''))*'''|"(?!"")(?:[^"\\\n]|\\[\s\S])*"|'(?!'')(?:[^'\\\n]|\\[\s\S])*'))/,
  /(?<word>\p{ID_Continue}+)/,
  OTHER,
);
const PYTHON_MODES = {":": anyOf(OTHER)};
for (const quote of ['"""', "'''", '"', "'"]) {
  PYTHON_MODES[quote] = anyOf(new RegExp(`(?<close>${quote})`), /\\N\{|\{\{|\\(?=[{}])|\\[\s\S]/, OTHER);
}

function* pythonComments(source) {
  const code = source.replace(SCRIPT_METADATA, (block) => block.replace(/[^\n]/g, " "));
  const stack = [];
  let atLineStart = true;
  let inDefinition = false;
  let atBodyStart = true;
  let docstring;
  for (const {at, text, blank, comment, newline, format, string, word, close} of tokens(code, () => PYTHON_MODES[stack.at(-1)] ?? PYTHON_CODE)) {
    const top = stack.at(-1);
    if (PYTHON_MODES[top]) {
      if (close) stack.pop();
      else if (text === "{") stack.push("field");
      else if (text === "}" && top === ":") stack.splice(-2);
      continue;
    }
    if (comment) yield [at, comment];
    if (blank || comment || (newline && stack.length)) continue;
    if (docstring && !stack.length && (newline || text === ";")) {
      if (docstring.hasString) yield [docstring.at, code.slice(docstring.at, docstring.end)];
      docstring = undefined;
      atBodyStart = false;
    }
    if (newline) {
      atLineStart = true;
      continue;
    }
    if (atBodyStart && (string || text === "(" || (docstring && text === ")"))) {
      docstring ??= {at, hasString: false};
      docstring.end = at + text.length;
      docstring.hasString ||= Boolean(string);
    } else {
      yield [at];
      docstring = undefined;
      atBodyStart = false;
    }
    if (atLineStart && (word === "def" || word === "class")) inDefinition = true;
    atLineStart = text === ";" || (atLineStart && word === "async");
    if (format) stack.push(format);
    else if ("([{".includes(text)) stack.push(text);
    else if (")]}".includes(text)) stack.pop();
    else if (text === ":" && top === "field") stack.push(":");
    else if (text === ":" && inDefinition && !stack.length) {
      inDefinition = false;
      atBodyStart = true;
    }
  }
  if (docstring?.hasString) yield [docstring.at, code.slice(docstring.at, docstring.end)];
}

const SCRIPT_START = [BLANK, /(?<comment>(?<![\s\S])#![^\n]*)/, SLASH_COMMENT, new RegExp(`(?<value>${LINE_STRING.source})`)];
const SCRIPT_END = [/\.{3}|\+\+|--/, /(?<word>(?:[$.\u200c\u200d]|\p{ID_Continue})+)/, OTHER];
const REGULAR_EXPRESSION = /(?<regex>\/(?:\\.|\[(?:\\.|[^\]\\\n])*\]|[^/\\[\n])+\/\w*)/;
const ELEMENT = /(?<element><(?=>|[A-Za-z][\w.:-]*[\s/>])(?!\w+\s+extends\b|[A-Z]\w*>\())/;
const AFTER_VALUE = anyOf(...SCRIPT_START, ...SCRIPT_END);
const BEFORE_VALUE = anyOf(...SCRIPT_START, REGULAR_EXPRESSION, ...SCRIPT_END);
const BEFORE_VALUE_OR_ELEMENT = anyOf(...SCRIPT_START, REGULAR_EXPRESSION, ELEMENT, ...SCRIPT_END);
const SCRIPT_MODES = {
  "`": anyOf(/\\[\s\S]|\$\{|[^\\`$]+/, OTHER),
  "<": anyOf(BLANK, SLASH_COMMENT, /"[^"]*"|'[^']*'|\/>/, OTHER),
  ">": anyOf(BLANK, /<\/[^>]*>|[^<{\s]+/, OTHER),
};
const WORDS_BEFORE_A_VALUE = new Set("return typeof instanceof in of new delete void throw case do else yield await".split(" "));
const WORDS_BEFORE_A_CONDITION = new Set(["if", "while", "for", "with"]);

const scriptComments = (beforeValue) => function* (source) {
  const stack = [];
  let afterValue = false;
  let previousWord;
  for (const {at, text, blank, comment, value, regex, element, word} of tokens(source, () => SCRIPT_MODES[stack.at(-1)] ?? (afterValue ? AFTER_VALUE : beforeValue))) {
    if (blank) continue;
    yield [at, comment, stack.length];
    if (comment) continue;
    const top = stack.at(-1);
    if (SCRIPT_MODES[top]) {
      if (top === "`" ? text === "`" : top === "<" ? text === "/>" : text.startsWith("</")) {
        stack.pop();
        afterValue = true;
      } else if (top === "`" ? text === "${" : text === "{") {
        stack.push("{");
        afterValue = false;
      } else if (top === "<" && text === ">") stack[stack.length - 1] = ">";
      else if (top === ">" && text === "<") stack.push("<");
      continue;
    }
    if (element || "`{(".includes(text)) {
      stack.push(WORDS_BEFORE_A_CONDITION.has(previousWord) && text === "(" ? "condition" : text);
      afterValue = false;
    } else if (")}".includes(text)) afterValue = stack.pop() !== "condition" && text === ")";
    else if (value || regex || word || text === "]") afterValue = !WORDS_BEFORE_A_VALUE.has(word);
    else if (!["!", "++", "--"].includes(text)) afterValue = false;
    previousWord = word;
  }
};

const SHELL_CODE = [
  /(?<blank>\\\n|(?<newline>\n)|(?<gap>[ \t;&|]+))/,
  /\\[\s\S]|'[^']*'|\$'(?:\\[\s\S]|[^'\\])*'|\$[#$]|<<</,
  /<<(?<tabs>-?)[ \t]*(?<end>\\?[\w.-]+|'[^'\n]+'|"[^"\n]+")/,
  /(?<open>\$?\(\(|\$[({]|[("`])/,
  /(?<close>\))/,
  /(?<word>[^\s\\"'`$()<>;&|]+)/,
  OTHER,
];
const SHELL_WORD_START = anyOf(/(?<comment>#[^\n]*)/, ...SHELL_CODE);
const SHELL_WORD_REST = anyOf(...SHELL_CODE);
const SHELL_MODES = {
  '"': anyOf(/\\[\s\S]|[^\\"$`]+/, /(?<close>")/, /(?<open>\$\(\(|\$[({]|`)/, OTHER),
  "${": anyOf(/\\[\s\S]|'[^'\n]*'/, /(?<close>\})/, /(?<open>\$\(\(|\$[({]|["`])/, OTHER),
};

function* shellComments(source) {
  const stack = [];
  const heredocs = [];
  let inHeredoc = false;
  let atWordStart = true;
  const patternNow = () => inHeredoc ? heredocs[0] : SHELL_MODES[stack.at(-1)] ?? (atWordStart && stack.at(-1) !== "((" ? SHELL_WORD_START : SHELL_WORD_REST);
  for (const {at, text, blank, newline, gap, comment, tabs, end, open, close, word} of tokens(source, patternNow)) {
    const top = stack.at(-1);
    if (inHeredoc) {
      heredocs.shift();
      inHeredoc = heredocs.length > 0;
      continue;
    }
    if (!blank) yield [at, comment];
    if (blank || comment) {
      atWordStart ||= Boolean(newline || gap);
      inHeredoc = Boolean(newline) && heredocs.length > 0;
      continue;
    }
    if (top === "`" && text === "`") {
      stack.pop();
      atWordStart = false;
    } else if (open) {
      if (open.endsWith("((")) stack.push("((", "((");
      else stack.push(top === "((" && open === "(" ? "((" : open);
      atWordStart = ["(", "$(", "`"].includes(open);
    } else if (close) {
      atWordStart = (top === "case" ? "(" : stack.pop() ?? "(") === "(";
    } else {
      if (end && top !== "((") heredocs.push(new RegExp(`(?:[^\\n]*\\n)*?${tabs ? "\\t*" : ""}${RegExp.escape(end.replace(/^\\|["']/g, ""))}(?:\\n|$)|[\\s\\S]*`, "uy"));
      if (atWordStart && word === "case" && stack.length) stack.push("case");
      if (word === "esac" && top === "case") stack.pop();
      atWordStart = false;
    }
  }
}

const HTML = new RegExp(anyOf(
  BLANK,
  /(?<comment><!--[\s\S]*?(?:-->|$))/,
  /<(?<name>script|style)(?=[\s/>])(?:"[^"]*"|'[^']*'|[^"'>])*>(?<content>[\s\S]*?)(?=<\/\k<name>\s*>|$)/,
  /<[A-Za-z/!](?:"[^"]*"|'[^']*'|[^"'>])*>|[^<\s]+/,
  OTHER,
), "iuy");

function* htmlComments(source) {
  for (const {at, text, blank, comment, name, content} of tokens(source, () => HTML)) {
    if (blank) continue;
    yield [at, comment];
    if (!content) continue;
    const start = at + text.length - content.length;
    const inner = name.toLowerCase() === "style" ? cssComments(content) : SCANNERS[".js"](content);
    for (const [offset, found] of inner) yield [start + offset, found];
  }
}

const SCANNERS = {
  ".py": pythonComments,
  ".sh": shellComments,
  ".css": cssComments,
  ".go": goComments,
  ".html": htmlComments,
  ".tsx": scriptComments(BEFORE_VALUE_OR_ELEMENT),
  ...Object.fromEntries([".js", ".mjs", ".cjs", ".ts"].map((suffix) => [suffix, scriptComments(BEFORE_VALUE)])),
};

export const startsAtTopLevel = (source) => [...SCANNERS[".js"](source)].filter(([, comment, depth]) => !comment && !depth).map(([at]) => at);

const byCodePoint = (a, b) => Buffer.compare(Buffer.from(a), Buffer.from(b));
export const readCode = (file) => readFileSync(file, "utf8").replace(/\r\n?/g, "\n");
export const splitLines = (text) => text.split(/\r\n|[\n\r\v\f\x1c-\x1e\x85\u2028\u2029]/);

export function bodyComments(source, suffix, mayHaveHeader = true) {
  const found = [];
  let inHeader = mayHaveHeader;
  for (const [at, comment] of SCANNERS[suffix](source)) {
    if (!comment) inHeader = false;
    else if (!inHeader && !DIRECTIVE.test(comment)) {
      const first = source.slice(0, at).split("\n").length;
      splitLines(comment).forEach((line, index) => line.trim() && found.push([first + index, line.trim()]));
    }
  }
  return found.sort((a, b) => a[0] - b[0] || byCodePoint(a[1], b[1]));
}

export const key = (line) => createHash("sha256").update(line).digest("hex").slice(0, 8);

export function suffixOf(file) {
  const suffix = path.extname(file);
  if (suffix) return Object.hasOwn(SCANNERS, suffix) ? suffix : undefined;
  const [shebang] = splitLines(readCode(file));
  if (!shebang.startsWith("#!")) return undefined;
  return /python|uv run/.test(shebang) ? ".py" : /node|\bbun\b/.test(shebang) ? ".js" : ".sh";
}

const filesOfRepository = () => {
  const listed = execFileSync("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard"], {encoding: "utf8", maxBuffer: 2 ** 30});
  return [...new Set(listed.split("\0").filter(Boolean))].sort(byCodePoint).filter((name) => lstatSync(name, {throwIfNoEntry: false})?.isFile());
};

export const debtFiles = () => filesOfRepository().filter((name) => path.basename(name) === DEBT);

export function filesOutside(exemptPathPartsByReason) {
  const exempt = Object.values(JSON.parse(readFileSync(exemptPathPartsByReason, "utf8"))).flat();
  return filesOfRepository().filter((name) => !exempt.some((part) => `/${name}`.includes(part)));
}

export const codeFiles = () => filesOutside(EXEMPT_PATH_PARTS_BY_REASON).map((name) => [name, suffixOf(name)]).filter(([, suffix]) => suffix);

export function compare(comments, allowed) {
  const left = [...allowed];
  const added = comments.filter(([, line]) => {
    const at = left.indexOf(key(line));
    if (at >= 0) left.splice(at, 1);
    return at < 0;
  });
  return [added, left];
}

export function commandLine(file, args, options, synopsis) {
  const name = path.basename(file);
  const usage = `usage: ${name} [-h] ${synopsis}`;
  try {
    const {values} = parseArgs({args, options: {...options, help: {type: "boolean", short: "h"}}});
    if (values.help) {
      const [header] = /^(?:\/\/.*\n)+/.exec(readFileSync(file, "utf8"));
      console.log(`${usage}\n\n${header.replace(/^\/\/ ?/gm, "").trimEnd()}`);
      return 0;
    }
    if (Object.keys(values).length > 1) throw new Error(`not allowed together: --${Object.keys(values).join(", --")}`);
    return values;
  } catch (error) {
    console.error(`${usage}\n${name}: error: ${error.message}`);
    return 2;
  }
}

const asciiJson = (text) => JSON.stringify(text).replace(/[^\x00-\x7e]/g, (unit) => `\\u${unit.charCodeAt(0).toString(16).padStart(4, "0")}`);

export function settleDebt({current, debtFile, lower, newTitle, paidTitle, passed, width = Infinity}) {
  const recorded = existsSync(debtFile) ? JSON.parse(readFileSync(debtFile, "utf8")) : {};
  const debt = new Map(Object.entries(recorded).map(([name, keys]) => [name, keys.split(/\s+/).filter(Boolean)]));
  const results = [...new Set([...current.keys(), ...debt.keys()])].sort(byCodePoint)
    .map((name) => [name, ...compare(current.get(name) ?? [], debt.get(name) ?? [])]);

  if (lower && !debt.size) return 0;
  if (lower) {
    const added = new Map(results);
    const kept = [...debt.keys()].flatMap((name) => {
      const keys = (current.get(name) ?? []).filter((comment) => !added.get(name).includes(comment)).map(([, line]) => key(line)).sort();
      return keys.length ? [`${asciiJson(name)}: ${asciiJson(keys.join(" "))}`] : [];
    });
    writeFileSync(debtFile, kept.length ? `{\n${kept.join(",\n")}\n}\n` : "{}\n");
    return 0;
  }

  const found = results.flatMap(([name, added]) => added.map(([number, line]) => `- ${name}:${number}: ${[...line].slice(0, width).join("")}`));
  const paid = results.filter(([, , gone]) => gone.length).map(([name, , gone]) => `- ${name}: ${gone.length}`);
  if (found.length) console.error([newTitle, ...found, ...(debt.size ? [`A moved file keeps its debt: rename its key in ${debtFile}.`] : [])].join("\n"));
  if (paid.length) {
    const command = `${existsSync("shared/js.sh") ? "shared/js.sh" : "node"} ${path.relative("", process.argv[1])} --lower`;
    console.error([`${paidTitle} are gone but still in ${debtFile}. Run \`${command}\`:`, ...paid].join("\n"));
  }
  if (found.length || paid.length) return 1;
  console.log(`${passed}; ${[...debt.values()].flat().length} older lines left.`);
  return 0;
}

function main(args) {
  const options = commandLine(import.meta.filename, args, {lower: {type: "boolean"}, list: {type: "string"}}, "[--lower | --list PATH]");
  if (typeof options === "number") return options;
  const current = new Map(codeFiles().map(([name, suffix]) => [name, bodyComments(readCode(name), suffix, !TEST_FILE.test(name))]));

  if (options.list !== undefined) {
    const wanted = [...current].filter(([name, comments]) => name.startsWith(options.list) && comments.length);
    const lines = wanted.flatMap(([name, comments]) => comments.map(([number, line]) => `${name}:${number}: ${line}`));
    if (lines.length) console.log(lines.join("\n"));
    console.error(`${lines.length} comment lines in ${wanted.length} files`);
    return 0;
  }

  return settleDebt({
    current,
    debtFile: debtFiles()[0] ?? DEBT,
    lower: options.lower,
    newTitle: "New comments in code bodies or in test files. Fix the cause, or let names, types and tests say it (AGENTS.md):",
    paidTitle: "Comments",
    passed: `No new comments in ${current.size} code files`,
  });
}

if (import.meta.main) process.exitCode = main(process.argv.slice(2));
