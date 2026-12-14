#!/usr/bin/env bash
# Exercise only temporary keys, a fixture GitHub response and an isolated home.
set -euo pipefail
dir=$(cd -- "$(dirname -- "$0")" && pwd)
tmp=$(mktemp -d)
trap 'rm -rf -- "$tmp"' EXIT
export HOME="$tmp"
export PATH="$tmp:$PATH"
for name in laptop other; do
    ssh-keygen -q -t ed25519 -N '' -f "$tmp/$name"
done
cat > "$tmp/curl" <<'EOF'
#!/usr/bin/env bash
cat "$HOME/other.pub" "$HOME/laptop.pub"
EOF
chmod +x "$tmp/curl"
ip=100.64.0.1
fp=$(ssh-keygen -lf "$tmp/laptop.pub" | awk '{print $2}')
file=$HOME/.ssh/authorized_keys
run() { bash "$dir/authorize_laptop.sh" "$@"; }
reject() {
    if run "$@" 2>/dev/null; then echo 'Unexpected acceptance' >&2; exit 1; fi
}
for bad in 100.63.1.1 100.128.1.2 100.70.256.3 192.168.1.1 '100.64.1.1,*'; do
    reject "$bad" "$fp"
done
reject "$ip" 'SHA256:AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'
[[ ! -e $file ]]
mkdir -p "$HOME/.ssh"
printf '# retained' > "$file"
run "$ip" "$fp"
run "$ip" "$fp"
expected=$(cut -d' ' -f1,2 "$tmp/laptop.pub")
[[ $(cat "$file") == $'# retained\n'"from=\"$ip\" $expected" ]]
reject 100.64.0.2 "$fp"
[[ $(wc -l < "$file") -eq 2 ]]
echo 'Passed address validation, key selection, preservation, repeat and conflict checks.'
