// Python's json module, repr() and == for the values of a JSON file, as the first version of these scripts had them.
//
// JSON.parse and JSON.stringify cannot replace it: they move the keys that look like whole numbers to the front of an object,
// they give no line and column of an error, and they cannot read a value that stands before other text.
// loads and rawDecode make objects without a prototype, so that a key such as "constructor" or "__proto__" is only data.

const ORDER = Symbol("order of the keys");
const LOOKS_LIKE_AN_INDEX = /^(?:0|[1-9]\d*)$/;
const WHITESPACE = /[ \t\n\r]*/y;
const NUMBER = /-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][-+]?\d+)?/y;
const PLAIN_TEXT = /[^"\\\u0000-\u001f]*/y;
const WORDS = new Map([["null", null], ["true", true], ["false", false], ["NaN", NaN], ["Infinity", Infinity], ["-Infinity", -Infinity]]);
const ESCAPES = new Map([['"', '"'], ["\\", "\\"], ["/", "/"], ["b", "\b"], ["f", "\f"], ["n", "\n"], ["r", "\r"], ["t", "\t"]]);

export class JsonError extends Error {
  constructor(problem, text, at) {
    const before = text.slice(0, at);
    const line = before.split("\n").length;
    const column = [...before.slice(before.lastIndexOf("\n") + 1)].length + 1;
    super(`${problem}: line ${line} column ${column} (char ${[...before].length})`);
    this.line = line;
    this.column = column;
  }
}

export const isObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);

export const keysOf = (object) => {
  const keys = Object.keys(object);
  return object[ORDER] ? [...new Set([...object[ORDER], ...keys])].filter((key) => Object.hasOwn(object, key)) : keys;
};

export function objectFrom(entries) {
  const object = Object.create(null);
  for (const [key, value] of entries) object[key] = value;
  if (entries.some(([key]) => LOOKS_LIKE_AN_INDEX.test(key))) object[ORDER] = entries.map(([key]) => key);
  return object;
}

export const clone = (value) => {
  if (Array.isArray(value)) return value.map(clone);
  return isObject(value) ? objectFrom(keysOf(value).map((key) => [key, clone(value[key])])) : value;
};

function match(pattern, text, at) {
  pattern.lastIndex = at;
  return pattern.exec(text)?.[0];
}

const afterSpace = (text, at) => at + match(WHITESPACE, text, at).length;

function readString(text, start) {
  let found = "";
  for (let at = start + 1; ;) {
    const plain = match(PLAIN_TEXT, text, at);
    found += plain;
    at += plain.length;
    if (at >= text.length) throw new JsonError("Unterminated string starting at", text, start);
    if (text[at] === '"') return [found, at + 1];
    if (text[at] !== "\\") throw new JsonError("Invalid control character at", text, at);
    const kind = text[at + 1];
    if (kind === undefined) throw new JsonError("Unterminated string starting at", text, start);
    if (kind === "u") {
      const code = text.slice(at + 2, at + 6);
      if (at + 6 >= text.length || !/^[\da-f]{4}$/i.test(code)) throw new JsonError("Invalid \\uXXXX escape", text, at + 1);
      found += String.fromCharCode(Number.parseInt(code, 16));
      at += 6;
    } else {
      if (!ESCAPES.has(kind)) throw new JsonError("Invalid \\escape", text, at);
      found += ESCAPES.get(kind);
      at += 2;
    }
  }
}

function readItems(text, start, close, readItem) {
  const items = [];
  let at = afterSpace(text, start + 1);
  if (text[at] === close) return [items, at + 1];
  for (;;) {
    const [item, end] = readItem(at);
    items.push(item);
    at = afterSpace(text, end);
    if (text[at] === close) return [items, at + 1];
    if (text[at] !== ",") throw new JsonError("Expecting ',' delimiter", text, at);
    const comma = at;
    at = afterSpace(text, at + 1);
    if (text[at] === close) throw new JsonError(`Illegal trailing comma before end of ${close === "]" ? "array" : "object"}`, text, comma);
  }
}

function readEntry(text, start) {
  if (text[start] !== '"') throw new JsonError("Expecting property name enclosed in double quotes", text, start);
  const [key, end] = readString(text, start);
  const colon = afterSpace(text, end);
  if (text[colon] !== ":") throw new JsonError("Expecting ':' delimiter", text, colon);
  const [value, next] = readValue(text, afterSpace(text, colon + 1));
  return [[key, value], next];
}

