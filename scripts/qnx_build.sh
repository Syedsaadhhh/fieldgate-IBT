#!/usr/bin/env bash
# Cross-compile FieldGate for QNX 8.0 x86_64.
# Run on the WarpStation; requires ~/qnx800/qnxsdp-env.sh.
set -euo pipefail

if [ -z "${QNX_TARGET:-}" ]; then
  # shellcheck disable=SC1090
  source "$HOME/qnx800/qnxsdp-env.sh" >/dev/null
fi

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
BUILD="${ROOT}/out/x86_64"

cmake -S "$ROOT" -B "$BUILD" \
  -DCMAKE_TOOLCHAIN_FILE="${ROOT}/cmake/qnx-x86_64.cmake" \
  -DCMAKE_BUILD_TYPE=Release \
  -DCMAKE_C_FLAGS="-D_QNX_SOURCE" \
  -DCMAKE_CXX_FLAGS="-D_QNX_SOURCE"

cmake --build "$BUILD" -j"$(nproc)"

echo "--- built binaries ---"
for bin in fg-netd fg-host-arbiter fgctl fglog; do
  path="${BUILD}/apps/${bin}/${bin}"
  if [ -f "$path" ]; then
    file "$path"
  fi
done
