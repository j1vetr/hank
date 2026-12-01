#!/usr/bin/env bash
set -euo pipefail
npm install
npx tsx script/setup-product-archive.ts
npx tsx script/setup-trendyol.ts
npm run build
