#!/usr/bin/env bash
# Refuse unsanitized production dump objects unless an operator explicitly opts in.

assert_preview_dump_is_sanitized() {
  local dump_uri="${1:-}"
  local setting_name="${2:-PREVIEW_DB_DUMP_S3_URI}"
  if [[ -z "$dump_uri" ]]; then
    echo "Preview dump URI is required" >&2
    return 1
  fi
  if [[ "$dump_uri" == *"production.dump"* && "${ALLOW_UNSANITIZED_PREVIEW_DUMP:-false}" != "true" ]]; then
    echo "Refusing to restore unsanitized dump ${dump_uri}." >&2
    echo "Change ${setting_name} to s3://yawp-preview-videos/sanitized-preview.dump in scripts/production-sync.env." >&2
    echo "Leave ALLOW_UNSANITIZED_PREVIEW_DUMP unset unless an approved exception is required." >&2
    return 1
  fi
}

require_preview_dump_object_exists() {
  local dump_uri="${1:-}"
  shift || true
  local aws_cmd=("$@")
  if [[ ${#aws_cmd[@]} -eq 0 ]]; then
    aws_cmd=(aws)
  fi
  if [[ ! "$dump_uri" =~ ^s3://[^/]+/.+ ]]; then
    echo "Sanitized dump URI must be an s3://bucket/key URI (got: '${dump_uri}')." >&2
    return 1
  fi
  local s3_path="${dump_uri#s3://}"
  local bucket="${s3_path%%/*}"
  local key="${s3_path#*/}"
  if ! "${aws_cmd[@]}" s3api head-object --bucket "$bucket" --key "$key" >/dev/null 2>&1; then
    echo "Sanitized dump ${dump_uri} does not exist or is not readable." >&2
    echo "Refresh it with bun run db:refresh-sanitized-preview-data --yes before restoring locally." >&2
    echo "The local database was not dropped." >&2
    return 1
  fi
}
