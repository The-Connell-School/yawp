#!/usr/bin/env bash
# Seed databases do not load a dump, so dump URI defaults must not look like a
# data-source change. Demo deploys refuse to replace yawp_demo when the
# fingerprint changes and DEMO_RESET_DATA=false.

preview_data_source_fingerprint() {
  local data_mode="${DATA_MODE:-seed}"
  local dump_uri="${DUMP_URI:-}"
  local dump_version="${DUMP_VERSION:-unversioned}"
  if [[ "$data_mode" == "seed" ]]; then
    printf '%s\n' "seed"
    return 0
  fi
  printf '%s\n' "${data_mode}:${dump_uri}:${dump_version}"
}

preview_data_source_mode() {
  local fingerprint="${1:-}"
  printf '%s\n' "${fingerprint%%:*}"
}

preview_data_source_fingerprints_match() {
  local current="${1:-}"
  local requested="${2:-}"
  if [[ -z "$current" || -z "$requested" ]]; then
    return 1
  fi
  if [[ "$current" == "$requested" ]]; then
    return 0
  fi
  # Legacy demo fingerprints included the unused dump URI:
  # seed:s3://yawp-preview-videos/production.dump:unversioned
  if [[ "$(preview_data_source_mode "$current")" == "seed" && "$(preview_data_source_mode "$requested")" == "seed" ]]; then
    return 0
  fi
  return 1
}
