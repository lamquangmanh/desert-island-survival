#!/usr/bin/env sh
set -eu

if [ -z "${DATABASE_URL:-}" ]; then
  echo "DATABASE_URL is required" >&2
  exit 1
fi

output="${1:-backup-$(date +%Y%m%d-%H%M%S).dump}"
tmp="${output}.tmp"
pg_dump --format=custom --no-owner --no-privileges "$DATABASE_URL" > "$tmp"
mv "$tmp" "$output"
if command -v sha256sum >/dev/null 2>&1; then
  (cd "$(dirname "$output")" && sha256sum "$(basename "$output")") > "${output}.sha256"
elif command -v shasum >/dev/null 2>&1; then
  (cd "$(dirname "$output")" && shasum -a 256 "$(basename "$output")") > "${output}.sha256"
fi
echo "$output"
