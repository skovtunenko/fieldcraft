// The parts of Python's pathlib and OSError that these scripts need: the text of a path, a path without symlinks, and the words of an error.
// path.resolve cannot replace resolved(): it takes ".." away before it follows a symlink, and fs.realpath fails on a file that is not there yet.
import fs from "node:fs";
import {constants} from "node:os";
import path from "node:path";
import {repr} from "./json.mjs";

const REASONS = {
  ENOENT: "No such file or directory", EACCES: "Permission denied", EPERM: "Operation not permitted", EISDIR: "Is a directory",
  ENOTDIR: "Not a directory", EEXIST: "File exists", EROFS: "Read-only file system", ENOSPC: "No space left on device",
  ELOOP: "Too many levels of symbolic links", ENAMETOOLONG: "File name too long",
};
const SEPARATOR = path.sep === "\\" ? /[\\/]+/ : /\/+/;

export const normal = (file) => {
  const root = /^\/\/(?!\/)/.test(file) ? "//" : file.startsWith("/") ? "/" : "";
  return root + file.split("/").filter((part) => part && part !== ".").join("/") || ".";
};

export function resolved(file) {
  const absolute = path.isAbsolute(file) ? file : process.cwd() + path.sep + file;
  const {root} = path.parse(absolute);
  return absolute.slice(root.length).split(SEPARATOR).filter((part) => part && part !== ".").reduce((folder, part) => {
    if (part === "..") return path.dirname(folder);
    const next = path.join(folder, part);
    try {
      return fs.realpathSync(next);
    } catch {
      return targetOfBrokenLink(folder, next) ?? next;
    }
  }, root);
}

function targetOfBrokenLink(folder, link) {
  try {
    return resolved(path.resolve(folder, fs.readlinkSync(link)));
  } catch {
    return undefined;
  }
}

export const isFileError = (error) => typeof error?.code === "string" && Object.hasOwn(constants.errno, error.code);

export const reasonOf = (error) => REASONS[error.code] ?? error.message;

export const errorText = (error) => `[Errno ${constants.errno[error.code]}] ${reasonOf(error)}: ${repr(error.path)}`;

export function namingTheFile(file, work) {
  try {
    return work();
  } catch (error) {
    if (isFileError(error)) error.path ??= file;
    throw error;
  }
}

export function readText(file) {
  const bytes = namingTheFile(file, () => fs.readFileSync(file));
  try {
    return new TextDecoder("utf-8", {fatal: true, ignoreBOM: true}).decode(bytes).replace(/\r\n?/g, "\n");
  } catch {
    throw new Error("the file is not valid UTF-8 text");
  }
}

export const makeFolder = (folder) => namingTheFile(folder, () => fs.mkdirSync(folder, {recursive: true}));

export const writeText = (file, text) => namingTheFile(file, () => fs.writeFileSync(file, text));
