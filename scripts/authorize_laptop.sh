#!/usr/bin/env bash
# Run as the desktop user with the laptop's Tailscale IPv4 and public fingerprint.
set -euo pipefail
umask 077
ip=${1:-}
fingerprint=${2:-}
if [[ $# != 2 || ! $ip =~ ^100\.([1-9][0-9]{1,2})\.(0|[1-9][0-9]{0,2})\.(0|[1-9][0-9]{0,2})$ ]] ||
   (( BASH_REMATCH[1] < 64 || BASH_REMATCH[1] > 127 || BASH_REMATCH[2] > 255 || BASH_REMATCH[3] > 255 )) ||
   [[ ! $fingerprint =~ ^SHA256:[A-Za-z0-9+/]{43}$ ]]; then
    echo 'Supply a Tailscale IPv4 address and SHA256 Ed25519 public key fingerprint.' >&2
    exit 2
fi

keys=$(curl -fsS --retry 3 https://github.com/Syedsaadhhh.keys)
selected=''
while read -r algorithm blob _; do
    [[ $algorithm == ssh-ed25519 && $blob =~ ^[A-Za-z0-9+/]+$ ]] || continue
    candidate="$algorithm $blob"
    info=$(ssh-keygen -E sha256 -lf - <<< "$candidate") || continue
    if [[ $info == "256 $fingerprint "*"(ED25519)" ]]; then
        selected=$candidate
        break
    fi
done <<< "$keys"
if [[ -z $selected ]]; then
    echo 'No matching Ed25519 key in the GitHub public key list.' >&2
    exit 1
fi

file=$HOME/.ssh/authorized_keys
entry="from=\"$ip\" $selected"
if [[ -L $HOME/.ssh || -L $file || ( -e $file && ! -f $file ) ]]; then
    echo 'Review the SSH paths before changing access.' >&2
    exit 1
fi
mkdir -p "$HOME/.ssh"
chmod 700 "$HOME/.ssh"
touch "$file"
chmod 600 "$file"
present=false
while IFS= read -r line || [[ -n $line ]]; do
    if [[ $line == "$entry" ]]; then
        present=true
    elif [[ $line == *"$selected"* ]]; then
        echo 'This key already has a different rule. Review authorized_keys manually.' >&2
        exit 1
    fi
done < "$file"
if [[ $present == false ]]; then
    if [[ -s $file && -n $(tail -c 1 "$file") ]]; then printf '\n' >> "$file"; fi
    printf '%s\n' "$entry" >> "$file"
fi
echo 'Laptop key configured for the specified Tailscale address.'
