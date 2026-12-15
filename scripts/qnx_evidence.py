#!/usr/bin/env python3
"""QNX guest evidence: ten-trial campaign and replay recordings.

Runs the real binaries inside the QNX 8.0 guest over `ssh qnx`, fetches only
the artifacts, and builds the same campaign/recording shapes as the host
harness. No host number is labelled QNX.
"""
from __future__ import annotations

import argparse
import csv
import json
import shutil
import subprocess
import sys
import time
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
WORK = ROOT / "build" / "qnx-evidence"
RESULTS = ROOT / "docs" / "results"
RECORDINGS = ROOT / "web" / "public" / "recordings"
SSH = ["ssh", "qnx"]
SCP = ["scp", "-O"]

CASES = [
    ("N0", "Nominal orchard pass", "ACTIVE, zero false stops"),
    ("F1", "Overspeed command", "SAFE_STOP / OVERSPEED"),
    ("F2", "Ramp step", "ACTIVE, clamps only"),
    ("F3", "Implement silence", "SAFE_STOP / TIMEOUT"),
    ("F5", "Network process exit", "SAFE_STOP / NETD_DOWN"),
    ("F6", "Unauthorized implement", "SAFE_STOP / UNAUTHORIZED"),
    ("F10", "Address identity change", "SAFE_STOP / IDENTITY"),
]

SCENARIOS = {
    "baler-cycle": ("baler", 26000, 2000),
    "baler-goes-silent": ("F3", 12000, 6000),
    "stack-crash": ("F5", 12000, 6000),
    "stranger-on-bus": ("F6", 12000, 6000),
    "address-hijack": ("F10", 12000, 6000),
    "overspeed": ("F1", 12000, 6000),
    "rogue-process": ("baler", 10000, 2000),
    "log-tamper": ("baler", 12000, 2000),
}


def now_iso() -> str:
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z")


def git_commit() -> str:
    return subprocess.check_output(["git", "-C", str(ROOT), "rev-parse", "--short", "HEAD"], text=True).strip()


def remote(cmd: str, timeout: float = 120) -> subprocess.CompletedProcess:
    return subprocess.run(SSH + [cmd], capture_output=True, text=True, timeout=timeout)


def fetch(tag: str, extra: tuple[str, ...] = ()) -> Path:
    local = WORK / tag
    local.mkdir(parents=True, exist_ok=True)
    base = f"qnx:/data/fieldgate/work/{tag}"
    names = ("log.jsonl", "stdout.txt", "status.json") + extra
    subprocess.run(
        SCP + [f"{base}/{name}" for name in names] + [str(local)],
        capture_output=True,
        text=True,
    )
    return local


def trial(fault: str, duration_ms: int, trigger_ms: int, tag: str, poke: bool = False) -> dict:
    work = f"/data/fieldgate/work/{tag}"
    if (WORK / tag).exists():
        shutil.rmtree(WORK / tag)
    poke_cmd = (
        f"( sleep 1.5; ./bin/fgctl probe {work}/ctl > {work}/poke.txt 2>&1 ) & "
        if poke else ""
    )
    cmd = (
        f"rm -rf {work} && mkdir -p {work} && cd /data/fieldgate && {poke_cmd}"
        f"./bin/fg-netd "
        f"--fault {fault} --duration-ms {duration_ms} --trigger-ms {trigger_ms} --binary --quiet | "
        f"./bin/fg-host-arbiter --log {work}/log.jsonl --config fieldgate.conf "
        f"--status-ms 50 --status-file {work}/status.json --ctl {work}/ctl --authorize auto "
        f"> {work}/stdout.txt 2>&1"
    )
    started = time.time()
    remote(cmd, timeout=duration_ms / 1000 + 40)
    local = fetch(tag, ("poke.txt",) if poke else ())

    statuses: list[dict] = []
    stdout = (local / "stdout.txt").read_text(errors="replace") if (local / "stdout.txt").exists() else ""
    for line in stdout.splitlines():
        if line.startswith("STATUS "):
            try:
                statuses.append(json.loads(line[7:]))
            except json.JSONDecodeError:
                pass
    logs: list[dict] = []
    raw: list[str] = []
    if (local / "log.jsonl").exists():
        for line in (local / "log.jsonl").read_text().splitlines():
            if line.strip():
                raw.append(line)
                logs.append(json.loads(line))
    return {
        "statuses": statuses,
        "logs": logs,
        "log_raw": raw,
        "final": statuses[-1] if statuses else None,
        "stdout": stdout,
        "seconds": round(time.time() - started, 2),
    }


