#!/usr/bin/env bash
# Pin the production bastion SSH host key to a known SHA256 fingerprint.
# Never invent a fingerprint and never fall back to StrictHostKeyChecking=accept-new.

pin_bastion_host_key() {
  local host="$1"
  local known_hosts_path="$2"
  local fingerprint="${YAWP_PROD_BASTION_HOST_FINGERPRINT:-}"

  if [[ -z "$host" || -z "$known_hosts_path" ]]; then
    echo "Bastion host and known_hosts path are required to pin the SSH host key." >&2
    return 1
  fi
  if [[ -z "$fingerprint" ]]; then
    echo "YAWP_PROD_BASTION_HOST_FINGERPRINT is required to pin the production bastion host key. Copy the SHA256 fingerprint already used by production deploys; do not invent one." >&2
    return 1
  fi

  mkdir -p "$(dirname "$known_hosts_path")"
  local scanned_key
  scanned_key="$(ssh-keyscan -t ed25519 "$host" 2>/dev/null \
    | awk '$2 == "ssh-ed25519" { print; exit }')"
  if [[ -z "$scanned_key" ]]; then
    echo "Could not read the production bastion SSH host key." >&2
    return 1
  fi

  local observed_fingerprint
  observed_fingerprint="$(printf '%s\n' "$scanned_key" \
    | ssh-keygen -lf - -E sha256 \
    | awk '{ print $2 }')"
  if [[ "$observed_fingerprint" != "$fingerprint" ]]; then
    echo "Production bastion host key mismatch. Observed ${observed_fingerprint}." >&2
    return 1
  fi

  printf '%s\n' "$scanned_key" > "$known_hosts_path"
  chmod 600 "$known_hosts_path"
}
