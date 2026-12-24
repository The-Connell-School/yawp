#!/usr/bin/env bash
# Restore the sanitized preview dump into a local Postgres database.
# This command never copies unsanitized production student data onto a developer machine.
#
# Prerequisites:
#   - AWS CLI credentials that can read the sanitized dump (e.g. AWS_PROFILE=yawp)
#   - Local: `psql`, `bun`, local Postgres superuser can DROP/CREATE the target database
#
# Setup once:
#   cp scripts/production-sync.env.example scripts/production-sync.env
#   # fill AWS_PROFILE, PREVIEW_DB_DUMP_S3_URI, and local DATABASE_URL
#
# Run:
#   set -a && source scripts/production-sync.env && set +a && bun run db:sync-local-from-production
#
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
# shellcheck source=/dev/null
source "${ROOT}/scripts/lib/pg-dump-plain-to-psql.sh"
# shellcheck source=/dev/null
source "${ROOT}/scripts/lib/preview-dump-guard.sh"

: "${DATABASE_URL:?Set DATABASE_URL (local target; database name will be dropped and recreated)}"

DUMP_SETTING="PREVIEW_DB_DUMP_S3_URI"
if [[ -z "${PREVIEW_DB_DUMP_S3_URI:-}" && -n "${DUMP_S3_URI:-}" ]]; then
  DUMP_SETTING="DUMP_S3_URI"
fi
DUMP_URI="${PREVIEW_DB_DUMP_S3_URI:-${DUMP_S3_URI:-s3://yawp-preview-videos/sanitized-preview.dump}}"
assert_preview_dump_is_sanitized "$DUMP_URI" "$DUMP_SETTING"

AWS=(aws)
if [[ -n "${AWS_PROFILE:-}" ]]; then
  AWS+=(--profile "$AWS_PROFILE")
fi
require_preview_dump_object_exists "$DUMP_URI" "${AWS[@]}"

ADMIN_URL="$(
  bun -e "
    const u = new URL(process.env.DATABASE_URL);
    u.pathname = '/postgres';
    u.search = '';
    u.hash = '';
    console.log(u.toString());
  "
)"
TARGET_DB="$(
  bun -e "
    const u = new URL(process.env.DATABASE_URL);
    const seg = u.pathname.replace(/^\\//, '').split('/')[0] || '';
    console.log(seg.split('?')[0]);
  "
)"

if [[ -z "${TARGET_DB}" || "${TARGET_DB}" == "postgres" ]]; then
  echo "Refusing to use DATABASE_URL without a dedicated database name (got: '${TARGET_DB}')." >&2
  exit 1
fi

echo "Recreating local database \"${TARGET_DB}\"..."
psql "${ADMIN_URL}" -c "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = '${TARGET_DB}' AND pid <> pg_backend_pid();" >/dev/null 2>&1 || true
psql "${ADMIN_URL}" -v ON_ERROR_STOP=1 -c "DROP DATABASE IF EXISTS \"${TARGET_DB}\" WITH (FORCE);"
psql "${ADMIN_URL}" -v ON_ERROR_STOP=1 -c "CREATE DATABASE \"${TARGET_DB}\";"

echo "Streaming sanitized dump ${DUMP_URI} into local database \"${TARGET_DB}\"..."
"${AWS[@]}" s3 cp "${DUMP_URI}" - | pg_dump_plain_pipe_to_psql "${DATABASE_URL}"

echo "Applying Prisma migrations newer than the dump..."
if [[ -z "${YAWP_SKIP_MIGRATE:-}" ]]; then
  (
    cd "${ROOT}/packages/prisma"
    DATABASE_URL="${DATABASE_URL}" bunx prisma migrate deploy
  )

  echo "Generating Prisma client..."
  (
    cd "${ROOT}/packages/prisma"
    bunx prisma generate
  )
else
  echo "Skipping migrate deploy (YAWP_SKIP_MIGRATE is set)."
fi

echo "Done. Restored sanitized dump: ${DUMP_URI}"