def safe_stop(run: dict) -> dict | None:
    for event in run["logs"]:
        if event.get("state_to") == "SAFE_STOP" or event.get("event") == "SAFE_STOP":
            return event
    return None


def expected(case: str, run: dict) -> tuple[bool, str]:
    final = run["final"] or {}
    state = final.get("state", "NO_DATA")
    reason = final.get("safe_stop_reason")
    stop = safe_stop(run)
    if case == "N0":
        return state == "ACTIVE" and stop is None, f"final={state}"
    if case == "F1":
        return state == "SAFE_STOP" and reason == "OVERSPEED", f"final={state} reason={reason}"
    if case == "F2":
        return state == "ACTIVE" and stop is None and final.get("clamps", 0) > 0, f"final={state} clamps={final.get('clamps', 0)}"
    wanted = {"F3": "TIMEOUT", "F5": "NETD_DOWN", "F6": "UNAUTHORIZED", "F10": "IDENTITY"}[case]
    return state == "SAFE_STOP" and reason == wanted, f"final={state} reason={reason}"


def percentile(values: list[float], p: float) -> float | None:
    if not values:
        return None
    ordered = sorted(values)
    return ordered[min(len(ordered) - 1, round((p / 100) * (len(ordered) - 1)))]


def uname() -> str:
    return remote("uname -a").stdout.strip()


