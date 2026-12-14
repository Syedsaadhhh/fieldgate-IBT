# Run 1 repository map

Planned paths from the backend prompt §5. Stop after the requirements draft for approval.

| Path | Responsibility |
|---|---|
| `README.md`, `LICENSE`, `THIRD_PARTY.md` | Demo, reproducible build, target, evidence links, notices and licences |
| `.kiro/steering/`, `.kiro/specs/fieldgate-run1/` | Product, technology, structure and Run 1 requirements. Design and tasks follow approval. |
| `core/`, `core/tests/` | Portable state machine, limits, configuration, hash chain and host tests |
| `include/fieldgate/` | Public headers including `proto.h` |
| `qnx/arbiter/`, `qnx/tractor-sim/`, `qnx/fgctl/` | Guest adapters, simulated tractor and operator CLI |
| `isobus/netd/`, `isobus/implement-sim/` | Tractor-side parser and simulated implement |
| `third_party/AgIsoStack-plus-plus`, `third_party/socketcan`, `patches/agisostack/` | Pinned dependencies and numbered patches |
| `cmake/qnx-x86_64.cmake`, `cmake/qnx-aarch64le.cmake` | Target toolchains |
| `image/` | Image inputs, SLM, secpol and startup sources |
| `scripts/` | `doctor.sh`, `build.sh`, `image.sh`, `run-qemu.sh`, `campaign.py` |
| `results/` | Reviewed FieldGate campaign JSON and CSV |
| `docs/` | `PROGRESS.md`, `DECISIONS.md`, `SECURITY.md`, `FAULTS.md`, `QNX_EVIDENCE.md` (feature, file/function, command and expected output) |
