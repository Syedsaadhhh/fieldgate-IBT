#!/usr/bin/env bash
# No installed SDK or station tools required. Run with bash scripts/test_doctor.sh.
set -euo pipefail
directory=$(cd -- "$(dirname -- "$0")" && pwd)
fixture=$(mktemp -d "$directory/.doctor.XXXXXXXX")
trap 'rm -rf -- "$fixture"' EXIT
home="$fixture/mock home"
sdk="$home/qnx800"
bin="$fixture/bin"
mkdir -p "$sdk/host" "$sdk/target" "$bin"

cat > "$sdk/qnxsdp-env.sh" <<'EOF'
export QNX_HOST="$HOME/qnx800/host"
export QNX_TARGET="$HOME/qnx800/target"
export PATH="$QNX_HOST:$PATH"
EOF
cat > "$sdk/host/qcc" <<'EOF'
#!/bin/bash
case $1 in
    -h) echo "${MOCK_HELP:--V list compiler versions}" >&2; exit 1 ;;
    -V|--version) echo 'Mock compiler 12.0.0' >&2; exit "${MOCK_STATUS:-0}" ;;
    *) exit 2 ;;
esac
EOF
for tool in cmake qemu-system-x86_64 git python3; do
    cat > "$bin/$tool" <<'EOF'
#!/bin/bash
[[ $1 == --version ]] || exit 2
case ${0##*/} in
    cmake) echo "cmake version ${MOCK_CMAKE:-3.16.0}" ;;
    python3) echo "Python ${MOCK_PYTHON:-3.12.0}" ;;
    git) echo 'git version 2.43.0' ;;
    qemu-system-x86_64) echo 'QEMU emulator version 8.2.2' ;;
esac
EOF
done
chmod +x "$sdk/host/qcc" "$bin"/*

run_case() {
    local description=$1 expected=$2 status=0
    shift 2
    output=$(env -i HOME="$home" PATH="$bin" "$@" /bin/bash "$directory/doctor.sh" 2>&1) || status=$?
    if (( status != expected )); then
        printf 'FAIL %s (expected %s, got %s)\n%s\n' "$description" "$expected" "$status" "$output" >&2
        exit 1
    fi
    printf 'Exit %d as expected: %s\n' "$status" "$description"
}
expect() {
    [[ $output == *"$1"* ]] || { printf 'Missing %s in:\n%s\n' "$1" "$output" >&2; exit 1; }
}

run_case 'minimum CMake and mock SDK' 0
expect "QNX_HOST=$sdk/host"
expect "QNX_TARGET=$sdk/target"
expect 'qcc -V: Mock compiler 12.0.0'
expect 'cmake version 3.16.0'
expect 'QEMU emulator version'
expect 'git version'
expect 'Python 3.'
expect 'KVM:'
if [[ ! -c /dev/kvm || ! -r /dev/kvm || ! -w /dev/kvm ]]; then
    expect 'software emulation is OK'
fi
expect 'required checks passed'
first=$output
run_case 'repeat unchanged' 0
[[ $output == "$first" ]] || { echo 'Output changed on repeat' >&2; exit 1; }
run_case 'newer CMake and alternate compiler help' 0 MOCK_CMAKE=4.0.1 MOCK_HELP=--version
expect 'qcc --version: Mock compiler'
run_case 'CMake below minimum' 1 MOCK_CMAKE=3.15.99
expect 'CMake >= 3.16'
run_case 'invalid CMake output' 1 MOCK_CMAKE=unknown
expect 'Cannot parse cmake version'
run_case 'failed compiler' 1 MOCK_STATUS=2
expect 'qcc -V did not report a version'
run_case 'unrecognized compiler help' 1 MOCK_HELP=unknown
expect 'Cannot determine the qcc version option'
run_case 'wrong Python major' 1 MOCK_PYTHON=2.7.18
expect 'Python 3 interpreter'
run_case 'missing setup script' 1 QNX_SDP_ENV="$fixture/missing"
expect 'Missing or unreadable SDP'
expect 'git version'
echo 'return 1' > "$fixture/broken.sh"
run_case 'setup script error' 1 QNX_SDP_ENV="$fixture/broken.sh"
expect 'Could not source'
rmdir "$sdk/target"
rm "$sdk/host/qcc" "$bin/git" "$bin/qemu-system-x86_64"
run_case 'aggregate missing SDK directory and tools' 1
expect 'QNX_TARGET must point to an existing SDK directory'
expect 'qcc missing'
expect 'qemu-system-x86_64 missing'
expect 'git missing'
expect '4 required check(s) failed'
echo 'All doctor tests passed.'
