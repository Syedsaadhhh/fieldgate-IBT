# FieldGate Run 1 requirements

Baseline: `kiro_run1_MEGA_autonomous.md` v4, adopted 15 December 2026 by user instruction. All behaviour is simulation only. N0 is the nominal control. F1–F10 are the v4 fault cases.

| ID | Cases | EARS acceptance requirement |
|---|---|---|
| FG-REQ-01 | N0, F1–F10 | The system shall confine all actuation to a simulated tractor inside one QNX 8.0 QEMU guest, with only the independent arbiter permitted to write the tractor setpoint. |
| FG-REQ-02 | N0, F1–F3, F6, F10 | When `fg-netd` runs, it shall simulate a tractor control function and an implement control function with AgIsoStack++ `VirtualCANPlugin`, decode PGN 0xFD43 machine selected speed commands, and forward the sender NAME, source address, speed, direction, sequence and receive time to the arbiter. |
| FG-REQ-03 | N0, F6 | When initialization completes, the arbiter shall enter STANDBY and reject commands with `NOT_ARMED` until the operator authorizes one 64-bit ISO NAME. |
| FG-REQ-04 | N0, F6 | While ARMED, the arbiter shall enter ACTIVE only on the first valid command from the authorized NAME with fresh command data. |
| FG-REQ-05 | N0, F1, F2, F6 | When processing a command, the arbiter shall return ACCEPT, CLAMP or REJECT with the reason and applied value, rejecting stale or repeated sequences and direction reversals at nonzero speed. |
| FG-REQ-06 | F1 | If a requested speed exceeds `max_speed_kmh`, the arbiter shall reject it and, after `reject_limit` consecutive over-speed rejections, enter SAFE_STOP. |
| FG-REQ-07 | N0, F2 | When the requested speed changes faster than `max_ramp_kmh_per_s`, the arbiter shall clamp the setpoint to the configured acceleration and deceleration limits and count the clamp. |
| FG-REQ-08 | F3 | While ACTIVE, if no valid command arrives for `cmd_timeout_ms` (default 300 ms), the arbiter shall enter SAFE_STOP on the first supervision tick at or after expiry. |
| FG-REQ-09 | F4 | While ACTIVE, if heartbeat support is enabled and the heartbeat expires, repeats or skips a sequence, or reports sender error 254, the arbiter shall enter SAFE_STOP. If heartbeat support is disabled, command freshness under FG-REQ-08 is the sole sender-silence detector and this requirement is marked deferred. |
| FG-REQ-10 | F5 | While ACTIVE or ARMED, when `fg-netd` disconnects, the arbiter shall enter SAFE_STOP and remain latched through reconnection. The supervisor shall restart `fg-netd` but shall not restart the arbiter. |
| FG-REQ-11 | F6 | While ACTIVE, if a second implement sends a command under an unauthorized NAME, the arbiter shall reject it and enter SAFE_STOP. |
| FG-REQ-12 | F7 | If an unprivileged process requests a tractor setpoint write, the tractor shall deny it with `EPERM` or `EACCES` and record the denial, and the simulated actuator state shall not change. |
| FG-REQ-13 | N0, F8 | When the kernel timer pulses every `tick_ms` (default 10 ms), the SCHED_FIFO arbiter thread shall check timeouts and update the setpoint. While high-rate junk frames arrive, the arbiter shall record zero tick overruns. |
| FG-REQ-14 | N0, F1, F3–F6, F10 | When the operator issues ESTOP, the arbiter shall enter or maintain SAFE_STOP regardless of implement authority and regardless of current state. |
| FG-REQ-15 | F1, F3–F6, F10 | While in SAFE_STOP, the arbiter shall reject all implement commands, select neutral and ramp the setpoint to zero at `max_ramp_kmh_per_s`. |
| FG-REQ-16 | F1, F3–F6, F10 | When the setpoint has reached zero and the operator issues RESET with a reason, the arbiter shall release the latch to STANDBY only. Otherwise it shall remain latched. |
| FG-REQ-17 | N0, F1–F10 | When a transition, rejection or clamp occurs, the arbiter shall append a sequenced, monotonic-time event with both states, event, reason, NAME and value to a SHA-256 chain over the previous hash and canonical event JSON, starting from a recorded genesis hash. |
| FG-REQ-18 | N0, F9 | When `fglog verify` checks an exported log, it shall confirm an intact chain or identify the first broken sequence number after a line edit. |
| FG-REQ-19 | N0 | When the authorized nominal profile runs without faults or override, the simulated tractor shall follow the bounded setpoint with zero false SAFE_STOPs and `fgctl status` shall expose the v1 JSON status line. |
| FG-REQ-20 | N0, F1–F3, F5–F7, F9, F10 | When the fault campaign runs, it shall record seeds, ten trials per case, expected and unexpected counts and applicable trigger-to-SAFE_STOP entry latency percentiles in dated JSON and CSV, and label every metric "FieldGate behaviour, own software". |
| FG-REQ-21 | N0, F5 | When the guest boots, `fg-supervise.sh` shall start the tractor, arbiter and `fg-netd`; it shall restart `fg-netd` if it exits and shall leave a failed arbiter stopped. |
| FG-REQ-22 | N0, F1–F10 | When the operator uses `fgctl`, the FieldGate service shall expose status and control through `/dev/fieldgate` for inspection, authorization, reset, disarm, ESTOP and log verification. |
| FG-REQ-23 | N0, F1–F4, F6, F9, F10 | When `make -C core test` runs on the Linux host, the portable C11 decision logic shall build without QNX headers using GCC with `-Wall -Wextra -Werror` and pass tests covering every state transition and the listed cases. |
| FG-REQ-24 | N0, F1–F10 | When a developer follows the README from a fresh clone on a configured station, the documented steps shall reproduce the host build, the guest boot and the demo. The campaign report shall account for each unexpected outcome. |
| FG-REQ-25 | F10 | When an attacker control function with a numerically lower NAME claims the authorized implement's preferred address, the arbiter shall observe an identity change and enter SAFE_STOP before accepting a command from the new NAME. |
| FG-REQ-26 | N0, F1–F10 | The README and demo shall identify `VirtualCANPlugin` as an in-process simulation and shall not claim that it exercises QNX io-sock, a real CAN controller or a physical ISOBUS segment. Real SocketCAN via QNX io-sock is deferred to Run 2. |
| FG-REQ-27 | N0 | When the AgIsoStack++ upstream suite is built, its pass/total counts shall be recorded separately for the Linux host and, when the QNX SDP is installed, the QNX guest. No QNX performance measurement or operating-system comparison shall be recorded. |
| FG-REQ-28 | N0, F1–F10 | When the operator issues DISARM, the arbiter shall ramp the setpoint to zero, reject implement commands and return to STANDBY without requiring a fault latch. |

## Scope decisions

- **v4 adopted.** VirtualCAN replaces the draft's io-sock SocketCAN for Run 1. This is an in-process simulation and will be labelled as such.
- **Heartbeat optional.** If AgIsoStack++ heartbeat support is not working within its time box, FG-REQ-09 is deferred and command freshness (FG-REQ-08) is the sender-silence detector. The deferral must be recorded in `docs/DECISIONS.md` and the README.
- **Fault set.** N0 plus F1, F2, F3, F5, F6, F7, F9 and F10. F4 is conditional on heartbeat; F8 is a load check on the supervision tick.
- **Thresholds.** `max_speed_kmh=12.0`, `max_ramp_kmh_per_s=2.0`, `cmd_timeout_ms=300`, `tick_ms=10`, `reject_limit=3`.
- **Deferred from the draft.** Enforced QNX secpol, SLM supervision of `fg-netd`, io-sock SocketCAN, 50-trial campaigns, trigger-clear acknowledgement and the multi-file `/dev/fieldgate/{status,log,ctl}` layout. Run 1 keeps the simpler v4 interface and records UID denial as tested evidence rather than policy enforcement.
