# Open setup and Run 1 checks

Updated 15 December 2026. See [PROGRESS.md](PROGRESS.md) for the checks already completed.

| Item | Current evidence | Completion check |
|---|---|---|
| QNX Software Center and SDP | The Linux installer reached its agreement in `fg-qsc`. The deployed myQNX seat is a separate step. | The account holder reviews the terms and signs in. Install SDP 8.0 to `~/qnx800`, then run the compiler checks below. |
| QNX guest | The Ubuntu host can start QEMU with KVM. Guest boot and SSH remain unverified. | Check the installed `mkqnximage --help` before creating the x86_64 guest. Verify SSH and `uname -a` inside the guest. |
| Station Git access | The initial bundle import passed. The first Ubuntu `git push --dry-run origin HEAD:main` could not authenticate. The laptop has working push access. | Verify the station's remote access and confirm that its commit matches GitHub after the next push. |
| Requirements | The v4 proposal changes the transport, controls and fault campaign. | Review the [scope differences](DECISIONS.md), choose the acceptance criteria and update the draft before implementation. |

## SDK checks on Ubuntu

```bash
cd ~/work/fieldgate
source ~/qnx800/qnxsdp-env.sh
qcc -V
bash scripts/doctor.sh
mkqnximage --help
```

Confirm that the compiler lists the x86_64 target. Keep credentials, license files, installer downloads and generated images outside the checkout.
