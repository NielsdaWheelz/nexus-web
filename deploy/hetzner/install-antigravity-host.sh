#!/usr/bin/env bash
# Install the contained Antigravity host profile's identities, directories and units.
# Run as root from a directory holding this script's sibling files:
#   sudo bash install-antigravity-host.sh <owner-account-uuid>
# Idempotent. Leaves nexus-antigravity.socket disabled. Does not install the CLI,
# its digest, the kernel scripts or settings.json; see
# docs/issues/release-antigravity-personal.md.
set -euo pipefail
owner=$1
[[ $owner =~ ^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$ ]] || {
  echo "owner must be a lowercase account uuid" >&2; exit 2; }
here=$(dirname "$(readlink -f "$0")")

# The worker's container and the tmpfiles bridge directory use these numbers, so
# systemd-sysusers' fallback to another free id would be a silent mismatch.
exact() {
  local actual
  actual=$(getent group "$2" | cut -d: -f1) || true
  [ -z "$actual" ] || [ "$actual" = "$1" ] || { echo "gid $2 already belongs to $actual" >&2; return 1; }
  actual=$(getent group "$1" | cut -d: -f3) || true
  [ -z "$actual" ] || [ "$actual" = "$2" ] || { echo "group $1 already has gid $actual" >&2; return 1; }
  actual=$(getent passwd nexus-agi | cut -d: -f4) || true
  [ -z "$actual" ] || [ "$actual" = 10002 ] || { echo "user nexus-agi has primary gid $actual" >&2; return 1; }
}
exact nexus-worker 10001
exact nexus-agi 10002
install -D -o root -g root -m 0644 "$here/nexus-antigravity.sysusers.conf" /etc/sysusers.d/nexus-antigravity.conf
systemd-sysusers /etc/sysusers.d/nexus-antigravity.conf
exact nexus-worker 10001
exact nexus-agi 10002
getent group nexus-worker nexus-agi >/dev/null
[ "$(getent passwd nexus-agi | cut -d: -f6,7)" = /var/lib/nexus-antigravity:/usr/sbin/nologin ]

{ cat "$here/nexus-antigravity.tmpfiles.conf"
  echo "d /run/nexus-antigravity/cwd/$owner 0710 nexus-agi 10002 -"
} > /etc/tmpfiles.d/nexus-antigravity.conf.new
chmod 0644 /etc/tmpfiles.d/nexus-antigravity.conf.new
mv /etc/tmpfiles.d/nexus-antigravity.conf.new /etc/tmpfiles.d/nexus-antigravity.conf
systemd-tmpfiles --create /etc/tmpfiles.d/nexus-antigravity.conf

install -o root -g root -m 0644 "$here/nexus-antigravity.socket" "$here/nexus-antigravity@.service" /etc/systemd/system/
install -D -o root -g root -m 0755 "$here/login-antigravity.py" /opt/nexus-antigravity/login
systemctl daemon-reload
