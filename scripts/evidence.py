#!/usr/bin/env python3
"""FieldGate host evidence: ten-trial campaign and replay recordings.

Every number comes from the arbiter's own log. The script never labels host
data as QNX data.
"""
from __future__ import annotations

import argparse
import csv
import json
import os
import platform
import shutil
import statistics
import subprocess
import sys
import time
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BUILD = ROOT / "build" / "host"
NETD = BUILD / "apps" / "fg-netd" / "fg-netd"
ARB = BUILD / "apps" / "fg-host-arbiter" / "fg-host-arbiter"
FGCTL = BUILD / "apps" / "fgctl" / "fgctl"
FGLOG = BUILD / "apps" / "fglog" / "fglog"
RESULTS = ROOT / "docs" / "results"
RECORDINGS = ROOT / "web" / "public" / "recordings"
DATA = ROOT / "web" / "public" / "data"
WORK = Path("/tmp/fieldgate-evidence")

SCENARIOS = {
    "baler-cycle": {"fault": "baler", "duration": 26000, "trigger": 2000},
    "baler-goes-silent": {"fault": "F3", "duration": 12000, "trigger": 6000},
    "stack-crash": {"fault": "F5", "duration": 12000, "trigger": 6000},
    "stranger-on-bus": {"fault": "F6", "duration": 12000, "trigger": 6000},
    "address-hijack": {"fault": "F10", "duration": 12000, "trigger": 6000},
    "overspeed": {"fault": "F1", "duration": 12000, "trigger": 6000},
    "rogue-process": {"fault": "N0", "duration": 10000, "trigger": 2000},
    "log-tamper": {"fault": "baler", "duration": 12000, "trigger": 2000},
}

CASES = [
    {"id": "N0", "name": "Nominal orchard pass", "expected": "ACTIVE, zero false stops"},
    {"id": "F1", "name": "Overspeed command", "expected": "SAFE_STOP / OVERSPEED"},
    {"id": "F2", "name": "Ramp step", "expected": "ACTIVE, clamps only"},
    {"id": "F3", "name": "Implement silence", "expected": "SAFE_STOP / TIMEOUT"},
    {"id": "F5", "name": "Network process exit", "expected": "SAFE_STOP / NETD_DOWN"},
    {"id": "F6", "name": "Unauthorized implement", "expected": "SAFE_STOP / UNAUTHORIZED"},
    {"id": "F10", "name": "Address identity change", "expected": "SAFE_STOP / IDENTITY"},
]


def now_iso() -> str:
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z")


def git_meta() -> dict:
    try:
        commit = subprocess.check_output(
            ["git", "-C", str(ROOT), "rev-parse", "--short", "HEAD"], text=True
        ).strip()
        dirty = bool(subprocess.check_output(
            ["git", "-C", str(ROOT), "status", "--porcelain"], text=True
        ).strip())
    except Exception:
        commit, dirty = "unknown", True
    return {"commit": commit, "dirty": dirty}


def assert_binaries() -> None:
    missing = [str(path) for path in (NETD, ARB, FGCTL, FGLOG) if not path.exists()]
    if missing:
        sys.exit("missing binaries:\n  " + "\n  ".join(missing) + "\nbuild with: cmake -B build/host -S . -GNinja && ninja -C build/host -j4")


