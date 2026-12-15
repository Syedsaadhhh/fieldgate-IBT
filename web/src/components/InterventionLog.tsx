import { useEffect, useMemo, useRef, useState } from "react";
import {
  Ban,
  Check,
  CircleDot,
  Download,
  Filter,
  Link2,
  RadioTower,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  TriangleAlert,
  Unlink2,
  X,
} from "lucide-react";
import type { LogRecord } from "../lib/recording";
import { useConsole } from "../store";
import { verifyChain } from "../lib/verify";

const ROW = 34;

const LABELS: Record<string, string> = {
  BOOT: "Arbiter boot",
  AUTHORIZE: "Operator authorized",
  ACTIVATE: "Motion enabled",
  CMD_ACCEPT: "Command accepted",
  CMD_CLAMP: "Ramp clamp",
  CMD_REJECT: "Command rejected",
  STALE: "Stale command",
  NETD_DOWN: "Network down",
  NETD_UP: "Network up",
  UNAUTH_NAME: "Unauthorized name",
  IDENTITY_CHANGE: "Identity changed",
  SAFE_STOP: "Safe stop",
  RESET: "Latch reset",
  DISARM: "Disarmed",
  ESTOP: "Emergency stop",
  POKE_DENIED: "Write denied",
};

type Filter = "all" | "protection" | "control" | "network";

function category(event: string): Exclude<Filter, "all"> {
  if (["NETD_DOWN", "NETD_UP"].includes(event)) return "network";
  if (["CMD_REJECT", "SAFE_STOP", "UNAUTH_NAME", "IDENTITY_CHANGE", "ESTOP", "POKE_DENIED", "STALE"].includes(event)) return "protection";
  return "control";
}

function EventIcon({ event }: { event: string }) {
  if (event === "SAFE_STOP") return <ShieldAlert size={14} />;
  if (event === "CMD_REJECT" || event === "UNAUTH_NAME" || event === "POKE_DENIED") return <Ban size={14} />;
  if (event === "CMD_CLAMP") return <TriangleAlert size={14} />;
  if (event === "IDENTITY_CHANGE") return <ShieldAlert size={14} />;
  if (event === "NETD_DOWN" || event === "NETD_UP") return <RadioTower size={14} />;
  if (event === "RESET") return <RotateCcw size={14} />;
  if (event === "AUTHORIZE") return <ShieldCheck size={14} />;
  if (event === "ACTIVATE") return <CircleDot size={14} />;
  return <Check size={14} />;
}

function reasonOf(detail: string): string {
  return detail.match(/reason=([A-Z_]+)/)?.[1]?.replaceAll("_", " ") ?? "";
}

function detailOf(detail: string): string {
  return detail
    .replace(/reason=[A-Z_]+ ?/, "")
    .replace(/name=0x[0-9a-f]+ ?/i, "")
    .replace(/value=/, "")
    .replace(/detail=/, "")
    .trim();
}

