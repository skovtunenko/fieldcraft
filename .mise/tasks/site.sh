#!/usr/bin/env bash
#MISE description="Build the Fieldcraft website into _site/"

set -euo pipefail

rm -rf _site
node site/build.mjs --out _site skills/*/