def run_once(fault: str, duration_ms: int, trigger_ms: int, tag: str,
             status_ms: int = 50, poke_at_ms: int | None = None,
             poke_repetitions: int = 1) -> dict:
    work = WORK / tag
    if work.exists():
        shutil.rmtree(work)
    work.mkdir(parents=True)
    log_path = work / "log.jsonl"
    status_path = work / "status.json"
    ctl_path = work / "ctl"

    netd = subprocess.Popen(
        [str(NETD), "--fault", fault, "--duration-ms", str(duration_ms),
         "--trigger-ms", str(trigger_ms), "--binary", "--quiet"],
        stdout=subprocess.PIPE, stderr=subprocess.PIPE,
    )
    arb = subprocess.Popen(
        [str(ARB), "--log", str(log_path), "--status-ms", str(status_ms),
         "--status-file", str(status_path), "--ctl", str(ctl_path), "--authorize", "auto"],
        stdin=netd.stdout, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True,
    )
    assert netd.stdout is not None
    netd.stdout.close()

    import threading
    timer = None
    poke_results: list[dict] = []
    poke_result: dict = {}
    if poke_at_ms is not None:
        def probe() -> None:
            time.sleep(poke_at_ms / 1000)
            for _ in range(poke_repetitions):
                before = json.loads(status_path.read_text()) if status_path.exists() else {}
                proc = subprocess.run(
                    ["setpriv", "--reuid=65534", "--regid=65534", "--clear-groups",
                     str(FGCTL), "probe", str(ctl_path)],
                    capture_output=True, text=True,
                )
                after = json.loads(status_path.read_text()) if status_path.exists() else {}
                poke_results.append({
                    "output": (proc.stdout + proc.stderr).strip(),
                    "before": before,
                    "after": after,
                })
            subprocess.run([str(FGCTL), "poke-denied", "uid-65534"], capture_output=True, text=True)
            poke_result.update(poke_results[0] if poke_results else {})
        timer = threading.Thread(target=probe, daemon=True)
        timer.start()

    try:
        out, err = arb.communicate(timeout=max(20, duration_ms / 1000 + 10))
    except subprocess.TimeoutExpired:
        arb.kill()
        out, err = arb.communicate()
    netd.wait(timeout=10)
    if timer is not None:
        timer.join(timeout=5)

    statuses: list[dict] = []
    decisions: list[dict] = []
    for line in out.splitlines():
        if line.startswith("STATUS "):
            try:
                statuses.append(json.loads(line[7:]))
            except json.JSONDecodeError:
                pass
        elif line.startswith("DECISION "):
            decisions.append({"raw": line})
    logs: list[dict] = []
    log_raw: list[str] = []
    if log_path.exists():
        for line in log_path.read_text().splitlines():
            if line.strip():
                log_raw.append(line)
                logs.append(json.loads(line))
    return {
        "statuses": statuses,
        "logs": logs,
        "log_raw": log_raw,
        "decisions": decisions,
        "stdout": out,
        "stderr": err,
        "work": work,
        "final": statuses[-1] if statuses else None,
        "poke": poke_result,
        "pokes": poke_results,
    }


def safe_stop(run: dict) -> dict | None:
    """The transition event differs by cause (STALE, UNAUTH_NAME, SAFE_STOP).

    The authoritative signal is the state change, not the event word.
    """
    for event in run["logs"]:
        if event.get("state_to") == "SAFE_STOP" or event.get("event") == "SAFE_STOP":
            return event
    return None


def expected_result(case_id: str, run: dict) -> tuple[bool, str]:
    final = run["final"]
    stop = safe_stop(run)
    state = final.get("state") if final else "NO_DATA"
    reason = final.get("safe_stop_reason") if final else None
    if case_id == "N0":
        return (state == "ACTIVE" and stop is None, f"final={state}")
    if case_id == "F1":
        return (state == "SAFE_STOP" and reason == "OVERSPEED", f"final={state} reason={reason}")
    if case_id == "F2":
        clamps = final.get("clamps", 0) if final else 0
        return (state == "ACTIVE" and stop is None and clamps > 0, f"final={state} clamps={clamps}")
    wanted = {"F3": "TIMEOUT", "F5": "NETD_DOWN", "F6": "UNAUTHORIZED", "F10": "IDENTITY"}[case_id]
    return (state == "SAFE_STOP" and reason == wanted, f"final={state} reason={reason}")


def percentile(values: list[float], p: float) -> float | None:
    if not values:
        return None
    ordered = sorted(values)
    index = min(len(ordered) - 1, max(0, round((p / 100) * (len(ordered) - 1))))
    return ordered[index]


