#!/bin/sh
# Starts a script of this skill in Bun, or in Node.js 22 or newer when Bun does not start: run.sh <script> [argument…]
# Bun gets an empty bunfig.toml and no .env file, so the current folder cannot change what runs.
set -eu

if bun --version >/dev/null 2>&1; then
  runtime=bun
  set -- "--config=$(dirname "$(realpath "$0")")/bunfig.toml" --no-env-file "$@"
elif node -e 'process.exit(Number.parseInt(process.versions.node, 10) < 22 ? 1 : 0)' >/dev/null 2>&1; then
  runtime=node
else
  echo "interview-helper-builder: install Bun, or Node.js 22 or newer" >&2
  exit 1
fi

exec "$runtime" "$@"
