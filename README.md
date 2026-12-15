# FieldGate

FieldGate is a simulation project for testing how a tractor responds to speed commands from a third-party implement. The proposed QNX 8.0 arbiter checks each command, stops simulated motion when communication fails, and records its decisions in a hash-chained log.

**Simulation only. Not a safety-certified product.** The planned scope is ISO 11783-7 implement-to-tractor speed commands with TIM-style safety behaviour.

## Current state

The repository contains build-station scripts, the v4 Run 1 requirements, a host-verified portable C11 core and the AgIsoStack++ submodule. The upstream AgIsoStack++ host suite passes 935 of 935 tests, and the VirtualCAN harness reproduces N0 and the F1/F2/F3/F5/F6/F10 host smoke cases. The QNX guest demo and the ten-trial campaign are pending. No QNX application or on-target test results are available yet.

| Start here | What it covers |
|---|---|
| [Verification log](docs/PROGRESS.md) | Checks run on the Ubuntu host and their results |
| [Blockers](docs/BLOCKERS.md) | What is pending and how to verify completion |
| [Run 1 decisions](docs/DECISIONS.md) | Differences between the current draft and the v4 proposal |
| [Requirements](.kiro/specs/fieldgate-run1/requirements.md) | The 24 draft acceptance criteria and their fault mappings |

## Resume on the build station

From the configured laptop, connect with `ssh warp`. In the Ubuntu shell, run the following checks before starting another job.

```bash
cd ~/work/fieldgate
git status --short --branch
git log -3 --oneline
tmux ls
bash scripts/doctor.sh
```

The preflight requires a local installation of QNX SDP 8.0. The following setup tests run independently of the SDK.

```bash
bash scripts/test_authorize_laptop.sh
bash scripts/test_doctor.sh
bash scripts/test_verify_qsc.sh
```

Keep the SDK in `~/qnx800` and guest images in `~/qnx-target`. Use `-j4` for builds and limit the QEMU guest to two virtual CPUs and 2 GB of RAM. Run long jobs in `tmux` so that they can survive an SSH disconnect. Stopping the desktop ends those jobs.
