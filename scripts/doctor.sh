#!/usr/bin/env bash
# Run with bash scripts/doctor.sh. Override QNX_SDP_ENV for a nonstandard SDK path.
# Collect all failures in one pass. Vendor setup scripts may read unset variables.
failures=0
fail() {
    printf 'FAIL: %s\n' "$1" >&2
    failures=$((failures + 1))
}

check_qcc() {
    local help flag version
    if ! command -v qcc >/dev/null; then
        fail 'qcc missing from PATH after SDP setup. Check QNX_HOST.'
        return
    fi

    # Probe installed help first. Some tools print usage on stderr and exit nonzero.
    help=$(qcc -h 2>&1)
    if command -v use >/dev/null; then
        help+=$'\n'$(use qcc 2>&1)
    fi
    if [[ $help == *--version* ]]; then
        flag=--version
    elif [[ $help == *-V* ]]; then
        flag=-V
    else
        fail 'Cannot determine the qcc version option. Inspect qcc -h or use qcc.'
        return
    fi
    if version=$(qcc "$flag" 2>&1) && [[ $version =~ [0-9]+\.[0-9]+ ]]; then
        printf 'qcc %s: %s\n' "$flag" "$version"
    else
        fail "qcc $flag did not report a version. Check the SDK setup and licence locally."
    fi
}

check_sdk() {
    local setup=${QNX_SDP_ENV:-$HOME/qnx800/qnxsdp-env.sh} name
    printf 'SDP environment: %s\n' "$setup"
    if [[ ! -f $setup || ! -r $setup ]]; then
        fail 'Missing or unreadable SDP environment script. Set QNX_SDP_ENV to the correct qnxsdp-env.sh path.'
        return
    fi
    # shellcheck disable=SC1090
    if ! source "$setup"; then
        fail "Could not source $setup. Check the SDP installation."
        return
    fi
    for name in QNX_HOST QNX_TARGET; do
        printf '%s=%s\n' "$name" "${!name:-<unset>}"
        if [[ ! -d ${!name} ]]; then
            fail "$name must point to an existing SDK directory. Check $setup."
        fi
    done
    check_qcc
}

check_tool() {
    local tool=$1 version
    if ! command -v "$tool" >/dev/null; then
        fail "$tool missing from PATH. Check the station prerequisites."
        return
    fi
    if ! version=$("$tool" --version 2>&1) || [[ -z $version ]]; then
        fail "$tool --version failed. Check the installed executable."
        return
    fi
    version=${version%%$'\n'*}
    printf '%s: %s\n' "$tool" "$version"
    if [[ $tool == cmake ]]; then
        if [[ ! $version =~ ^cmake[[:space:]]version[[:space:]]([0-9]+)\.([0-9]+)(\.|[[:space:]]|$) ]]; then
            fail 'Cannot parse cmake version. CMake >= 3.16 is required.'
        elif (( 10#${BASH_REMATCH[1]} < 3 || (10#${BASH_REMATCH[1]} == 3 && 10#${BASH_REMATCH[2]} < 16) )); then
            fail 'CMake >= 3.16 is required. Update cmake or check PATH.'
        fi
    elif [[ $tool == python3 && $version != 'Python 3.'* ]]; then
        fail 'python3 must resolve to a Python 3 interpreter.'
    fi
}

check_sdk
for tool in cmake qemu-system-x86_64 git python3; do
    check_tool "$tool"
done

if [[ -c /dev/kvm && -r /dev/kvm && -w /dev/kvm ]]; then
    echo 'KVM: /dev/kvm accessible (read/write).'
else
    echo 'KVM: /dev/kvm unavailable or inaccessible. QEMU software emulation is OK.'
fi

if (( failures )); then
    printf 'FieldGate doctor: %d required check(s) failed.\n' "$failures" >&2
    exit 1
fi
echo 'FieldGate doctor: required checks passed.'
