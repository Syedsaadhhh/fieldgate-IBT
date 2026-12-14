#!/usr/bin/env bash
# Vendor metadata: https://www.qnx.com/download/feature.html?programid=79441
set -euo pipefail

verify_qsc() {
    local file=$1 bytes=$2 digest=$3 wait_seconds=$4 size actual
    local deadline=$((SECONDS + wait_seconds))
    while :; do
        if [[ -L $file || ( -e $file && ! -f $file ) ]]; then
            echo 'Expected a regular installer file.' >&2
            return 1
        fi
        size=0
        if [[ -f $file ]]; then
            size=$(stat -c %s -- "$file") || return 1
            if head -c 1024 -- "$file" | LC_ALL=C grep -aiEq '<(!doctype html|html|form)([[:space:]>]|$)'; then
                echo 'Found HTML. Sign in to myQNX and download the Linux installer again.' >&2
                return 1
            fi
            if (( size > bytes )); then
                echo 'File exceeds the published installer size.' >&2
                return 1
            fi
            if (( size == bytes )) && [[ ! -e $file.part && ! -e $file.crdownload ]]; then
                break
            fi
        fi
        if (( SECONDS >= deadline )); then
            printf 'Missing or incomplete download (%s of %s bytes) at %s\n' "$size" "$bytes" "$file" >&2
            return 1
        fi
        sleep 2
    done
    actual=$(md5sum < "$file") || return 1
    if [[ ${actual%% *} != "$digest" ]]; then
        echo 'Checksum mismatch. Do not run this installer.' >&2
        return 1
    fi
    printf 'Published size and MD5 match for %s\n' "$file"
}

if [[ ${BASH_SOURCE[0]} == "$0" ]]; then
    file=${1:-$HOME/Downloads/qnx-setup-2.0.4-202501021438-linux.run}
    wait_seconds=${2:-0}
    if [[ $# -gt 2 || ! $wait_seconds =~ ^(0|[1-9][0-9]{0,4})$ ]]; then
        echo 'Usage: verify_qsc.sh [installer-path [wait-seconds]]' >&2
        exit 2
    fi
    verify_qsc "$file" 104701288 bca161a97ab3e14189cf8e7c8227fb7d "$wait_seconds"
fi
