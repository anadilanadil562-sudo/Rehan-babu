#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
PARENT_DIR="$(dirname "$ROOT_DIR")"
OUT_ZIP="${1:-$PARENT_DIR/rehan-ai.zip}"

rm -f "$OUT_ZIP"
cd "$PARENT_DIR"

zip -r "$OUT_ZIP" "rehan-ai" \
  -x "*/node_modules/*" \
  -x "*/.pnpm-store/*" \
  -x "*/dist/*" \
  -x "*/.wrangler/*" \
  -x "*/.env" \
  -x "*/.env.local" \
  -x "*/.dev.vars" \
  -x "*.log" \
  -x "*.zip"

echo "Created downloadable archive: $OUT_ZIP"
ls -lh "$OUT_ZIP"
