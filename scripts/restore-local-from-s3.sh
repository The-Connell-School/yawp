#!/usr/bin/env bash
# Restore the sanitized preview SQL dump from S3 into a local Postgres database, then apply
# migrations newer than the snapshot. Requires AWS CLI credentials (e.g. AWS_PROFILE=yawp).
# Unsanitized production exports are refused.
#
# Usage:
#   export DATABASE_URL='postgresql://postgres:postgres@127.0.0.1:5432/yawp_dev'
#   # Target DB must be empty (drop/create first if replacing an existing DB):
#   dropdb -h 127.0.0.1 -U postgres yawp_dev 2>/dev/null || true
#   createdb -h 127.0.0.1 -U postgres yawp_dev
#   ./scripts/restore-local-from-s3.sh
#
# Optional: after restore, upsert known E2E users on top of sanitized data:
#   DATABASE_URL="$DATABASE_URL" bun packages/prisma/scripts/seed-overlay.ts
#
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
# shellcheck source=/dev/null
source "${ROOT}/scripts/lib/pg-dump-plain-to-psql.sh"
# shellcheck source=/dev/null
source "${ROOT}/scripts/lib/preview-dump-guard.sh"
DUMP_SETTING="DUMP_S3_URI"
if [[ -z "${DUMP_S3_URI:-}" && -n "${PREVIEW_DB_DUMP_S3_URI:-}" ]]; then
  DUMP_SETTING="PREVIEW_DB_DUMP_S3_URI"
elif [[ -z "${DUMP_S3_URI:-}" && -z "${PREVIEW_DB_DUMP_S3_URI:-}" ]]; then
  DUMP_SETTING="DUMP_S3_URI"
fi
DUMP_URI="${DUMP_S3_URI:-${PREVIEW_DB_DUMP_S3_URI:-s3://yawp-preview-videos/sanitized-preview.dump}}"

: "${DATABASE_URL:?Set DATABASE_URL to the empty Postgres database to restore into}"

assert_preview_dump_is_sanitized "$DUMP_URI" "$DUMP_SETTING"

AWS=(aws)
if [[ -n "${AWS_PROFILE:-}" ]]; then
  AWS+=(--profile "$AWS_PROFILE")
else
  AWS+=(--profile yawp)
fi
require_preview_dump_object_exists "$DUMP_URI" "${AWS[@]}"

echo "Streaming sanitized dump ${DUMP_URI} into ${DATABASE_URL} (this may take several minutes)..."
"${AWS[@]}" s3 cp "${DUMP_URI}" - | pg_dump_plain_pipe_to_psql "${DATABASE_URL}"

echo "Applying Prisma migrations newer than the dump..."
(
  cd "${ROOT}/packages/prisma"
  DATABASE_URL="${DATABASE_URL}" bunx prisma migrate deploy
)

echo "Generating Prisma client..."
(
  cd "${ROOT}/packages/prisma"
  bunx prisma generate
)

echo "Done. Point your app DATABASE_URL at this database and restart the dev server."
