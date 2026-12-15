# FieldGate: Mega Run 2 (Operator Console), v1

*15 Dec, 10:16 UTC. The deadline is 19:00 UTC, so there are 8 h 44 min left; you're aiming to finish in 5.*

---

## ⚠️ Read this before pasting anything

**Nothing has run on QNX yet, and that is pass/fail.** Stage 1 judging checks for demonstrable QNX 8.0 use before any design score counts. A beautiful console over a Linux-only harness gets **zero**.

1. **Right now (10 min, only you can do it):** on the station, `tmux attach -t fg-qsc`. Accept the licence and sign in to myQNX. Let SDP 8.0 install into `~/qnx800`.
2. **Keep the backend session on QNX work only:** cross-compile, guest, on-target campaign. The frontend runs in a **second, separate Kiro chat session** (below), so neither slows the other.
3. **Two numbers in the smoke results look wrong.** F1 and F3 reacted at ~2,225 ms, but `cmd_timeout_ms` is 300. The timer probably starts at fault-script launch, not at the first offending (or missing) frame. Paste the backend addendum (part C) into the backend session.

**Time plan (UTC):**

| Time | Backend session | Frontend session | You |
|---|---|---|---|
| 10:20–10:35 | Host tools, campaign script | Scaffold, design system, replay of host data | **QNX licence + sign-in** |
| 10:35–12:30 | QNX build, guest, on-target campaign | Console, identity card, evidence page, live bridge | Watch SDP install |
| 12:30–13:30 | QNX recordings for every scenario | Swap in QNX recordings, polish, screenshots | Devpost text draft |
| 13:30–15:00 | Freeze, README, QNX_EVIDENCE | Presenter mode, optional deploy | **Record video** |
| by 16:00 | — | — | **Submit** (3 h buffer) |

---

## A. Session setup (2 min)

- In Kiro's remote window (`warp` → `~/work/fieldgate`), open a **new chat tab**, with Autopilot ON.
- To view the console from the laptop, in PowerShell run `ssh -L 5173:localhost:5173 -L 8787:localhost:8787 warp`, then open http://localhost:5173. Kiro's own port forwarding works too, if it offers it.

## B. Prompt to paste (new chat tab)