function readValue(text, at) {
  if (text[at] === '"') return readString(text, at);
  if (text[at] === "[") return readItems(text, at, "]", (start) => readValue(text, start));
  if (text[at] === "{") {
    const [entries, end] = readItems(text, at, "}", (start) => readEntry(text, start));
    return [objectFrom([...new Map(entries)]), end];
  }
  for (const [word, value] of WORDS) if (text.startsWith(word, at)) return [value, at + word.length];
  const number = match(NUMBER, text, at);
  if (number === undefined) throw new JsonError("Expecting value", text, at);
  return [Number(number) + 0, at + number.length];
}

export const rawDecode = (text) => readValue(text, 0);

export function loads(text) {
  if (text.startsWith("\ufeff")) throw new JsonError("Unexpected UTF-8 BOM (decode using utf-8-sig)", text, 0);
  const [value, end] = readValue(text, afterSpace(text, 0));
  const rest = afterSpace(text, end);
  if (rest !== text.length) throw new JsonError("Extra data", text, rest);
  return value;
}

export const byCodePoint = (one, other) => Buffer.compare(Buffer.from(one), Buffer.from(other));

export function dumps(value, {item = ", ", colon = ": ", indent = 0, sorted = false, finite = false} = {}, level = 1) {
  const write = (inner) => dumps(inner, {item, colon, indent, sorted, finite}, level + 1);
  const wrap = (open, parts, close) => {
    if (!parts.length || !indent) return open + parts.join(item) + close;
    const line = `\n${" ".repeat(indent * level)}`;
    return `${open}${line}${parts.join(`,${line}`)}\n${" ".repeat(indent * (level - 1))}${close}`;
  };
  if (Array.isArray(value)) return wrap("[", value.map(write), "]");
  if (isObject(value)) {
    const keys = sorted ? keysOf(value).sort(byCodePoint) : keysOf(value);
    return wrap("{", keys.map((key) => JSON.stringify(key) + colon + write(value[key])), "}");
  }
  if (typeof value !== "number" || Number.isFinite(value)) return JSON.stringify(value ?? null);
  if (finite) throw new Error(`Out of range float values are not JSON compliant: ${repr(value)}`);
  return String(value);
}

function reprOfText(text) {
  const quote = text.includes("'") && !text.includes('"') ? '"' : "'";
  const named = new Map([["\\", "\\\\"], ["\n", "\\n"], ["\r", "\\r"], ["\t", "\\t"], [quote, `\\${quote}`]]);
  const escaped = [...text].map((character) => {
    if (named.has(character)) return named.get(character);
    if (character === " " || !/[\p{C}\p{Z}]/u.test(character)) return character;
    const code = character.codePointAt(0);
    const [letter, width] = code < 0x100 ? ["x", 2] : code < 0x10000 ? ["u", 4] : ["U", 8];
    return `\\${letter}${code.toString(16).padStart(width, "0")}`;
  });
  return quote + escaped.join("") + quote;
}

export function repr(value) {
  if (value === null || value === undefined) return "None";
  if (typeof value === "string") return reprOfText(value);
  if (typeof value === "boolean") return value ? "True" : "False";
  if (Array.isArray(value)) return `[${value.map(repr).join(", ")}]`;
  if (isObject(value)) return `{${keysOf(value).map((key) => `${repr(key)}: ${repr(value[key])}`).join(", ")}}`;
  return Number.isFinite(value) ? String(value) : String(value).toLowerCase().replace("infinity", "inf");
}

export const str = (value) => (typeof value === "string" ? value : repr(value));

export function isTrue(value) {
  if (Array.isArray(value)) return value.length > 0;
  return isObject(value) ? Object.keys(value).length > 0 : Boolean(value) || Number.isNaN(value);
}

export function equal(one, other) {
  if (Array.isArray(one) && Array.isArray(other)) return one.length === other.length && one.every((value, index) => equal(value, other[index]));
  if (isObject(one) && isObject(other)) {
    const keys = Object.keys(one);
    return keys.length === Object.keys(other).length && keys.every((key) => Object.hasOwn(other, key) && equal(one[key], other[key]));
  }
  const comparable = (value) => (typeof value === "boolean" ? Number(value) : value ?? null);
  return comparable(one) === comparable(other);
}
