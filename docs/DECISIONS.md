# Run 1 decisions

## Working environment · 15 December 2026

Use the existing Ubuntu station for builds, tests and QEMU. Keep one active writer in `~/work/fieldgate` and use the private GitHub `main` branch for recovery. Before switching editors, check the current branch, uncommitted work and running `tmux` sessions. Record each verified task in [PROGRESS.md](PROGRESS.md), stage its intended files explicitly, review `git diff --cached --check` and confirm the pushed commit on GitHub.

Use host key verification for SSH. Keep account sign-ins and license decisions with the account holder. The setup does not require blanket command trust or unrestricted passwordless sudo.

## Pending scope choice · 15 December 2026

`kiro_run1_MEGA_autonomous.md` v4 was supplied for review. The [existing requirements](../.kiro/specs/fieldgate-run1/requirements.md) remain a draft. The two plans define different acceptance criteria.

| Area | Existing draft | v4 proposal |
|---|---|---|
| CAN transport | Separate processes exchange frames on QNX io-sock SocketCAN `vcan0`. | One `fg-netd` process simulates both endpoints with AgIsoStack++ VirtualCAN. SocketCAN is deferred. |
| Operator control | Authorize and acknowledge. After a stop, clear the trigger, reset and acknowledge to return to standby. Explicit ESTOP. | Authorize a NAME and reset with a reason. `disarm` is listed. The acknowledgement, trigger-clear and ESTOP rules need reconciliation. |
| Fault coverage | N0 and F1–F9, including heartbeat corruption and a bus flood. Default 50 trials per case. | N0, F1–F3, F5–F7, F9 and new F10 address reassignment. Ten trials per case. Heartbeat support is optional. |
| Rejection threshold | N envelope rejections within W milliseconds. | Three consecutive overspeed rejections. |
| Access and restart evidence | Enforced QNX security policy and SLM restart of the network process. | Sender UID checks and a supervisor script. Security policy and SLM are optional. |
| Client interface | `/dev/fieldgate/{status,log,ctl}` with `fgctl log --verify`. | One JSON status line on `/dev/fieldgate`, a JSON Lines file and a revised CLI. |
| Build order | Host C11 tests, then SocketCAN and the AgIsoStack++ port in the original backend plan. | Start upstream testing early while developing the portable core and a Linux adapter. |

**Recommendation for review.** Use VirtualCAN for the first simulated demonstration if time is limited. Identify it as an in-process simulation. Retain the explicit operator override and recovery checks in the draft. Count only faults that actually ran and distinguish UID checks from policy enforcement. Agree on the interface and reconcile the requirements before implementation. The time estimates in v4 have not been measured.
