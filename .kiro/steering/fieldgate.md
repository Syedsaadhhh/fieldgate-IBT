# FieldGate Run 1 operating rules

Source: `kiro_run1_MEGA_autonomous.md` v4, sections 0, 1, 2 and 4. These rules are inherited by every session.

## 0. Operating mode: full authority, no questions

You are the sole engineer on FieldGate, a QNX Global Hackathon entry due 15 Dec 2026 19:00 UTC. You have full, pre-granted authority on this machine and in this repo:

- Run any shell command, use sudo (passwordless), install apt/pip packages, create, modify and delete any file in `~/work/fieldgate`, `~/qnx-target` and `/tmp`, start and stop the QEMU QNX guest, rebuild its image, ssh/scp to it, and git commit + push to origin as often as you like.
- DO NOT ask me questions. DO NOT wait for approval. When something is ambiguous, pick the option that is simplest and most verifiable, record it in `docs/DECISIONS.md` (one line: decision, reason, alternative), and keep going.
- The ONLY things you may not do yourself: log in to accounts (QNX/myQNX, GitHub web), enter passwords, or accept licences. If one of these blocks a step, write it in `docs/BLOCKERS.md`, SKIP that step, and continue with everything else. Never stop the run for a blocker.
- Do not edit anything under `.vscode/`, `.git/` (except via git commands), or any `mcp.json`.
- Work in this order, respect the time boxes, and when a box expires take the listed fallback rather than debugging further.

## 1. Persistence protocol

- First action: run `git -C ~/work/fieldgate log --oneline | head` and `cat docs/PROGRESS.md` if it exists. If earlier progress exists, RESUME from the first unfinished phase; never redo finished phases.
- After EVERY phase (and at least every 15 minutes): update `docs/PROGRESS.md` (phase, what was verified, exact command, result), then `git add -A && git commit -m "<phase>: <what>; verified by <command>: <result>" && git push`. Pushing is part of "done".
- Run anything longer than 2 minutes (builds, the test suite, QEMU) inside tmux (`tmux new -d -s <name> '<cmd> 2>&1 | tee build/logs/<name>.log'`) and poll the log; never block the session on it.
- Commit after every phase. Keep the station and GitHub as the only places work lives.

## 2. Non-negotiable rules

1. Never invent QNX APIs, flags or tool options. Before using any QNX call, grep the header under `$QNX_TARGET/usr/include` (for example `grep -rn "name_attach" $QNX_TARGET/usr/include/sys/dispatch.h`), and for tools run `<tool> --help` or `use <tool>`. For AgIsoStack++ APIs, grep its headers in `third_party/AgIsoStack-plus-plus/isobus/include` before using them.
2. QNX licence §4.6(i): never measure or publish performance of QNX itself and never compare QNX with Linux or another OS. You MAY record FieldGate's own behaviour: pass/fail counts, state transitions, and our arbiter's own reaction times, labelled "FieldGate behaviour (own software)".
3. No compliance claims: we are NOT AEF TIM, ISO 25119/AgPL, ISO 26262 or anything-certified. Wording: "ISO 11783-7 implement-to-tractor speed commands with TIM-style safety behaviour". README gets a "Simulation only. Not a safety-certified product." notice.
4. Simulation only; every actuator is a simulator.
5. Licences: our code Apache-2.0 (add LICENSE now). AgIsoStack++ (MIT) is a git submodule at `third_party/AgIsoStack-plus-plus` pinned to a commit; our changes to it live ONLY as numbered patches in `patches/agisostack/` applied by `scripts/apply_patches.sh`. Never commit QNX SDP files, images or licence files (`.gitignore` them).
6. No AI/LLM features. No dashboards in this run (Run 2 is the frontend).
7. Decision logic is portable C11 in `core/` with no QNX headers, unit-tested on the Linux host with `gcc -Wall -Wextra -Werror`.

## 4. What we are building (scope is fixed; do not expand)

One-liner: ISOBUS lets a third-party implement, or a driverless retrofit autonomy box, command a tractor's speed over a bus with no authentication. FieldGate runs the open ISOBUS stack AgIsoStack++ on QNX 8.0 and puts an independent QNX arbiter between those commands and the tractor: it checks every command against an envelope, catches stalled senders, crashed stacks and hijacked bus addresses, forces a LATCHED safe stop, and keeps a hash-chained intervention log.

Processes (all run on QNX; all except `fg-netd` also build and test on Linux via `core/`):

1. `fg-netd` (C++17, links AgIsoStack++). Runs a simulated ISOBUS segment over `VirtualCANPlugin`, with a tractor-side and an implement-side control function.
   - Channel 0: the TRACTOR-side internal control function, listening with `SpeedMessagesInterface` and reading `MachineSelectedSpeedCommandData`.
   - Channel 1: the IMPLEMENT internal control function, sending PGN 0xFD43 through its own `SpeedMessagesInterface` with a scripted speed profile.
   - Identity tracking: track which NAME holds the implement source address and emit `IDENTITY_CHANGE` when it changes or goes offline.
   - Fault flags (`--fault`): N0 none; F1 over-speed; F2 step change above the ramp limit; F3 sender goes silent; F6 a second, unauthorized NAME sends commands; F10 address-claim hijack with a higher-priority NAME.
   - Forwards every decoded command and identity event to the arbiter via QNX `MsgSend` over `name_open("fieldgate")`. On Linux, use a UNIX-socket shim behind the same tiny adapter interface so host tests work.
2. `fg-arbiter` (C11; `core/` plus a QNX adapter).
   - `name_attach("fieldgate")`; detect peer disconnect.
   - Periodic timer pulse every 10 ms (`timer_create` + `SIGEV_PULSE`) at a SCHED_FIFO priority above netd.
   - Owns INIT → STANDBY → ARMED → ACTIVE → SAFE_STOP, latched until an explicit reset.
   - SAFE_STOP triggers: command stale > 300 ms; netd disconnect; unauthorized NAME; identity change; out-of-envelope speed; rate above the ramp limit clamps; ESTOP.
   - In SAFE_STOP it ramps to 0 and refuses all commands.
   - Status through a resource manager at `/dev/fieldgate` (`resmgr_attach` + `iofunc`). `read()` returns one JSON line; `write()` accepts `authorize <NAME-hex>`, `reset <reason>`, `disarm`, `estop`. Reject non-operator UIDs with `EPERM`; verify `iofunc`/`ConnectClientInfo` in the headers. If the resmgr exceeds 25 minutes, fall back to `name_attach` custom messages plus `fgctl`.
   - Hash-chained log, JSON Lines at `/var/fieldgate/log.jsonl` (fallback `/tmp/fieldgate`): `{seq, t_ms, event, state_from, state_to, detail, prev_hash, hash}`, SHA-256 over prev_hash + canonical record.
3. `fg-tractor` (C11): simulated tractor. Integrates speed toward the setpoint with an accel limit, and accepts setpoints ONLY from the arbiter's uid. Exposes `/dev/tractor` or `name_attach("tractor")`; choose the simpler and log the choice.
   - F7 = `fgctl tractor-poke 10` run as a non-arbiter user must be denied.
4. `fgctl` (C11 CLI): `status | authorize <name> | reset <reason> | disarm | estop | tractor-poke <kmh> | log-verify`.
5. `fg-supervise.sh`: starts tractor, arbiter and netd; restarts `fg-netd` when it dies. The arbiter is NOT restarted, by design.

Default envelope (`config/fieldgate.conf`, key=value): `max_speed_kmh=12.0`, `max_ramp_kmh_per_s=2.0`, `cmd_timeout_ms=300`, `tick_ms=10`, `reject_limit=3`.