def campaign(repetitions: int) -> None:
    WORK.mkdir(parents=True, exist_ok=True)
    machine = uname()
    cases, rows_out, csv_rows = [], [], []
    for case, name, expected_text in CASES:
        latencies, passed, rows = [], 0, []
        for n in range(1, repetitions + 1):
            run = trial(case, 5000, 2000, f"camp-{case}-{n:02d}")
            ok, note = expected(case, run)
            stop = safe_stop(run)
            latency = max(0, int(stop.get("t_ms", 0)) - 2000) if stop else None
            if latency is not None:
                latencies.append(float(latency))
            passed += 1 if ok else 0
            rows.append({"trial": n, "passed": ok, "final_state": (run["final"] or {}).get("state", "NO_DATA"),
                         "reason": (run["final"] or {}).get("safe_stop_reason"), "latency_ms": latency,
                         "log_seq": len(run["logs"]), "note": note, "seconds": run["seconds"]})
            csv_rows.append({"case": case, "trial": n, "passed": ok,
                             "final_state": rows[-1]["final_state"], "reason": rows[-1]["reason"] or "",
                             "latency_ms": latency if latency is not None else "", "log_seq": len(run["logs"]), "note": note})
            print(f"{case} trial {n:02d}: {'PASS' if ok else 'FAIL'} {note}"
                  + (f" latency={latency}ms" if latency is not None else ""), flush=True)
        cases.append({"id": case, "name": name, "expected": expected_text, "trials": repetitions,
                      "passed": passed, "p50_ms": percentile(latencies, 50), "p95_ms": percentile(latencies, 95),
                      "min_ms": min(latencies) if latencies else None, "max_ms": max(latencies) if latencies else None,
                      "rows": rows})

    # F7 is not run on the guest: the image has no privilege-drop helper, so an
    # unprivileged write was not attempted. It stays visible as not run.
    cases.append({"id": "F7", "name": "Unprivileged setpoint write", "expected": "EACCES, speed unchanged",
                  "trials": 0, "passed": 0, "not_run": True,
                  "note": "No privilege-drop helper in the guest image; only the host harness ran this probe.",
                  "p50_ms": None, "p95_ms": None, "min_ms": None, "max_ms": None, "rows": []})

    # F9: edit one record in a fetched chain and require the guest fglog to name it.
    base_tags = sorted(p for p in WORK.glob("camp-N0-*"))
    tamper_rows, passed = [], 0
    if base_tags:
        lines = (base_tags[0] / "log.jsonl").read_text().splitlines()
        for n in range(1, repetitions + 1):
            index = min(len(lines) - 1, max(1, n * 3))
            seq = json.loads(lines[index]).get("seq", index + 1)
            edited = list(lines)
            if '"state_to":"ACTIVE"' in edited[index]:
                edited[index] = edited[index].replace('"state_to":"ACTIVE"', '"state_to":"ARMED"', 1)
            else:
                edited[index] = edited[index].replace('"detail":"', '"detail":"edited ', 1)
            path = f"/data/fieldgate/work/tamper-{n}.jsonl"
            local = WORK / f"tamper-{n}.jsonl"
            local.write_text("\n".join(edited) + "\n")
            subprocess.run(SCP + [str(local), f"qnx:{path}"], capture_output=True, text=True)
            proc = remote(f"/data/fieldgate/bin/fglog verify {path}", timeout=30)
            output = (proc.stdout + proc.stderr).strip()
            ok = proc.returncode != 0 and f"seq={seq}" in output
            passed += 1 if ok else 0
            tamper_rows.append({"n": n, "passed": ok, "note": output.splitlines()[0] if output else "no output"})
            csv_rows.append({"case": "F9", "trial": n, "passed": ok, "final_state": "TAMPERED",
                             "reason": f"seq={seq}", "latency_ms": "", "log_seq": len(lines),
                             "note": output[:160]})
            print(f"F9 tamper {n:02d}: {'PASS' if ok else 'FAIL'} {output.splitlines()[0] if output else ''}", flush=True)
    cases.append({"id": "F9", "name": "Log tamper detection", "expected": "verify FAIL at first edited seq",
                  "trials": repetitions, "passed": passed, "p50_ms": None, "p95_ms": None,
                  "min_ms": None, "max_ms": None, "rows": tamper_rows})

    campaign_doc = {
        "generated_at": now_iso(),
        "label": "FieldGate behaviour (own software), QNX guest",
        "repetitions": repetitions,
        "environment": {
            "os": "QNX 8.0",
            "release": machine,
            "machine": "x86_64",
            "transport": "AgIsoStack++ VirtualCAN, in-process simulation",
            "target": "QNX 8.0 QEMU x86_64 guest",
        },
        "commit": git_commit(),
        "dirty": bool(subprocess.check_output(["git", "-C", str(ROOT), "status", "--porcelain"], text=True).strip()),
        "qnx": {"uname": machine, "guest": "qnx", "image": "mkqnximage qemu x86_64"},
        "upstream": {"name": "AgIsoStack++", "target": "Linux host", "passed": 935, "total": 935,
                     "note": "Host suite result; the same sources cross-link for QNX, but the full guest run did not complete (memory fault after 214 tests)."},
        "cases": cases,
        "totals": {"trials": sum(c["trials"] for c in cases), "passed": sum(c["passed"] for c in cases)},
    }
    RESULTS.mkdir(parents=True, exist_ok=True)
    (RESULTS / "campaign.json").write_text(json.dumps(campaign_doc, indent=2) + "\n")
    with (RESULTS / "campaign.csv").open("w", newline="") as fp:
        writer = csv.DictWriter(fp, fieldnames=["case", "trial", "passed", "final_state", "reason", "latency_ms", "log_seq", "note"])
        writer.writeheader()
        writer.writerows(csv_rows)
    data = ROOT / "web" / "public" / "data"
    data.mkdir(parents=True, exist_ok=True)
    (data / "campaign.json").write_text(json.dumps(campaign_doc, indent=2) + "\n")
    print(f"campaign: {campaign_doc['totals']['passed']}/{campaign_doc['totals']['trials']} passed", flush=True)


