# Preview and local production-data handling

Yawp preview environments and local developer databases use sanitized fixture
data by default. Unsanitized production student data must not land on a preview
host or a developer machine.

## Defaults

- PR previews default to `PREVIEW_DATA_MODE=seed`.
- Dump restores default to `s3://yawp-preview-videos/sanitized-preview.dump`.
- `scripts/sync-production-db-to-local.sh` and `scripts/restore-local-from-s3.sh`
  restore that sanitized object and never write a raw production SQL file.
  They check that the sanitized object exists before dropping or replacing a
  local database. If `scripts/production-sync.env` still sets
  `PREVIEW_DB_DUMP_S3_URI` to `production.dump`, change that setting to
  `s3://yawp-preview-videos/sanitized-preview.dump`.
- `scripts/refresh-sanitized-preview-data.sh` streams production into a temporary
  local Postgres, sanitizes identities, and uploads only the scrubbed dump.

## Unsanitized production data

Loading `production.dump` or any other unsanitized production copy requires
explicit approval and `ALLOW_UNSANITIZED_PREVIEW_DUMP=true`. Access is
time-limited, local dumps must be deleted after use, and the FERPA/PII risk
must be recorded with the approval.

## Bastion SSH

Production bastion SSH pins `YAWP_PROD_BASTION_HOST_FINGERPRINT`. Copy the
SHA256 fingerprint already used by production deploys. Do not invent a
fingerprint and do not use `StrictHostKeyChecking=accept-new`.

## After merge

1. Refresh the sanitized snapshot so `sanitized-preview.dump` exists.
   Local sync refuses to drop a database until that object is readable.
2. Set GitHub variable `PREVIEW_DB_DUMP_S3_URI` to that sanitized object if it
   still points at `production.dump`.
3. Update preview/demo host IAM so the instance role can read
   `sanitized-preview.dump`. Re-dispatch `Demo backup IAM guard` after this
   control plane is on `main`.
4. Apply `infra/preview-github-dump-access` if that stack is still used.
