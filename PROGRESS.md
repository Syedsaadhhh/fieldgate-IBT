# Progress

<!-- Machine-read by scripts. Keep the metadata and Features table columns. -->
Started: 2026-12-15 01:28 +05:00
Deadline: 2026-12-15 14:00 America/New_York
Phase: P0 — Build station and requirements approval
Team: [UNVERIFIED]

## Features
<!-- Status: VERIFIED (ran and saw it work) | IMPLEMENTED (code exists, not verified) | IN_PROGRESS | PLANNED | SIMULATED (mocked/faked) | BLOCKED | CUT -->
| ID | Feature | Status | Demo-critical | Owner | Notes |
|---|---|---|---|---|---|
| P0.1 | Persistent Ubuntu host and KVM startup | VERIFIED | yes | Setup | See docs/PROGRESS.md for the stop/start and QEMU monitor checks. |
| P0.2 | QNX Linux installer and deployed seat | VERIFIED | yes | Setup | Installer verified on E: and Ubuntu. Activation is separate. |
| P0.3 | Laptop to station SSH and checkout | VERIFIED | yes | Setup | Batch-mode SSH connected. The initial bundle matched GitHub at 9fbe1c6. Kiro remains optional. |
| P0.4 | QNX SDK and guest boot | BLOCKED | yes | Setup | The installer reached its agreement in fg-qsc. Require a real compiler preflight and guest uname. |
| P0.5 | Run 1 acceptance requirements | IN_PROGRESS | yes | Spec | Draft in .kiro/specs/fieldgate-run1/requirements.md awaits approval. |

## Known bugs
<!-- - [ ] B1: description (repro steps) — severity -->

## Architecture decisions (summary; details in DECISION_LOG.md)

## Next up
1. Complete Software Center setup and install QNX SDP 8.0 on Ubuntu. See docs/BLOCKERS.md.
2. Verify compiler targets and boot the guest with 2 vCPU and 2 GB. Keep builds at -j4.
3. Obtain requirements approval before design and implementation. The planning deadline comes from kiro_run1_backend_prompt.md §0, pending verification against the event page.

## Environment
_Detected 2026-12-15T06:00 by detect_environment.py — re-run after installing tools._

- Claude Code: not found on PATH
- Agent Teams env flag: not set
- **Available integrations:** Playwright (browser testing) (CLI 'playwright'); ffmpeg (demo video) (CLI 'ffmpeg')
- Not detected (do not rely on): Context7 (docs), Firecrawl (web extraction), GitHub MCP, Serena (code intelligence), Graphify (code graph), Superpowers (workflows), Planning with Files, Beads (tasks), Vibe Kanban, UI/UX Pro Max, Taste Skill, Claude Code Router, ECC, Frontend design skill, Canva (presentations), Image generation, Browser automation (other), Roblox Studio (MCP), Godot (MCP), Unity (plugin/MCP), Unreal Engine (MCP)
- MCP servers: none found
- Skills (6): hyperframes, hyperframes-cli, hyperframes-registry, media-use, reverse-any-video, style-sampling
- Plugins: none
- Agents (0): 0 definitions found
- CLIs: ffmpeg, ffprobe, gh, git, node, npm, npx, pip, playwright, py, python, python3, uv

## Session log
<!-- - YYYY-MM-DD HH:MM — what changed (one line) -->
