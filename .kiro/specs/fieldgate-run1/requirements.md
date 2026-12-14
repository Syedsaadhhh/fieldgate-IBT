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
| FG-REQ-08 | F3 | While ACTIVE, if no valid command arrives for `cmd_timeout_ms` (default 300 ms), including during an implement freeze, the arbiter shall enter SAFE_STOP on the first supervision tick at or after expiry. |
| FG-REQ-09 | F4 | While ACTIVE, if the heartbeat expires, repeats or skips a sequence, or reports sender error 254, the arbiter shall enter SAFE_STOP. |
| FG-REQ-10 | F5 | While ACTIVE, when `isobus-netd` disconnects, the arbiter shall enter SAFE_STOP and remain latched through reconnection. When `isobus-netd` exits, SLM shall restart it. |
| FG-REQ-11 | F6 | While ACTIVE, if a second implement sends a command under an unauthorized NAME, the arbiter shall reject it and enter SAFE_STOP. |
| FG-REQ-12 | F7 | If an unprivileged process, `implement-sim` or `isobus-netd` requests write access to `/dev/tractor/cmd`, enforced secpol shall deny it with `EPERM` or `EACCES` and `tractor-sim` shall log the denial (observability pending review). |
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

## Decisions for approval

- **Sequence and KVM.** Prompt §7 puts host C11 tests in P1 and the port in P3. Station runbook step 8 starts with the port. Prefer the prompt order. Confirm whether missing KVM permits software emulation as in step 7 or fails preflight under prompt §3.
- **Fault attribution.** Confirm F3 timeout precedence if heartbeat loss occurs first and how a cleared trigger is observed while latched. Prompt §7 assigns F5 to the implement, but §6 requires a separate network-process crash. Prefer host orchestration for F5.
- **Evidence.** F7 requests a `tractor-sim` log. Verify whether it can observe a policy denial before accepting an alternative recorder. Set N, W, heartbeat timeout, sequence source, F8 load, duration and overrun definition before judging outcomes.
