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

export DEBIAN_FRONTEND=noninteractive
apt=(sudo --non-interactive --preserve-env=DEBIAN_FRONTEND apt-get -o Acquire::Retries=3 -o DPkg::Lock::Timeout=120)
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

mkdir -p "$HOME/.ssh"
chmod 700 "$HOME/.ssh"
touch "$HOME/.ssh/authorized_keys"
chmod 600 "$HOME/.ssh/authorized_keys"
keys=$(curl -fsSL --retry 3 https://github.com/Syedsaadhhh.keys)
key_count=0
while IFS= read -r key; do
    if [[ $key == ssh-ed25519\ * ]]; then
        grep -qxF -- "$key" "$HOME/.ssh/authorized_keys" || printf '%s\n' "$key" >> "$HOME/.ssh/authorized_keys"
        key_count=$((key_count + 1))
    fi
done <<< "$keys"
if (( key_count == 0 )); then
    echo 'No Ed25519 SSH keys found for the repository owner.' >&2
    exit 1
fi

# Tailnet traffic reaches the local SSH server; it need not listen on public interfaces.
if [[ ! -f /etc/ssh/sshd_config.d/00-fieldgate-local.conf ]]; then
    printf 'ListenAddress 127.0.0.1\n' | sudo -n tee /etc/ssh/sshd_config.d/00-fieldgate-local.conf >/dev/null
    sudo -n /usr/sbin/sshd -t
    sudo -n systemctl daemon-reload
    sudo -n systemctl restart ssh.socket || sudo -n systemctl restart ssh.service
fi
sudo -n tailscale serve --bg --tcp=22 tcp://127.0.0.1:22 || \
    echo 'After signing in, retry: sudo tailscale serve --bg --tcp=22 tcp://127.0.0.1:22'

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