```text
# FIELDGATE: MEGA RUN 2: OPERATOR CONSOLE (PARALLEL SESSION)

## 0. MODE AND BOUNDARIES
You have full, pre-granted authority (same rules as .kiro/steering/fieldgate.md): no questions, decide + log in docs/DECISIONS.md, commit + push after every phase.
- Another agent session is building the QNX backend in parallel. You may create and modify ONLY: web/**, bridge/**, scripts/record.sh, scripts/scenario.sh (only if it doesn't exist; otherwise call the existing one), docs/RUN2_INTERFACE.md (append-only), docs/FRONTEND.md, and README sections between <!-- console:start --> and <!-- console:end -->. Never touch core/, apps/, cmake/, patches/, third_party/ or config/.
- Before each push: `git pull --rebase --autostash`, then push. On a conflict outside your paths, keep theirs.
- Install Node 22 LTS if `node -v` is below 20 (NodeSource or nvm; sudo is passwordless). Use npm.
- Hard deadline for you: everything in sections 4–9 done by 13:30 UTC; polish only after that.

## 1. PRODUCT IN ONE BREATH
FieldGate is the tractor's gatekeeper. Under ISOBUS TIM, an implement (here a round baler) or a retrofit autonomy box can command the tractor's speed over a bus with no authentication. FieldGate runs the open ISOBUS stack AgIsoStack++ on QNX 8.0, and an independent QNX arbiter decides whether each command reaches the tractor. The console is the operator's and auditor's view of that decision: WHO is driving the tractor, WHAT they asked for, WHAT the tractor did, and the tamper-evident proof of every intervention.

The demo case is real. Krone VariPack/ComPack and New Holland TIM balers stop the tractor for net/film wrapping, open the door, eject the bale, close the door, then the operator pulls off. Our scenarios are built on that cycle.

## 2. HONESTY RULES (the judges are QNX engineers; these protect us)
- Every data view shows its SOURCE in a visible badge:
  - "LIVE · QNX 8.0 guest (QEMU x86_64)"
  - "LIVE · Linux host harness"
  - "REPLAY · recorded on QNX 8.0 guest, <date>, commit <sha7>"
  - "REPLAY · Linux host harness"
  The source comes from the data (bridge /api/health or the recording's meta line), never hard-coded. Host-harness data must never be labelled QNX.
- Numbers shown are FieldGate's own behaviour only: counts, states, our arbiter's reaction ms. Label them "FieldGate behaviour (own software)". No QNX performance figures, no OS comparisons.
- Footer on every page: "Simulation. Not a safety-certified product. Not AEF TIM certified."
- No AI features, no fake data generators in the shipped UI. A dev-only mock is allowed behind ?mock=1 and must show a "MOCK DATA" badge.

## 3. DESIGN DIRECTION: "CAB-GRADE HMI"
Principles (state them in docs/FRONTEND.md and follow them everywhere):
1. ISA-101 high-performance HMI: grey and neutral by default; saturated colour ONLY for abnormal states. Calm when all is well; unmistakable when it isn't.
2. Colour is never the only signal: every state has colour + icon + word.
3. Readable at arm's length in a tractor cab at dawn: dark theme, large numerals, 44 px minimum touch targets, WCAG AA contrast (check with a contrast function in a unit test).
4. One glance answers three questions: Is the tractor safe? Who is in control? What changed?
5. Motion only to explain state changes (150–250 ms); respect prefers-reduced-motion.

Design tokens (web/src/styles/tokens.css, CSS variables; no UI framework, no Tailwind):
- Background #0E1113; surface #161A1D; raised #1E2327; border #2A3036; text #E6E8EA; muted #9AA3AB.
- Neutral state #8A96A0. Active/normal #7FB38A (muted green, used sparingly). Advisory amber #E0A43A. Alarm red #E5484D. Info steel blue #6EA8D9.
- Font: Inter (UI) and JetBrains Mono (NAMEs, hashes, addresses), self-hosted via @fontsource. Numerals tabular.
- Type scale 12/14/16/20/28/40/64. Spacing 4-pt grid. Radius 6. Shadows minimal.
- Layout targets: 1920×1080 (video), 1440×900, 1280×800 (cab tablet). Mobile is a readable single column, not the target.

## 4. STACK
web/: Vite + React 18 + TypeScript (strict). State: Zustand. Charts: uPlot (fast canvas time series), wrapped in one component. Icons: lucide-react. Tests: Vitest + @testing-library/react. Screenshots: Playwright. No other runtime deps without a DECISIONS line.
bridge/: Node 22 + TypeScript (tsx) + ws. Binds 127.0.0.1:8787 only.

## 5. DATA CONTRACT (from the backend; read docs/RUN2_INTERFACE.md and core/ status JSON first; adapt to what actually exists and log differences)
Status line (≈5 Hz): {"v":1,"t_ms","state","authorized_name","implement_sa","cmd_kmh","tractor_kmh","last_cmd_age_ms","rejects","clamps","safe_stop_reason","netd_alive","log_seq"}
Log records (JSONL): {seq,t_ms,event,state_from,state_to,detail,prev_hash,hash}. Events: BOOT, AUTHORIZE, ACTIVATE, CMD_REJECT, CMD_CLAMP, STALE, NETD_DOWN, NETD_UP, UNAUTH_NAME, IDENTITY_CHANGE, SAFE_STOP, RESET, POKE_DENIED.
Results: docs/results/campaign.json, plus the upstream-tests summary.
If a field is missing, render "—" and never invent a value.

## 6. BRIDGE (bridge/)
- Source selection, auto-detected and reported: (a) QNX guest via `ssh qnx` (use scripts/guest.sh if present): poll `cat /dev/fieldgate` every 200 ms and stream `tail -F` of the log; (b) Linux host harness: the same over local paths or sockets the harness exposes. /api/health returns {source:"qnx"|"host"|"none", guest_ip, commit, qnx_version (from `uname -a` on the guest)}.
- WS /api/stream: {type:"status",data} and {type:"log",data}; a heartbeat every 1 s; the client marks data STALE after 1 s with no status.
- POST /api/cmd {cmd:"authorize"|"reset"|"disarm", arg} runs fgctl (on the guest over ssh, or on the host). Reset requires a non-empty reason.
- POST /api/scenario {id} runs scripts/scenario.sh <id> (restarts fg-netd with the matching --profile/--fault; ask nothing, read the backend's flags from `fg-netd --help`).
- POST /api/verify runs `fglog verify` and returns its output. GET /api/results returns campaign.json + upstream summary.
- Allow-list every command; never pass raw user strings to a shell (validate NAME as hex, reason as [A-Za-z0-9 .,-]{1,80}).

## 7. SCENARIOS (cards in the Scenario Runner; the same ids in scripts/scenario.sh and in recordings)
1. baler-cycle (N0): baler drives at 10 km/h, slows to 6 as the chamber fills, commands 0 for wrapping, the door cycles, then the operator resumes. Expected: ACTIVE throughout, clamps only on steps. If the backend has no `--profile baler` yet, use its normal profile and title the card "Normal TIM speed control".
2. baler-goes-silent (F3): Expected SAFE_STOP · STALE.
3. stack-crash (F5, kill -9 fg-netd): Expected SAFE_STOP · NETD_DOWN, then NETD_UP while still latched.
4. stranger-on-bus (F6): Expected SAFE_STOP · UNAUTH_NAME.
5. address-hijack (F10): **the hero.** Expected SAFE_STOP · IDENTITY_CHANGE showing the old vs new NAME.
6. overspeed (F1): Expected rejects, then SAFE_STOP.
7. rogue-process (F7): Expected POKE_DENIED, tractor unaffected.
8. log-tamper (F9): Expected verify FAIL at seq N.
Each card shows: plain-English threat ("A device on the bus takes over the baler's address"), the real-world basis (one line, e.g. "Address-claim hijack: published J1939/ISOBUS attack, CAN in Automation 2023"), the expected outcome, and a Run button (live) or Play button (replay).

## 8. SCREENS
Route "/" Console (the money screen, built for 1920×1080):
- Top bar: FieldGate wordmark, source badge, connection health (latency + STALE state), log-chain chip ("Chain verified · seq 311", or amber "Not verified", or red "BROKEN at seq 214").
- Left column: STATE PANEL. A horizontal state rail INIT → STANDBY → ARMED → ACTIVE → SAFE STOP with the current state emphasised. In SAFE STOP, a full-width red latched banner shows the reason in words ("Baler's address taken by another device"), time since the stop, and "Tractor commanded to 0 km/h". RESET needs a reason field + press-and-hold for 1.5 s (with a keyboard equivalent). AUTHORIZE needs a NAME pick from the devices seen + hold.
- Centre: SPEED. Big numerals for tractor km/h and commanded km/h; a 60-second uPlot chart with commanded (dashed) vs tractor (solid), the envelope max line and ramp band shaded, and event markers (reject ▲, clamp ◆, safe stop ■) that you can hover.
- Right: WHO IS DRIVING? An identity card for the authorised implement: decoded ISO NAME fields (manufacturer code, function, device class, identity number, ECU instance), source address, last command age (bar turning amber > 150 ms and red > 300 ms). On IDENTITY_CHANGE the card splits into "Authorised" vs "Now at address 0x80" with the differing NAME fields highlighted. Put a small NAME decoder in web/src/lib/isoname.ts with unit tests (64-bit NAME layout per ISO 11783-5 / J1939-81: identity number 21 bits, manufacturer code 11, ECU instance 3, function instance 5, function 8, reserved 1, device class 7, device class instance 4, industry group 3, self-configurable 1).
- Bottom: INTERVENTION LOG. Virtualised table of seq, time, event (icon + word), transition, detail, and hash (mono, first 8 chars), with chain-link glyphs between rows. Filter by event. "Verify chain" button → /api/verify. "Export evidence" downloads the JSONL + a short summary.json.
- Scenario Runner: a slide-over drawer (key S) with the 8 cards.

Route "/evidence": the proof page for judges.
- Campaign table from campaign.json (fault, runs, pass/expected, reaction median/max ms; label "FieldGate behaviour (own software)").
- Upstream line: "N of M AgIsoStack++ tests pass on QNX 8.0" (or the host figure labelled host if QNX isn't there yet).
- The QNX features table (render docs/QNX_EVIDENCE.md if present).
- A short "Why this matters" panel: ISOBUS has no authentication · TIM balers and retrofit autonomy kits command tractor speed · EU Machinery Regulation 2023/1230 applies 20 Jan 2027 (Annex III 1.1.9, evidence of intervention). Plain links to sources.

Route "/about": the architecture diagram (an SVG you draw: Implement/Attacker → ISOBUS (AgIsoStack++, fg-netd) → MsgSend → fg-arbiter (QNX, SCHED_FIFO timer, latched) → fg-tractor (accepts only the arbiter's uid); /dev/fieldgate → bridge → console), plus non-claims.

UI states for every panel: loading skeleton, empty, STALE (dim + "Data 2.4 s old" overlay; a safety console must show staleness), disconnected (bridge down), error.

## 9. REPLAY MODE (so the console works with no backend, and can be hosted)
- scripts/record.sh <scenario-id> [seconds=40]: runs the scenario through the bridge and saves web/public/recordings/<id>.<source>.jsonl. The first line is {"meta":{source,qnx_version,target,commit,recorded_at,scenario}}, then the time-stamped status and log messages.
- The replay engine plays a recording with play/pause, 1×/2× speed and a scrubber, through the same store as live data (one code path).
- Record all 8 scenarios from the host harness now (badged host). The moment the QNX guest works, re-record them from QNX and make QNX recordings the default; keep host ones only if no QNX version exists.
- A build with VITE_DATA_MODE=replay produces a static site containing only replay (no bridge calls).

## 10. PRESENTER MODE (for the video)
- Key P toggles: hides the chrome, enlarges the state rail + speed + identity card, and shows a caption strip at the bottom with the scenario's plain-English narration line per step (from the scenario definition), e.g. "The baler's address is taken by another device…" → "FieldGate sees a different NAME at 0x80 and stops the tractor."
- Key 1–8 starts scenario N; R opens reset.
- A 3-second countdown overlay before each scenario starts (helps recording).

## 11. QUALITY BAR AND CHECKS
- `npm run typecheck && npm run lint && npm test` all green (tests: isoname decoder, contrast check of the token pairs used, reducer/state store, replay engine timing, STALE detection).
- Playwright `npm run shots` → docs/screenshots/{console-active, console-hijack, console-safestop, evidence, scenarios}.png at 1920×1080, from QNX recordings when they exist. These become the Devpost gallery.
- Lighthouse-style hygiene: no console errors, semantic landmarks, focus rings visible, all controls keyboard-reachable, aria-live="assertive" on state changes (polite for log rows).
- Bundle under 400 kB gzip.

## 12. DEPLOY (optional, last)
- Static replay build: `cd web && VITE_DATA_MODE=replay npm run build`. Output web/dist.
- Vercel: `npx vercel deploy web/dist --prod --yes`. If it needs a login or token and none is present in env (VERCEL_TOKEN), write the exact command into docs/BLOCKERS.md and skip; never stop for it.
- Add the URL to README as "Try the console (replay of recorded runs)".

## 13. PHASES (commit + push after each)
F0 (15 min) Scaffold web/ and bridge/, tokens, fonts, layout shell, source badge, mock behind ?mock=1.
F1 (30 min) Store + replay engine + record.sh; record the host scenarios; Console renders from replay.
F2 (45 min) Console panels complete (state rail, latched banner + hold-to-reset, speed chart with markers, identity card + NAME decoder + hijack diff, intervention log + verify/export).
F3 (30 min) Bridge live mode + Scenario Runner + all UI states.
F4 (25 min) /evidence and /about, presenter mode.
F5 (20 min) Tests, a11y pass, screenshots, docs/FRONTEND.md, README console section.
F6 (whenever QNX lands) Re-record from QNX, regenerate screenshots, set QNX recordings as default.
F7 (optional) Vercel replay deploy.

Final report: DONE (phase → check → result), what's from QNX vs host, BLOCKERS with the one human action each, and the exact commands to run the console live and in replay.

Begin with F0 now.
```