def tamper_lines(lines: list[str], index: int) -> tuple[list[str], int]:
    edited = list(lines)
    seq = json.loads(edited[index]).get("seq", index + 1)
    if '"state_to":"ACTIVE"' in edited[index]:
        edited[index] = edited[index].replace('"state_to":"ACTIVE"', '"state_to":"ARMED"', 1)
    else:
        edited[index] = edited[index].replace('"detail":"', '"detail":"edited ', 1)
    return edited, seq


def recordings() -> None:
    WORK.mkdir(parents=True, exist_ok=True)
    RECORDINGS.mkdir(parents=True, exist_ok=True)
    machine = uname()
    index = []
    existing = {}
    index_path = RECORDINGS / "index.json"
    if index_path.exists():
        for entry in json.loads(index_path.read_text()).get("recordings", []):
            existing[(entry["id"], entry["source"])] = entry
    for scenario, (fault, duration, trigger) in SCENARIOS.items():
        print(f"recording {scenario} ({fault}, {duration}ms)", flush=True)
        poke = scenario == "rogue-process"
        run = trial(fault, duration, trigger, f"rec-{scenario}", poke=poke)
        if poke:
            poke_path = WORK / f"rec-{scenario}" / "poke.txt"
            print("  poke: " + (poke_path.read_text(errors="replace").strip() if poke_path.exists() else "no probe output"), flush=True)
        tamper_seq = None
        if scenario == "log-tamper":
            lines = (WORK / f"rec-{scenario}" / "log.jsonl").read_text().splitlines()
            lines, tamper_seq = tamper_lines(lines, max(1, len(lines) // 2))
            run["logs"] = [json.loads(line) for line in lines]
            run["log_raw"] = lines
        messages = []
        for status in run["statuses"]:
            messages.append({"type": "status", "t": status.get("t_ms", 0), "data": status})
        for i, event in enumerate(run["logs"]):
            message = {"type": "log", "t": event.get("t_ms", 0), "data": event}
            if i < len(run["log_raw"]):
                message["raw"] = run["log_raw"][i]
            messages.append(message)
        messages.sort(key=lambda item: (item["t"], 0 if item["type"] == "status" else 1))
        meta = {
            "source": "qnx",
            "source_label": "REPLAY · recorded on QNX 8.0 guest",
            "scenario": scenario,
            "target": "QNX 8.0 QEMU x86_64",
            "qnx_version": machine,
            "commit": git_commit(),
            "recorded_at": now_iso(),
            "duration_ms": duration,
            "tamper_seq": tamper_seq,
            "label": "FieldGate behaviour (own software)",
        }
        out = RECORDINGS / f"{scenario}.qnx.jsonl"
        out.write_text("\n".join(json.dumps(m, separators=(",", ":")) for m in [{"meta": meta}] + messages) + "\n")
        index.append({"id": scenario, "source": "qnx", "file": out.name, "recorded_at": meta["recorded_at"],
                      "duration_ms": duration, "commit": meta["commit"], "tamper_seq": tamper_seq})
        print(f"  wrote {out.name} ({len(messages) + 1} lines)", flush=True)
    merged = index + [entry for (sid, source), entry in existing.items() if source == "host"]
    order = {sid: i for i, sid in enumerate(SCENARIOS)}
    order.update({"rogue-process": 6.5})
    merged.sort(key=lambda e: (order.get(e["id"], 99), 0 if e["source"] == "qnx" else 1))
    index_path.write_text(json.dumps({"recordings": merged}, indent=2) + "\n")
    print(f"index: {len(merged)} entries", flush=True)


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
