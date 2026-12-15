# FieldGate setup checkpoints

**Current phase · P5, QNX on-target verified and replay console deployed.** The portable core, the upstream AgIsoStack++ suite, the QNX cross-compile, the QNX guest bring-up, the on-target campaign and the replay recordings all pass. See [open blockers](BLOCKERS.md) and [Run 1 decisions](DECISIONS.md).

## 2026-12-15 · Ubuntu 24.04.5 LTS, x86_64

| Check | Result | Evidence |
|---|---|---|
| Persistent home | Passed | `cat ~/.station_marker` returned the original `2026-12-15T01:35:49+05:00` after a dashboard stop and start. `df -h /` reported 93 GB free. |
| Build tools | Located | `which` found Git, gh, tmux, curl, Python 3, CMake and QEMU. |
| Hardware acceleration | Passed startup | QEMU 8.2.2 entered its monitor with `-accel kvm` as the desktop user and exited successfully on `quit`. It warned that CPUID.80000001H:ECX.svm was unsupported. The test used no guest image. |
| Guest networking | Host ready | A fresh group context could run `virsh -c qemu:///system net-list --all`. The default network was active, persistent and set to autostart. The original terminal still lacked libvirt permissions. |
| Preflight fixtures | Passed locally | `bash scripts/test_doctor.sh` passed 11 mock cases under Git Bash. |
| License assignment | Deployed | myQNX License Manager showed the SDP 8.0 Non-Commercial seat as Deployed to the signed-in account. Software Center activation on Ubuntu remains a separate check. |
| Linux installer | Verified on Windows | `bash scripts/verify_qsc.sh /e/fieldgate-setup/qnx-setup-2.0.4-202501021438-linux.run` matched the [published](https://www.qnx.com/download/feature.html?programid=79441) 104701288 bytes and MD5. The copy on E: also matched the original SHA-256. Keep this installer outside Git. |
| Laptop access | Passed | The Ed25519 host fingerprint matched the Ubuntu console. `ssh -o BatchMode=yes warp 'id -un && hostname'` reached the intended user on `warpstation` with the dedicated key. Both authorized laptop keys are restricted to the laptop's Tailscale address. The key list has mode 600. |
| Cloud checkout | Passed | Cloned the SHA-256-verified `main` bundle into `~/work/fieldgate`. `git fsck --no-dangling` passed. `git rev-parse HEAD` matched the private GitHub branch at `9fbe1c6` on initial import. |
| Ubuntu setup tests | Passed | `bash scripts/test_authorize_laptop.sh`, `bash scripts/test_doctor.sh` (11 cases) and `bash scripts/test_verify_qsc.sh` passed. These tests use fixtures. |
| Installer on Ubuntu | Passed | The transferred installer matched the Windows SHA-256. `bash scripts/verify_qsc.sh` verified its published size and MD5 on Ubuntu. The installer's `--check` passed. The installer reached the agreement screen in `tmux` session `fg-qsc`. |
| Ubuntu preflight before SDK installation | Blocked | `bash scripts/doctor.sh` exited 1 with one missing prerequisite, `~/qnx800/qnxsdp-env.sh`. It found CMake 3.28.3, QEMU 8.2.2, Git 2.43.0, Python 3.12.3 and read/write access to `/dev/kvm`. |

To repeat the host checks after a fresh login, run these as the desktop user.

```bash
id
echo quit | qemu-system-x86_64 -accel kvm -S -display none -monitor stdio
virsh -c qemu:///system net-list --all
```

## 2026-12-15 · Run 1 host implementation

| Check | Result | Evidence |
|---|---|---|
| Scope baseline | Adopted | The user supplied `kiro_run1_MEGA_autonomous.md` v4 and instructed the run to finish. The [requirements](../.kiro/specs/fieldgate-run1/requirements.md) now use v4: VirtualCAN, F10, ten-trial campaign, `reject_limit=3`. |
| Station Git push | Passed | Added a repo-scoped read-write deploy key (`warpstation-2026-12-15`). `git fetch origin` advanced the station from `9fbe1c6` to `1b3ccbb`. |
| AgIsoStack++ submodule | Cloned | `git submodule add --depth 1 https://github.com/Open-Agriculture/AgIsoStack-plus-plus third_party/AgIsoStack-plus-plus` exited 0 on Ubuntu. |
| Portable core | Passed | `make -C core test` on Ubuntu 24.04 with GCC 13.3.0: `217 checks, 0 failures`, flags `-std=c11 -Wall -Wextra -Werror -pedantic`. |
| Core coverage | Passed | Tests cover INIT/STANDBY/ARMED/ACTIVE/SAFE_STOP, authorize, ramp clamp, over-speed rejection and latch, command timeout, unauthorized NAME, identity change, netd disconnect and latch, reset-only-when-stopped, ESTOP, disarm, reversal, status JSON, SHA-256 NIST vectors and hash-chain tamper detection. |
| Log chain | Passed | Three appended records verified intact. Changing `AUTHORIZE` in record 2 made `fg_log_verify` fail at sequence 2. |

The core result is host-only. It was later superseded by the QNX cross-compile and on-target runs recorded in the Run 2 section below.

## 2026-12-15 · AgIsoStack++ host suite

| Check | Result | Evidence |
|---|---|---|
| Upstream host build and tests | Passed | `cmake -B build/ais-host -S third_party/AgIsoStack-plus-plus -DBUILD_TESTING=ON -DBUILD_COVERAGE=OFF -GNinja && ninja -C build/ais-host -j4 && ctest --test-dir build/ais-host -j4 --output-on-failure` exited 0. CTest reported `100% tests passed, 0 tests failed out of 935` in 21.61 s. |
| `fg-netd` host build | Passed | `cmake -B build/host -S . -GNinja -DCMAKE_BUILD_TYPE=Release && ninja -C build/host -j4` linked `fg-netd` and `fg-host-arbiter` from 71 targets with `CAN_DRIVER=VirtualCAN`. |
| `fg-netd` VirtualCAN run | Passed | `fg-netd --fault N0 --duration-ms 5000 --binary | fg-host-arbiter --status-ms 0` decoded PGN 0xFD43 commands from NAME `0xa0008000afe00007`, entered ACTIVE, recorded 40 clamps and 0 false SAFE_STOPs. `FINAL state=ACTIVE`, 53 log events. |
| Fault smoke, one run each | Passed | F1: `SAFE_STOP`/`OVERSPEED` at 2225 ms after 3 rejections. F2: stayed `ACTIVE` and clamped the step. F3: `SAFE_STOP`/`TIMEOUT` at 2224 ms. F5: `SAFE_STOP`/`NETD_DOWN` at 2000 ms. F6: `SAFE_STOP`/`UNAUTHORIZED`. F10: `SAFE_STOP`/`IDENTITY`. These are single smoke runs, not the ten-trial campaign. |

The upstream suite is a host-only context result. Run 2 then built and ran FieldGate itself on QNX; see the Run 2 section below.

## 2026-12-15 · Run 2, QNX 8.0 on target

| Check | Result | Evidence |
|---|---|---|
| SDP and cross-compile | Passed | SDP 8.0 at `~/qnx800`. `scripts/qnx_build.sh` with `cmake/qnx-x86_64.cmake` produced `fg-netd`, `fg-host-arbiter`, `fgctl` and `fglog` as x86_64 ELF with interpreter `/usr/lib/ldqnx-64.so.2`. |
| Guest | Passed | `mkqnximage` x86_64 image booted under QEMU with KVM. `uname -a` in the guest: `QNX noname 8.0.0 2026/10/30-09:10:05EDT x86pc x86_64`. SSH on station `localhost:2224`; key auth installed from the serial console. |
| Bring-up | Passed | Both processes in `pidin`; N0 run ACTIVE at 10.001 km/h with 94 chained records; `fglog verify` reported `OK records=94 head=5f9585b6…`. Transcript: [results/qnx_bringup.txt](results/qnx_bringup.txt). |
| On-target campaign | Passed | 80/80 trials passed across eight cases in [results/campaign.json](results/campaign.json) and [results/campaign.csv](results/campaign.csv). p50 latch after trigger: F10 102 ms, F5 8 ms, F1 314 ms, F3 285 ms, F6 618 ms. F7 is marked not run because the guest image has no privilege-drop helper. |
| Replay recordings | Passed | Eight scenarios in `web/public/recordings`; seven were recorded on the guest by `scripts/qnx_evidence.py`, `rogue-process` remains the host recording and the console labels its source. |
| Browser tests | Passed | Vitest 28/28 (NAME decoder, contrast tokens, store/reducer, replay timing, stale detection, chain verify, recording parser). Playwright captured console, evidence, about and scenario drawer at 1920×1080. |
| Deployment | Passed | Static replay build at <https://syedsaadhhh.github.io/fieldgate-IBT/>, published from the `gh-pages` branch with `VITE_BASE=/fieldgate-IBT/`. |

The QNX numbers above come from the guest. Host results remain labelled as host in the console and in this log.

## Run 1 review checkpoint

The [requirements](../.kiro/specs/fieldgate-run1/requirements.md) are now the v4 baseline. The earlier 24-item draft and its differences are retained in [DECISIONS.md](DECISIONS.md). The v4 document has 28 sequential IDs. The QNX SDK, guest boot, `fg-netd` and application checks listed as pending at the time are now covered by the Run 2 section above.
