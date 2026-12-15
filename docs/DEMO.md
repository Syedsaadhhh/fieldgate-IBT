# FieldGate demo script

Two minutes, console only. Open <https://syedsaadhhh.github.io/fieldgate-IBT/>. The build replays
runs recorded on the QNX 8.0 guest, so it needs no local server.

| Time | Do this | Say this |
|---|---|---|
| 0:00 | Land on **Address hijack** (the default) | "A third-party implement can command tractor ground speed. Nothing on the bus authenticates that command. This run is recorded on QNX 8.0." |
| 0:15 | Point at the safe-stop card and the identity panel | "At 6.1 seconds a second device claims the implement's address. The arbiter latches SAFE STOP, commands zero speed, and records the old and new NAME in the same evidence chain." |
| 0:35 | Drag the replay slider back to 4 s, then play | "Every replay is the recorded record stream, not a re-simulation. The chart, the state machine and the log all read from the same messages." |
| 0:50 | Press **S** | "Eight scenarios: nominal pass, silence, network process exit, a stranger on the bus, address hijack, overspeed, a rogue process, and log tamper." |
| 1:00 | Press **4** | "Stranger on the bus: the arbiter has never authorised this NAME, so the first command is rejected and the third rejection latches SAFE STOP." |
| 1:15 | Press **8**, open the event filter, choose **protection**, click **Verify chain** | "Log tamper: one record was edited after the fact. Verification names the first broken sequence. The chain is SHA-256 over the canonical record; prev_hash and hash sit outside the hashed object." |
| 1:35 | Click **Evidence** | "The evidence page carries the ten-trial campaign from the guest, the QNX feature rows, and the rows we did not run, stated as not run." |
| 1:55 | Click **About** | "Simulation. Not a safety-certified product. Not AEF TIM certified." |

Presenter mode: press **P** for the caption strip and larger type, **N** for the next scenario.
Number keys **1–8** start a scenario after a three-second countdown. **R** resets the latch.

Screenshot set: `docs/screenshots/console.png`, `evidence.png`, `about.png`, `scenarios.png`
(1920×1080, captured by `web/e2e/screenshots.spec.ts` against installed Chrome).