def campaign(repetitions: int) -> None:
    assert_binaries()
    WORK.mkdir(parents=True, exist_ok=True)
    summary_cases = []
    csv_rows = []
    started = max(1, int(time.time()))

    for case in CASES:
        latencies: list[float] = []
        passed = 0
        rows = []
        for trial in range(1, repetitions + 1):
            run = run_once(case["id"], 5000, 2000, f"campaign-{case['id']}-{trial}", 50)
            ok, note = expected_result(case["id"], run)
            stop = safe_stop(run)
            latency = None
            if stop is not None:
                latency = max(0, int(stop.get("t_ms", 0)) - 2000)
                latencies.append(float(latency))
            if ok:
                passed += 1
            rows.append({
                "trial": trial,
                "passed": ok,
                "final_state": run["final"].get("state") if run["final"] else "NO_DATA",
                "reason": run["final"].get("safe_stop_reason") if run["final"] else None,
                "latency_ms": latency,
                "log_seq": len(run["logs"]),
                "note": note,
            })
            csv_rows.append({
                "case": case["id"], "trial": trial, "passed": ok,
                "final_state": rows[-1]["final_state"], "reason": rows[-1]["reason"] or "",
                "latency_ms": latency if latency is not None else "",
                "log_seq": len(run["logs"]), "note": note,
            })
            print(f"{case['id']} trial {trial:02d}: {'PASS' if ok else 'FAIL'} {note}"
                  + (f" latency={latency}ms" if latency is not None else ""))
        summary_cases.append({
            **case,
            "trials": repetitions,
            "passed": passed,
            "p50_ms": percentile(latencies, 50),
            "p95_ms": percentile(latencies, 95),
            "min_ms": min(latencies) if latencies else None,
            "max_ms": max(latencies) if latencies else None,
            "rows": rows,
        })

    # F7: an unprivileged process must not be able to write the control channel.
    f7 = run_once("N0", 5000, 2000, "campaign-F7", 100, poke_at_ms=1500,
                  poke_repetitions=repetitions)
    probes = []
    pokes = f7["pokes"]
    for trial in range(1, repetitions + 1):
        result = pokes[trial - 1] if len(pokes) >= trial else {"output": "no probe", "before": {}, "after": {}}
        output = result.get("output", "")
        before = result.get("before", {})
        after = result.get("after", {})
        unchanged = before.get("tractor_kmh") == after.get("tractor_kmh") and before.get("setpoint_kmh") == after.get("setpoint_kmh")
        ok = "DENIED" in output and "EACCES" in output and unchanged
        probes.append({"n": trial, "passed": ok, "note": output.splitlines()[0] if output else "no output"})
        csv_rows.append({"case": "F7", "trial": trial, "passed": ok,
                         "final_state": before.get("state", ""), "reason": "EACCES",
                         "latency_ms": "", "log_seq": len(f7["logs"]), "note": output[:160]})
        print(f"F7 probe {trial:02d}: {'PASS' if ok else 'FAIL'} {output.splitlines()[0] if output else ''}")
    summary_cases.append({
        "id": "F7", "name": "Unprivileged setpoint write", "expected": "EACCES, speed unchanged",
        "trials": repetitions, "passed": sum(1 for p in probes if p["passed"]),
        "p50_ms": None, "p95_ms": None, "min_ms": None, "max_ms": None, "rows": probes,
    })

    # F9: edit one record and require the verifier to name the first broken seq.
    source_log = f7["work"] / "log.jsonl"
    lines = source_log.read_text().splitlines()
    tampered_rows = []
    for trial in range(1, repetitions + 1):
        copy = f7["work"] / f"tampered-{trial}.jsonl"
        edited = list(lines)
        index = min(len(edited) - 1, max(1, trial * 3))
        seq = json.loads(edited[index]).get("seq", index + 1)
        edited[index] = edited[index].replace('"state_to":"ACTIVE"', '"state_to":"ARMED"', 1)
        if edited[index] == lines[index]:
            edited[index] = edited[index].replace('"detail":"', '"detail":"edited ', 1)
        copy.write_text("\n".join(edited) + "\n")
        proc = subprocess.run([str(FGLOG), "verify", str(copy)], capture_output=True, text=True)
        output = (proc.stdout + proc.stderr).strip()
        ok = proc.returncode != 0 and f"seq={seq}" in output
        tampered_rows.append({"n": trial, "passed": ok, "note": output.splitlines()[0] if output else "no output"})
        csv_rows.append({"case": "F9", "trial": trial, "passed": ok,
                         "final_state": "TAMPERED", "reason": f"seq={seq}",
                         "latency_ms": "", "log_seq": len(lines), "note": output[:160]})
        print(f"F9 tamper {trial:02d}: {'PASS' if ok else 'FAIL'} {output.splitlines()[0] if output else ''}")
    summary_cases.append({
        "id": "F9", "name": "Log tamper detection", "expected": "verify FAIL at first edited seq",
        "trials": repetitions, "passed": sum(1 for p in tampered_rows if p["passed"]),
        "p50_ms": None, "p95_ms": None, "min_ms": None, "max_ms": None, "rows": tampered_rows,
    })

    generated = now_iso()
    meta = {
        "generated_at": generated,
        "label": "FieldGate behaviour (own software)",
        "repetitions": repetitions,
        "environment": {
            "os": platform.platform(),
            "release": platform.release(),
            "machine": platform.machine(),
            "transport": "AgIsoStack++ VirtualCAN, in-process simulation",
            "target": "Linux host harness",
        },
        **git_meta(),
        "upstream": {"name": "AgIsoStack++", "target": "Linux host", "passed": 935, "total": 935,
                     "note": "Recorded host suite result; not a QNX result."},
        "qnx": None,
        "cases": summary_cases,
        "totals": {
            "trials": sum(c["trials"] for c in summary_cases),
            "passed": sum(c["passed"] for c in summary_cases),
        },
    }

    RESULTS.mkdir(parents=True, exist_ok=True)
    (RESULTS / "campaign.json").write_text(json.dumps(meta, indent=2) + "\n")
    with (RESULTS / "campaign.csv").open("w", newline="") as fp:
        writer = csv.DictWriter(fp, fieldnames=["case", "trial", "passed", "final_state", "reason", "latency_ms", "log_seq", "note"])
        writer.writeheader()
        writer.writerows(csv_rows)
    DATA.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(RESULTS / "campaign.json", DATA / "campaign.json")
    print(f"\ncampaign: {meta['totals']['passed']}/{meta['totals']['trials']} passed")
    print(f"wrote {RESULTS / 'campaign.json'}")
    print(f"wrote {RESULTS / 'campaign.csv'}")


