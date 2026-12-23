#!/usr/bin/env bash
# Native pnpm 12 has no bin/pnpm.cjs for older Corepack launchers.
set -eu
cd "$(dirname "$0")/.."
manager=$(node -p 'require("./package.json").packageManager')
if [[ ! "$manager" =~ ^pnpm@[0-9]+\.[0-9]+\.[0-9]+$ ]]; then
  echo "Expected an exact pnpm version in package.json" >&2
  exit 1
fi
exec npm exec --yes --prefer-offline --package="$manager" -- pnpm "$@"
