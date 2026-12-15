# Open setup and Run 1 checks

Updated 15 December 2026. See [PROGRESS.md](PROGRESS.md) for the checks already completed.

| Item | Current evidence | Completion check |
|---|---|---|
| QNX Software Center and SDP | The Linux installer reached its agreement in `fg-qsc`. The account holder must review the terms and sign in with the myQNX account that holds the deployed seat. | Install SDP 8.0 to `~/qnx800`, then run the compiler checks below. |
| QNX guest | The Ubuntu host can start QEMU with KVM. Guest boot and SSH remain unverified. | Check the installed `mkqnximage --help` before creating the x86_64 guest. Verify SSH and `uname -a` inside the guest. |
| Station Git access | Resolved. A repo-scoped read-write deploy key (`warpstation-2026-12-15`) is installed and the station fetched `1b3ccbb`. | Confirm the next station push appears on GitHub `main`. |
| Requirements | Resolved. The user supplied v4 and instructed the run to finish; v4 is now the baseline. | Keep the v4 IDs stable for Run 2. |
| `fg-netd` host build | Not started. The submodule is cloned but the AgIsoStack++ host build and VirtualCAN harness have not run. | `cmake`/`ninja` the submodule on Ubuntu, then run the N0 and fault profiles through the Linux adapter. |
| QNX cross-compile | Blocked on SDP. `scripts/qnx_build.sh` and the CMake toolchain file must be checked against the installed `qcc`. | `source ~/qnx800/qnxsdp-env.sh && bash scripts/qnx_build.sh` links every binary with no warnings in our code. |
| On-target campaign | Blocked on SDP and guest. | Run the campaign on the guest and record pass counts and FieldGate reaction times in `docs/results/campaign.json`. |

## SDK checks on Ubuntu

```bash
cd ~/work/fieldgate
source ~/qnx800/qnxsdp-env.sh
qcc -V
bash scripts/doctor.sh
mkqnximage --help
```

Confirm that the compiler lists the x86_64 target. Keep credentials, license files, installer downloads and generated images outside the checkout.
