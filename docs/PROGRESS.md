# FieldGate setup checkpoints

**Current phase · P0, build station and requirements review.** The Ubuntu checkout is usable over SSH. The QNX compiler and guest have yet to be verified. See [open blockers](BLOCKERS.md) and the [Run 1 scope comparison](DECISIONS.md).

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

## Run 1 review checkpoint

The [requirements draft](../.kiro/specs/fieldgate-run1/requirements.md) has 24 sequential IDs. A structural check verified a `shall` clause and case mapping in each row, with N0 and F1 through F9 represented. The draft now includes the Linux host test and fresh-clone gates, F3 command-timeout attribution, and F7 evidence requirements. These checks cover the document only. Requirements approval, the QNX SDK, guest boot and application checks remain pending.
