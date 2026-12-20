#!/usr/bin/env sh
set -eu

if [ -z "${DATABASE_URL:-}" ]; then
  echo "DATABASE_URL is required" >&2
  exit 1
fi
if [ "${ROLLBACK_CONFIRM:-}" != "YES" ]; then
  echo "Set ROLLBACK_CONFIRM=YES to confirm a destructive migration rollback" >&2
  exit 1
fi

cd "$(dirname "$0")/../apps/server"
npm run migration:revert