---

## C. Backend addendum (paste into the *backend* session)

```text
Addendum. Priorities are now strictly ordered; finish each before the next:
1. QNX first. As soon as ~/qnx800/qnxsdp-env.sh exists: cmake/qnx-x86_64.cmake → cross-compile all apps + fg-netd → build the guest with mkqnximage (--ssh-ident) → deploy → N0 on target → on-target 10-trial campaign → docs/results/campaign.json (fields per RUN2_INTERFACE). Then run the upstream AgIsoStack++ tests on the guest → "N of M pass on QNX 8.0" line. Poll for the SDP every 5 min until then, doing items 2–4 meanwhile.
2. Fix reaction-time measurement. F1/F3 show ~2,225 ms with cmd_timeout_ms=300. Measure from the first offending frame (F1, F6, F10), from the last valid command (F3), or from the netd death (F5), to the arbiter's SAFE_STOP log record, using the arbiter's own CLOCK_MONOTONIC timestamps carried in the log. Add a core unit test that F3 trips within cmd_timeout_ms + 2 ticks. Re-run the host smoke.
3. Add `fg-netd --profile baler`: the implement commands 10 km/h → ramps to 6 km/h as the "chamber fills" (20 s) → 0 km/h for "wrap + eject" (8 s) → hold 0 until the operator resumes (or 5 s in a scripted run) → 10 km/h. It must stay within the envelope (ramp ≤ 2 km/h/s), so it produces no false stops. Use it as the N0 profile in the campaign.
4. Provide scripts/scenario.sh <id> for ids baler-cycle, baler-goes-silent, stack-crash, stranger-on-bus, address-hijack, overspeed, rogue-process, log-tamper (works on the guest via ssh, or on the host) and keep /dev/fieldgate + log paths exactly as in docs/RUN2_INTERFACE.md. A frontend session is working in web/ and bridge/ in parallel: never touch those paths, and `git pull --rebase --autostash` before every push.
```