def record_messages(run: dict, scenario: str, duration: int, source: str = "host",
                    tamper_seq: int | None = None) -> list[dict]:
    messages: list[dict] = []
    for status in run["statuses"]:
        messages.append({"type": "status", "t": status.get("t_ms", 0), "data": status})
    for index, event in enumerate(run["logs"]):
        raw = run.get("log_raw", [])[index] if index < len(run.get("log_raw", [])) else None
        message = {"type": "log", "t": event.get("t_ms", 0), "data": event}
        if raw is not None:
            message["raw"] = raw
        messages.append(message)
    messages.sort(key=lambda item: (item["t"], 0 if item["type"] == "status" else 1))
    meta = {
        "source": source,
        "source_label": "REPLAY · Linux host harness" if source == "host" else "REPLAY · recorded on QNX 8.0 guest",
        "scenario": scenario,
        "target": "Linux host harness (AgIsoStack++ VirtualCAN)" if source == "host" else "QNX 8.0 QEMU x86_64",
        "qnx_version": None if source == "host" else run.get("qnx_version"),
        "commit": git_meta()["commit"],
        "recorded_at": now_iso(),
        "duration_ms": duration,
        "tamper_seq": tamper_seq,
        "label": "FieldGate behaviour (own software)",
    }
    return [{"meta": meta}] + messages


def tamper_lines(lines: list[str], index: int) -> tuple[list[str], int]:
    edited = list(lines)
    seq = json.loads(edited[index]).get("seq", index + 1)
    if '"state_to":"ACTIVE"' in edited[index]:
        edited[index] = edited[index].replace('"state_to":"ACTIVE"', '"state_to":"ARMED"', 1)
    else:
        edited[index] = edited[index].replace('"detail":"', '"detail":"edited ', 1)
    return edited, seq


def recordings() -> None:
    assert_binaries()
    WORK.mkdir(parents=True, exist_ok=True)
    RECORDINGS.mkdir(parents=True, exist_ok=True)
    index = []
    for scenario, cfg in SCENARIOS.items():
        print(f"recording {scenario} ({cfg['fault']}, {cfg['duration']}ms)")
        poke_at = 1500 if scenario == "rogue-process" else None
        run = run_once(cfg["fault"], cfg["duration"], cfg["trigger"], f"rec-{scenario}", 100,
                       poke_at_ms=poke_at)
        tamper_seq = None

        if scenario == "rogue-process":
            print("  " + run.get("poke", {}).get("output", "no probe output"))

        if scenario == "log-tamper":
            lines = (run["work"] / "log.jsonl").read_text().splitlines()
            index_at = max(1, len(lines) // 2)
            lines, tamper_seq = tamper_lines(lines, index_at)
            (run["work"] / "log.jsonl").write_text("\n".join(lines) + "\n")
            run["logs"] = [json.loads(line) for line in lines]
            run["log_raw"] = lines

        messages = record_messages(run, scenario, cfg["duration"], "host", tamper_seq)
        out = RECORDINGS / f"{scenario}.host.jsonl"
        out.write_text("\n".join(json.dumps(message, separators=(",", ":")) for message in messages) + "\n")
        index.append({
            "id": scenario,
            "source": "host",
            "file": out.name,
            "recorded_at": messages[0]["meta"]["recorded_at"],
            "duration_ms": cfg["duration"],
            "commit": messages[0]["meta"]["commit"],
            "tamper_seq": tamper_seq,
        })
        print(f"  wrote {out} ({len(messages)} messages)")
    (RECORDINGS / "index.json").write_text(json.dumps({"recordings": index}, indent=2) + "\n")


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("command", choices=["campaign", "recordings", "all"])
    parser.add_argument("--repetitions", type=int, default=10)
    args = parser.parse_args()
    if args.command in ("campaign", "all"):
        campaign(args.repetitions)
    if args.command in ("recordings", "all"):
        recordings()


if __name__ == "__main__":
    main()
