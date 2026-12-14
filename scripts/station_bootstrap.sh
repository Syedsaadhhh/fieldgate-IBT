#!/usr/bin/env bash
set -euo pipefail

if (( EUID == 0 )); then
    echo 'Run as your desktop user, not root.' >&2
    exit 1
fi

. /etc/os-release
if [[ $ID != ubuntu || $VERSION_CODENAME != noble ]]; then
    echo 'This bootstrap targets Ubuntu 24.04.' >&2
    exit 1
fi

mkdir -p "$HOME/work" "$HOME/qnx-target"
umask 077
if [[ ! -e $HOME/.station_marker ]]; then
    date -Is > "$HOME/.station_marker"
fi

sudo -v
apt=(sudo -n env DEBIAN_FRONTEND=noninteractive apt-get -o Acquire::Retries=3 -o DPkg::Lock::Timeout=120)
"${apt[@]}" update
"${apt[@]}" install -y ca-certificates curl git gh build-essential cmake ninja-build pkg-config python3 tmux \
    qemu-system-x86 qemu-utils libvirt-daemon-system libvirt-clients openssh-server

if ! command -v tailscale >/dev/null; then
    temp_dir=$(mktemp -d)
    trap 'rm -f "$temp_dir/tailscale.gpg" "$temp_dir/tailscale.list"; rmdir "$temp_dir"' EXIT
    repo=https://pkgs.tailscale.com/stable/ubuntu
    curl -fsSL --retry 3 "$repo/noble.noarmor.gpg" -o "$temp_dir/tailscale.gpg"
    curl -fsSL --retry 3 "$repo/noble.tailscale-keyring.list" -o "$temp_dir/tailscale.list"
    sudo -n install -m 0644 "$temp_dir/tailscale.gpg" /usr/share/keyrings/tailscale-archive-keyring.gpg
    sudo -n install -m 0644 "$temp_dir/tailscale.list" /etc/apt/sources.list.d/tailscale.list
    "${apt[@]}" update
    "${apt[@]}" install -y tailscale
fi

sudo -n usermod -aG kvm,libvirt "$USER"
sudo -n systemctl enable --now tailscaled.service

# Preserve the provider's SSH service and any existing access rules.
if [[ -n ${LAPTOP_IP:-} && -n ${LAPTOP_FINGERPRINT:-} ]]; then
    bash "$(dirname "$0")/authorize_laptop.sh" "$LAPTOP_IP" "$LAPTOP_FINGERPRINT"
else
    echo 'To enable laptop access, run bash scripts/authorize_laptop.sh <laptop-tailnet-ipv4> <SHA256:fingerprint>'
fi

if [[ -c /dev/kvm ]]; then
    echo 'KVM device AVAILABLE. Log out and back in for group membership to apply.'
else
    echo 'KVM device unavailable. Check nested virtualization in WarpStations.'
fi
if ip=$(tailscale ip -4 2>/dev/null); then
    printf 'SSH: %s@%s\n' "$USER" "$ip"
else
    echo 'Connect this desktop to the laptop’s tailnet with: sudo tailscale up'
fi
