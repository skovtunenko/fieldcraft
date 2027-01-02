#!/bin/sh
# Starts a script of this skill in Bun, or in Node.js 22 or newer when Bun is missing or older than 1.3.3: run.sh <script> [argument…]
# Bun gets an empty bunfig.toml and no .env file, so the current folder cannot change what runs; an older Bun reads that file all the same.
set -eu

case $(bun --version 2>/dev/null) in
  "" | 0.* | 1.[0-2].* | 1.3.[0-2]) runtime= ;;
  *) runtime=bun ;;
esac

if [ "$runtime" = bun ]; then
  set -- "--config=$(dirname "$(realpath "$0")")/bunfig.toml" --no-env-file "$@"
elif node -e 'process.exit(Number.parseInt(process.versions.node, 10) < 22 ? 1 : 0)' >/dev/null 2>&1; then
  runtime=node
else
  echo "interview-kit: install Bun 1.3.3 or newer, or Node.js 22 or newer" >&2
  exit 1
fi

exec "$runtime" "$@"
