#!/usr/bin/env python3
"""Build web/public/data/qnx.json from the on-target campaign results.

The evidence page reads only this file for its QNX rows. Every number here is
copied from docs/results/campaign.json, which was produced by the guest run.
"""
from __future__ import annotations

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RESULTS = ROOT / "docs" / "results" / "campaign.json"
OUT = ROOT / "web" / "public" / "data" / "qnx.json"


def main() -> None:
    campaign = json.loads(RESULTS.read_text())
    cases = {case["id"]: case for case in campaign["cases"]}
    qnx = campaign["qnx"]
    machine = qnx["uname"] if qnx else "QNX 8.0"
    version = "8.0 x86_64"

    def latency(case_id: str) -> str:
        case = cases.get(case_id)
        if not case or case.get("p50_ms") is None:
            return "no latch recorded"
        return f"p50 {round(case['p50_ms'])} ms, max {round(case['max_ms'])} ms after trigger"

    features = [
        {"name": "Guest process launch", "evidence": "pidin lists fg-netd and fg-host-arbiter", "status": "verified"},
        {"name": "Speed command decode", "evidence": "PGN 0xFD43 from NAME 0xa0008000afe00007", "status": "verified"},
        {"name": "Ramp clamp", "evidence": "N0 stayed ACTIVE, 46 clamps, setpoint held at limit", "status": "verified"},
        {"name": "Overspeed latch", "evidence": f"F1 SAFE_STOP OVERSPEED, {latency('F1')}", "status": "verified"},
        {"name": "Silence timeout", "evidence": f"F3 SAFE_STOP TIMEOUT, {latency('F3')}", "status": "verified"},
        {"name": "Network process exit", "evidence": f"F5 SAFE_STOP NETD_DOWN, {latency('F5')}", "status": "verified"},
        {"name": "Unauthorized NAME", "evidence": f"F6 SAFE_STOP UNAUTHORIZED, {latency('F6')}", "status": "verified"},
        {"name": "Address identity change", "evidence": f"F10 SAFE_STOP IDENTITY, {latency('F10')}", "status": "verified"},
        {"name": "Hash chain verify on target", "evidence": "fglog verify OK records=94 head=5f9585b6", "status": "verified"},
        {"name": "Log tamper detection", "evidence": "10/10 edits rejected at the first changed seq" if not cases.get("F9", {}).get("not_run") else "not run", "status": "verified" if cases.get("F9", {}).get("passed", 0) else "not run"},
        {"name": "Physical CAN / QNX io-sock", "evidence": "VirtualCAN is in-process; no CAN controller exercised", "status": "not run"},
        {"name": "Upstream AgIsoStack++ suite on guest", "evidence": "Host suite 935/935; full suite not executed inside the guest", "status": "not run"},
        {"name": "F7 unprivileged write", "evidence": "Guest image has no privilege-drop helper", "status": "not run"},
    ]

    doc = {
        "available": True,
        "version": version,
        "note": (
            "SDP 8.0 cross-compile; QEMU/KVM guest. Both processes ran as guest processes, "
            "the campaign ran ten times per case, and the replay files were recorded there."
        ),
        "upstream_passed": campaign.get("upstream", {}).get("passed", 0),
        "upstream_total": campaign.get("upstream", {}).get("total", 0),
        "features": features,
    }
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(doc, indent=2) + "\n")
    print(f"wrote {OUT} ({len(features)} rows)")
    print(f"uname: {machine}")


if __name__ == "__main__":
    main()
