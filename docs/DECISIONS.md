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

## D-002 — Adopt v4 as the Run 1 baseline · 15 December 2026

**Decision:** v4 (`kiro_run1_MEGA_autonomous.md`) replaces the earlier draft for Run 1. VirtualCAN, F10, the ten-trial campaign and `reject_limit=3` are in scope; io-sock SocketCAN, secpol, SLM and the 50-trial campaign are deferred.
**Reason:** the user supplied v4 after the draft and instructed the run to finish. v4 is the more recent, testable scope.
**Alternative:** keep the draft's SocketCAN and security-policy evidence. Rejected because the QNX SDK is not installed and the draft's QNX-only checks cannot run yet.
**Revisit if:** the QNX SDK arrives with enough time to add io-sock SocketCAN as a second transport.

## D-003 — Station pushes with a repo deploy key · 15 December 2026

**Decision:** generate an Ed25519 key on `warpstation`, add it to the private repository as a read-write deploy key, and pin GitHub's published host key in `~/.ssh/known_hosts_github`.
**Reason:** the station had no GitHub account session and could not push. A repo-scoped deploy key gives checkpoint durability without sharing an account password or a personal token.
**Alternative:** keep moving bundles by hand. Rejected because it loses the every-phase push guarantee.

## D-004 — Reset and disarm clear authorization · 15 December 2026

**Decision:** a successful RESET returns to STANDBY and clears the authorized NAME and sequence state. DISARM also clears them. The operator must authorize again before motion.
**Reason:** STANDBY is defined as not armed. Keeping the NAME would let the next command re-activate without an operator action.
**Alternative:** retain the NAME across reset. Rejected because it weakens the intervention story.

## D-005 — Heartbeat is optional in Run 1 · 15 December 2026

**Decision:** if AgIsoStack++ heartbeat support is not working inside its time box, disable it (`heartbeat_timeout_ms=0`) and rely on command freshness for sender silence.
**Reason:** v4 permits this fallback. Command freshness is independently testable and already covered by FG-REQ-08.
**Alternative:** block the build on heartbeat. Rejected because it risks the demo for a secondary detector.

## D-006 — Log detail carries reason, NAME and value · 15 December 2026

**Decision:** the canonical record is `{seq,t_ms,event,state_from,state_to,detail}`. `detail` is a compact text field containing `reason=`, `name=` and `value=`. `prev_hash` and `hash` are appended outside the hashed canonical object.
**Reason:** matches the v4 record shape while keeping verification a simple string operation in C.
**Alternative:** add typed JSON fields for reason and value. Deferred because it complicates parsing without changing the evidence.

