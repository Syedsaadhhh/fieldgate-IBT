# FieldGate setup checkpoints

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
| Laptop key | Configured | The single Ed25519 fingerprint on the station matched the laptop. `authorized_keys` had mode 600 and a source restriction to the laptop's Tailscale IPv4. `bash scripts/test_authorize_laptop.sh` passed locally with disposable keys. |

To repeat the host checks after a fresh login, run these as the desktop user.

```bash
id
echo quit | qemu-system-x86_64 -accel kvm -S -display none -monitor stdio
virsh -c qemu:///system net-list --all
```

## Run 1 review checkpoint

The [requirements draft](../.kiro/specs/fieldgate-run1/requirements.md) has 24 sequential IDs. A structural check verified a `shall` clause and case mapping in each row, with N0 and F1 through F9 represented. The draft now includes the Linux host test and fresh-clone gates, F3 command-timeout attribution, and F7 evidence requirements. These checks cover the document only. Requirements approval, the QNX SDK, guest boot and application checks remain pending.