export function InterventionLog({ logs, replay }: { logs: LogRecord[]; replay: boolean }) {
  const [filter, setFilter] = useState<Filter>("all");
  const [scrollTop, setScrollTop] = useState(0);
  const chain = useConsole((state) => state.chain);
  const chainDetail = useConsole((state) => state.chainDetail);
  const setChain = useConsole((state) => state.setChain);
  const meta = useConsole((state) => state.meta);
  const body = useRef<HTMLDivElement>(null);

  const filtered = useMemo(
    () => (filter === "all" ? logs : logs.filter((log) => category(log.event) === filter)),
    [filter, logs],
  );

  useEffect(() => {
    if (!replay && body.current) body.current.scrollTop = body.current.scrollHeight;
  }, [logs.length, replay]);

  const visible = filtered.slice(
    Math.max(0, Math.floor(scrollTop / ROW) - 4),
    Math.floor(scrollTop / ROW) + 18,
  );
  const offset = Math.max(0, Math.floor(scrollTop / ROW) - 4) * ROW;

  const verify = async () => {
    const raws = logs.map((log) => log.raw).filter((raw): raw is string => Boolean(raw));
    if (!raws.length) {
      setChain("broken", "No raw records to verify", 0);
      return;
    }
    setChain("checking", "Checking every link…", 0);
    const result = await verifyChain(raws);
    setChain(
      result.ok ? "verified" : "broken",
      result.ok ? `Chain verified · ${result.records} records` : `BROKEN at seq ${String(result.brokenSeq).padStart(3, "0")}`,
      result.records,
    );
  };

  const exportEvidence = () => {
    const jsonl = logs.map((log) => log.raw).filter(Boolean).join("\n") + "\n";
    const summary = {
      scenario: meta?.scenario,
      source: meta?.source,
      source_label: meta?.source_label,
      target: meta?.target,
      commit: meta?.commit,
      recorded_at: meta?.recorded_at,
      records: logs.length,
      verified: chain === "verified",
      chain_detail: chainDetail,
      label: "FieldGate behaviour (own software)",
    };
    const base = `${meta?.scenario ?? "fieldgate"}-${meta?.source ?? "unknown"}`;
    download(`${base}.jsonl`, jsonl, "application/x-ndjson");
    download(`${base}.summary.json`, JSON.stringify(summary, null, 2), "application/json");
  };

  return (
    <section className="panel log-panel" aria-label="Intervention log">
      <div className="log-head">
        <div className="panel-title"><ShieldCheck size={16} /> Intervention log <span className="micro">{logs.length} records</span></div>
        <div className="log-filters" role="group" aria-label="Filter events">
          <Filter size={13} />
          {(["all", "protection", "control", "network"] as Filter[]).map((item) => (
            <button key={item} type="button" className={filter === item ? "is-on" : ""} onClick={() => setFilter(item)}>
              {item}
            </button>
          ))}
        </div>
        <div className="log-actions">
          <button type="button" className="btn btn-outline btn-sm" onClick={() => void verify()}>
            <ShieldCheck size={14} /> Verify chain
          </button>
          <button type="button" className="btn btn-outline btn-sm" onClick={exportEvidence}>
            <Download size={14} /> Export evidence
          </button>
          <span className={`chain-state ${chain}`}>{chain === "verified" ? <Check size={13} /> : chain === "broken" ? <X size={13} /> : <Link2 size={13} />}{chainDetail}</span>
        </div>
      </div>

      <div className="log-table" role="table" aria-label="Hash-chained intervention records">
        <div className="log-row log-header" role="row">
          <span>Seq</span>
          <span>Time</span>
          <span>Event</span>
          <span>State</span>
          <span>Detail</span>
          <span>Hash</span>
        </div>
        <div
          className="log-body"
          ref={body}
          onScroll={(event) => setScrollTop(event.currentTarget.scrollTop)}
          role="rowgroup"
          style={{ position: "relative" }}
        >
          <div style={{ height: filtered.length * ROW, position: "relative" }}>
            {visible.map((log, index) => {
              const absolute = Math.max(0, Math.floor(scrollTop / ROW) - 4) + index;
              const previous = filtered[absolute - 1];
              const linked = !previous || previous.hash === log.prev_hash;
              return (
                <div
                  key={`${log.seq}-${log.hash}`}
                  className={`log-row log-data ${log.event === "SAFE_STOP" ? "is-alarm" : ""}`}
                  style={{ position: "absolute", top: offset + index * ROW, left: 0, right: 0, height: ROW }}
                  role="row"
                >
                  <span className="mono">{String(log.seq).padStart(3, "0")}</span>
                  <span className="mono">{(log.t_ms / 1000).toFixed(2)}s</span>
                  <span className={`event-cell event-${category(log.event)}`}>
                    <EventIcon event={log.event} />
                    {LABELS[log.event] ?? log.event}
                  </span>
                  <span className="state-cell">
                    {log.state_from === log.state_to ? log.state_to.replace("_", " ") : `${log.state_from.replace("_", " ")} → ${log.state_to.replace("_", " ")}`}
                  </span>
                  <span className="detail-cell">
                    <b>{reasonOf(log.detail)}</b>
                    {detailOf(log.detail) && <em>{detailOf(log.detail)}</em>}
                  </span>
                  <span className="hash-cell mono" title={`${log.prev_hash} → ${log.hash}`}>
                    {linked ? <Link2 size={12} className="link-ok" /> : <Unlink2 size={12} className="link-bad" />}
                    {log.hash.slice(0, 8)}
                  </span>
                </div>
              );
            })}
          </div>
          {!filtered.length && <div className="log-empty">No records match this filter.</div>}
        </div>
      </div>
    </section>
  );
}

function download(name: string, content: string, type: string) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = name;
  anchor.click();
  URL.revokeObjectURL(url);
}
