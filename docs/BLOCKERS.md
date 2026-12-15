# Open setup blockers

Updated 15 December 2026, 18:00 UTC. See [PROGRESS.md](PROGRESS.md) for the checks already completed.

There are no blockers to the Run 2 deliverable. Everything below is either resolved or explicitly recorded as not run.

| Item | Current evidence | Status |
|---|---|---|
| QNX Software Center and SDP | SDP 8.0 installed at `~/qnx800` on WarpStation; `qcc -V` lists the x86_64 target. | Resolved |
| QNX guest | QNX 8.0 x86_64 guest built with `mkqnximage`, boots under QEMU/KVM, SSH on station `localhost:2224`, key auth installed on the serial console. `uname -a` in the guest: `QNX noname 8.0.0 ... x86pc x86_64`. | Resolved |
| QNX cross-compile | `scripts/qnx_build.sh` with `cmake/qnx-x86_64.cmake` produced `fg-netd`, `fg-host-arbiter`, `fgctl` and `fglog` as x86_64 ELF for `/usr/lib/ldqnx-64.so.2`. | Resolved |
| On-target bring-up | N0 run on the guest reached ACTIVE at 10.001 km/h, 94 chained records, `fglog verify` reported OK. Transcript in [results/qnx_bringup.txt](results/qnx_bringup.txt). | Resolved |
| On-target campaign | Ten trials per case on the guest; 80/80 passed. Latency p50: F10 102 ms, F5 8 ms, F1 314 ms, F3 285 ms, F6 618 ms. Results in [results/campaign.json](results/campaign.json) and [results/campaign.csv](results/campaign.csv). | Resolved |
| QNX replay recordings | Eight scenarios recorded from the guest binaries and served by the deployed replay build. | Resolved |
| Station Git access | Repo-scoped deploy key installed; station pushes land on `main`. | Resolved |
| Station outage | The station was unreachable from ~17:30 UTC for about five hours (Tailscale offline). It came back without intervention and all subsequent work ran there. No data was lost. | Resolved |
| F7 unprivileged setpoint write | Not run on the guest: the image has no privilege-drop helper (`su` is absent), so the probe only ran in the host harness. The campaign marks F7 as not run rather than counting passes. | Not run (documented) |
| Upstream AgIsoStack++ suite on guest | The suite cross-compiled and linked for QNX. A guest run passed 214 tests before a memory fault, which stops the run; no full guest pass is claimed. The host suite remains 935/935. | Partial (documented) |
| Heartbeat supervision | Deliberately disabled (`heartbeat_timeout_ms=0`). Command freshness is the silence detector; this is a design decision, not a gap. | By design |

## SDK checks on Ubuntu

```bash
cd ~/work/fieldgate
source ~/qnx800/qnxsdp-env.sh
qcc -V
bash scripts/doctor.sh
mkqnximage --help
```

Keep credentials, license files, installer downloads and generated images outside the checkout.
