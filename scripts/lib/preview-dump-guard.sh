#!/usr/bin/env bash
# Refuse unsanitized production dump objects unless an operator explicitly opts in.

assert_preview_dump_is_sanitized() {
  local dump_uri="${1:-}"
  if [[ -z "$dump_uri" ]]; then
    echo "Preview dump URI is required" >&2
    return 1
  fi
  if [[ "$dump_uri" == *"production.dump"* && "${ALLOW_UNSANITIZED_PREVIEW_DUMP:-false}" != "true" ]]; then
    echo "Refusing to restore production.dump without ALLOW_UNSANITIZED_PREVIEW_DUMP=true. Use s3://yawp-preview-videos/sanitized-preview.dump." >&2
    return 1
  fi
}
