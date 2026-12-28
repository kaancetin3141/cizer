#!/usr/bin/env bash
# Çekirdek paket birim testlerini çalıştırır (bundle + node)
set -e
cd "$(dirname "$0")/.."
npx esbuild packages/core/src/index.ts --bundle --format=esm --outfile=node_modules/.cache/core-test.mjs
node scripts/core-test.mjs
