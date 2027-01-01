// The parts of Python's argparse that the commands of this skill have: subcommands, options with a value, their unique short forms, "--",
// one group of positional arguments, --help, and the same words in an error.
// util.parseArgs cannot replace it: it knows no required option and no short form, and its errors have other words.
import {realpathSync} from "node:fs";
import {repr} from "./json.mjs";

export class Stop extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

export const isStarted = (module, script) => module.main ?? (Boolean(script) && realpathSync(script) === realpathSync(module.filename));

export function exitCodeOf(work) {
  try {
    return work();
  } catch (error) {
    if (!(error instanceof Stop)) throw error;
    (error.code ? process.stderr : process.stdout).write(`${error.message}\n`);
    return error.code;
  }
}

function usageError(usage, message) {
  const [, program] = /^usage: (.+?) (?=\[-h\])/.exec(usage);
  return new Stop(2, `${usage}\n${program}: error: ${message}`);
}

function optionNamed(name, names, fail) {
  if (name === "-h") return "--help";
  if (names.includes(name)) return name;
  const matches = name.length > 2 ? names.filter((one) => one.startsWith(name)) : [];
  if (matches.length > 1) fail(`ambiguous option: ${name} could match ${matches.join(", ")}`);
  return matches[0];
}

const looksLikeOption = (arg) => /^-./.test(arg);

export function readArguments(args, {usage, details, options = {}, positional, parentUsage = usage, unknown = []}) {
  const fail = (message) => { throw usageError(usage, message); };
  const names = ["--help", ...Object.keys(options)];
  const values = {};
  const free = [];
  let isGroupOver = false;
  let areAllFree = false;
  for (let at = 0; at < args.length; at++) {
    const arg = args[at];
    if (areAllFree || !looksLikeOption(arg)) {
      const isTaken = !isGroupOver && positional && (positional.many || !free.length);
      (isTaken ? free : unknown).push(arg);
      continue;
    }
    if (arg === "--") {
      areAllFree = true;
      continue;
    }
    isGroupOver = free.length > 0;
    const [, typed, inline] = /^([^=]*)(?:=(.*))?$/s.exec(arg);
    const name = optionNamed(typed, names, fail);
    if (name === "--help") throw new Stop(0, `${usage}\n\n${details}`);
    if (!name) {
      unknown.push(arg);
      continue;
    }
    if (inline === undefined && (at + 1 >= args.length || looksLikeOption(args[at + 1]))) fail(`argument ${name}: expected one argument`);
    values[name] = inline ?? args[++at];
  }
  const missing = Object.keys(options).filter((name) => options[name].required && values[name] === undefined);
  if (positional && !free.length) missing.push(positional.name);
  if (missing.length) fail(`the following arguments are required: ${missing.join(", ")}`);
  if (unknown.length) throw usageError(parentUsage, `unrecognized arguments: ${unknown.join(" ")}`);
  return {values, free};
}

export function readCommand(args, {usage, details, commands}) {
  const at = args.findIndex((arg) => !looksLikeOption(arg));
  const before = args.slice(0, at < 0 ? args.length : at);
  if (before.some((arg) => arg === "-h" || arg === "--help")) throw new Stop(0, `${usage}\n\n${details}`);
  if (at < 0) throw usageError(usage, "the following arguments are required: command");
  const command = args[at];
  if (!Object.hasOwn(commands, command)) {
    throw usageError(usage, `argument command: invalid choice: ${repr(command)} (choose from ${Object.keys(commands).map(repr).join(", ")})`);
  }
  const unknown = before.filter((arg) => arg !== "--");
  return {command, ...readArguments(args.slice(at + 1), {...commands[command], parentUsage: usage, unknown})};
}