---

## Demo video plan (record ~13:30–15:00 UTC)

Under 3 minutes, at 1920×1080, using presenter mode and the QNX recordings or the live guest.

| Time | Shot |
|---|---|
| 0:00–0:15 | Hook over a baler photo or B-roll: "This tractor is taking speed orders from a baler it has never met, over a bus with no authentication." |
| 0:15–0:35 | Terminal: `uname -a` on the QNX 8.0 guest, `pidin` showing fg-arbiter / fg-netd / fg-tractor, `cat /dev/fieldgate`. **This is the Stage 1 proof; don't skip it.** |
| 0:35–1:05 | Baler cycle: the console stays calm and grey, the tractor slows, stops for wrapping and resumes. |
| 1:05–1:35 | **Address hijack:** the identity card splits, the red latched banner appears, and the tractor goes to 0. One line on the real attack. |
| 1:35–2:00 | Stack crash: `kill -9 fg-netd`, safe stop, netd restarts, still latched; hold-to-reset with a reason. |
| 2:00–2:20 | Rogue process denied; log-tamper verify fails at seq N. |
| 2:20–2:45 | Evidence page: campaign table, "N of M upstream tests on QNX", QNX features table. |
| 2:45–2:58 | Why: ISOBUS has no authentication, TIM balers and autonomy kits are already here, the EU Machinery Regulation applies 20 Jan 2027. "FieldGate: the tractor decides." |
