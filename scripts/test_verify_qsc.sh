#!/usr/bin/env bash
set -euo pipefail
dir=$(cd -- "$(dirname -- "$0")" && pwd)
source "$dir/verify_qsc.sh"
tmp=$(mktemp -d)
trap 'rm -rf -- "$tmp"' EXIT
fixture="$tmp/example download.run"
check() { verify_qsc "$fixture" 3 900150983cd24fb0d6963f7d28e17f72 "${1:-0}"; }
expect_failure() {
    local output
    if output=$(check 2>&1) || [[ $output != *"$1"* ]]; then
        printf 'Expected %s, got %s\n' "$1" "$output" >&2
        exit 1
    fi
}
expect_failure 'Missing or incomplete'
printf '<!DOCTYPE html><html>Sign in' > "$fixture"
expect_failure 'Found HTML'
printf 'ab' > "$fixture"
expect_failure '2 of 3'
printf 'abcd' > "$fixture"
expect_failure 'exceeds'
printf 'abd' > "$fixture"
expect_failure 'Checksum mismatch'
printf 'abc' > "$fixture"
touch "$fixture.part"
expect_failure 'incomplete'
rm "$fixture.part"
check
if result=$(bash "$dir/verify_qsc.sh" "$fixture" 0 2>&1); then exit 1; fi
[[ $result == *'3 of 104701288'* ]]
touch "$fixture.crdownload"
expect_failure 'incomplete'
rm "$fixture.crdownload"
printf 'ab' > "$fixture"
(sleep 1; printf 'c' >> "$fixture") &
writer=$!
check 6
wait "$writer"
echo 'Installer verification fixtures passed.'
