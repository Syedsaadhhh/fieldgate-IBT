# FieldGate Run 1 requirements

Draft for approval under `kiro_run1_backend_prompt.md` §§4–9. All behaviour is planned and simulation only. N0 is the nominal control. F1–F9 follow the prompt’s fault table.

| ID | Cases | EARS acceptance requirement |
|---|---|---|
| FG-REQ-01 | N0, F1–F9 | The system shall confine all actuation to `tractor-sim` in one QNX 8.0 QEMU guest, with only the independent arbiter permitted to write `/dev/tractor/cmd`. |
| FG-REQ-02 | N0, F1–F6, F8 | When `implement-sim` transmits speed commands and heartbeats over io-sock SocketCAN `vcan0`, `isobus-netd` shall use AgIsoStack++ to decode them and forward the sender identity, command and heartbeat status via QNX messages. |
| FG-REQ-03 | N0, F6 | When initialization completes, the arbiter shall enter STANDBY and reject commands with `NOT_ARMED` until the operator authorizes one 64-bit ISO NAME and acknowledges to enter ARMED. |
| FG-REQ-04 | N0, F6 | While ARMED, the arbiter shall enter ACTIVE only on the first valid command from the authorized NAME with a healthy heartbeat. |
| FG-REQ-05 | N0, F1, F2, F6 | When processing a command, the arbiter shall return ACCEPT, CLAMP or REJECT with the reason and applied value, rejecting stale or repeated sequences and reversals at nonzero speed. |
| FG-REQ-06 | F1 | If requested speed exceeds `max_speed_mm_s`, the arbiter shall reject it. While ACTIVE, if any N envelope rejections occur within W ms, the arbiter shall enter SAFE_STOP. |
| FG-REQ-07 | N0, F2 | When a setpoint changes, including a zero-to-maximum step, the arbiter shall clamp each tick’s change to the configured acceleration and deceleration limits. |
| FG-REQ-08 | F3 | While ACTIVE, if no valid command arrives for `cmd_timeout_ms` (default 300 ms), the arbiter shall enter SAFE_STOP on the first supervision tick at or after expiry. When testing an implement freeze, the campaign shall arrange for the command deadline to precede the heartbeat deadline and verify a command timeout in the log. |
| FG-REQ-09 | F4 | While ACTIVE, if the heartbeat expires, repeats or skips a sequence, or reports sender error 254, the arbiter shall enter SAFE_STOP. |
| FG-REQ-10 | F5 | While ACTIVE, when `isobus-netd` disconnects, the arbiter shall enter SAFE_STOP and remain latched through reconnection. When `isobus-netd` exits, SLM shall restart it. |
| FG-REQ-11 | F6 | While ACTIVE, if a second implement sends a command under an unauthorized NAME, the arbiter shall reject it and enter SAFE_STOP. |
| FG-REQ-12 | F7 | If an unprivileged process, `implement-sim` or `isobus-netd` requests write access to `/dev/tractor/cmd`, enforced secpol shall deny it with `EPERM` or `EACCES`. The campaign shall record the error and verify that the attempt caused no change in simulated actuator state. `tractor-sim` shall log the denial, subject to the observability decision below. |
| FG-REQ-13 | N0, F8 | When the kernel timer pulses (default period 10 ms), the SCHED_FIFO arbiter thread shall check timeouts and send the current setpoint. While high-rate junk frames arrive on `vcan0`, the arbiter shall record zero tick overruns. |
| FG-REQ-14 | N0, F1, F3–F6 | When the operator issues ESTOP, the arbiter shall enter or maintain SAFE_STOP regardless of implement authority. |
| FG-REQ-15 | F1, F3–F6 | While in SAFE_STOP, the arbiter shall reject all implement commands, select neutral and ramp the setpoint to zero at `max_decel_mm_s2`. |
| FG-REQ-16 | F1, F3–F6 | When the trigger has cleared and the operator issues RESET followed by ack, the arbiter shall release the latch to STANDBY only. Otherwise it shall remain latched. |
| FG-REQ-17 | N0, F1–F9 | When a transition, rejection or clamp occurs, the arbiter shall append a sequenced, monotonic-time event with both states, event, reason, NAME and value to a SHA-256 chain over the previous hash and canonical event JSON, starting from a recorded genesis hash. |
| FG-REQ-18 | N0, F9 | When `fgctl log --verify` checks an exported log, it shall confirm an intact chain or identify the first broken index after a line edit. |
| FG-REQ-19 | N0 | When the authorized nominal profile runs without faults or override, the simulated tractor shall follow the bounded setpoint with zero false SAFE_STOPs and `fgctl` shall expose JSON status and JSON Lines events. |
| FG-REQ-20 | N0, F1–F9 | When the host campaign runs, it shall record seeds, trials (default 50 per case), expected and unexpected counts and applicable trigger-to-SAFE_STOP entry latency percentiles in dated JSON and CSV, print a summary and label every metric “FieldGate behaviour, own software”. |
| FG-REQ-21 | N0, F5 | When the guest boots, SLM shall start io-sock with CAN, bring up `vcan0` and start `tractor-sim`, the arbiter and `isobus-netd`. If the arbiter exits, SLM shall leave it stopped. |
| FG-REQ-22 | N0, F1–F9 | When the operator uses `fgctl`, the FieldGate resource manager shall expose status, log and control through `/dev/fieldgate/{status,log,ctl}` for inspection, authorization, acknowledgement, ESTOP and RESET. |
| FG-REQ-23 | N0, F1–F4, F6, F9 | When `make -C core test` runs on the Linux host, the portable C11 decision logic shall build without QNX headers using GCC with `-Wall -Wextra -Werror` and pass tests covering every state transition and the listed cases. |
| FG-REQ-24 | N0, F1–F9 | When a developer follows the README from a fresh clone on a configured station, the documented steps shall reproduce the build, guest boot and demo. The campaign report shall account for each unexpected outcome. |

## Decisions for approval

- **Sequence and KVM.** Recommend prompt §7 order, with host C11 tests in P1, SocketCAN in P2 and the port in P3. Station runbook step 8 instead starts with the port. KVM startup passed on the current host. Keep software emulation as the runbook step 7 fallback if acceleration becomes unavailable.
- **Fault attribution.** Use the first expired deadline as the cause. The F3 test isolates command expiry. Decide how the arbiter observes a cleared trigger while refusing motion. For F5, have the host harness orchestrate the network process exit described in prompt §6.
- **Evidence.** Verify whether `tractor-sim` can observe a denial enforced before the request reaches it. If it cannot, obtain explicit approval for an alternative recorder before counting F7 as passed. Set N, W, heartbeat timeout, sequence source, F8 load, duration and overrun definition before judging outcomes.
