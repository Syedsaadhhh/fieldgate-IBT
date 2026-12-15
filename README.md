# FieldGate

FieldGate tests how a tractor responds to speed commands from a third-party implement. A QNX 8.0 arbiter checks every command, stops simulated motion when communication fails, and records each decision in a hash-chained log.

**Simulation only. Not a safety-certified product. Not AEF TIM certified.**

[Try the console (replay of recorded runs)](https://syedsaadhhh.github.io/fieldgate-IBT/)

[Demo video](docs/demo/fieldgate-demo.mp4) — a 39-second walkthrough recorded from the deployed console.

The deployed console replays runs recorded on the QNX 8.0 guest. It does not connect to hardware.

## What is here

| Piece | What it does |
|---|---|
| `core/` | Portable C11 arbiter: state machine, ramp clamp, overspeed rejection, timeout, unauthorized NAME, identity change, net-down latch, hash-chained log. |
| `apps/` | `fg-netd` (simulated implement), `fg-host-arbiter` (QNX process), `fgctl` (control socket), `fglog` (chain verifier). |
| `web/` | Operator console: React 18, TypeScript strict, Zustand, uPlot. Replays the recorded runs, verifies the chain in the browser, and shows every accept, clamp and reject. |
| `scripts/` | Build, campaign and recording generators, including `qnx_evidence.py` which drives the real binaries inside the guest over SSH. |
| `docs/results/` | Bring-up transcript, ten-trial campaign JSON/CSV, and the screenshots used by the evidence page. |

## Evidence

- QNX 8.0 bring-up: both processes visible in `pidin`, ACTIVE at 10.001 km/h, 94 chained records, `fglog verify` OK. See [docs/results/qnx_bringup.txt](docs/results/qnx_bringup.txt).
- Ten-trial campaign on the guest: 80/80 trials passed. p50 latch after trigger: F10 102 ms, F5 8 ms, F1 314 ms, F3 285 ms, F6 618 ms. See [docs/results/campaign.json](docs/results/campaign.json) and [campaign.csv](docs/results/campaign.csv).
- Seven scenarios recorded from the guest binaries are served by the replay build; the eighth (`rogue-process`) is the host recording, labelled as such in the console.
- Portable core: 218 checks, 0 failures. Upstream AgIsoStack++ host suite: 935 of 935.
- Console test suite: 28 tests across the NAME decoder, contrast tokens, store/reducer, replay timing, stale detection, chain verification and recording parser.

## Run the console locally

```bash
cd web
npm ci
npm run dev            # live-shell mode against a local API, if one is running
npm run dev:replay     # replay mode using the committed recordings
npm test               # Vitest
npx playwright test    # 1920x1080 screenshots (uses installed Chrome)
```

`VITE_DATA_MODE=replay VITE_BASE=/fieldgate-IBT/ npm run build:replay` produces the static replay build that is published to the `gh-pages` branch.

## Build and verify on the station

```bash
cd ~/work/fieldgate
cmake -B build/host -S . -GNinja -DCMAKE_BUILD_TYPE=Release
ninja -C build/host -j4
ctest --test-dir build/host --output-on-failure
```

QNX cross-compile and guest runs:

```bash
source ~/qnx800/qnxsdp-env.sh
bash scripts/qnx_build.sh
python3 scripts/qnx_evidence.py recordings
python3 scripts/qnx_evidence.py campaign
```

Keep the SDK in `~/qnx800` and guest images in `~/qnx-target`. Those directories, credentials and recorded licence files stay outside Git. Use `-j4` and run long jobs in `tmux` so they survive an SSH disconnect.

## Read next

| Start here | What it covers |
|---|---|
| [Verification log](docs/PROGRESS.md) | Every check, host and QNX, with results |
| [Open blockers](docs/BLOCKERS.md) | What is not done and why |
| [Decisions](docs/DECISIONS.md) | Design choices and their reasoning |
| [Requirements](.kiro/specs/fieldgate-run1/requirements.md) | The v4 acceptance criteria and fault mappings |
