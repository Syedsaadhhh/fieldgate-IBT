import {
  Circle,
  CircleDashed,
  Gauge,
  OctagonX,
  RotateCcw,
  ShieldCheck,
  ShieldOff,
  UserCheck,
} from "lucide-react";
import { useState } from "react";
import type { LogRecord, StateName, Status } from "../lib/recording";
import { reasonInWords, useConsole } from "../store";
import { ResetDialog } from "./ResetDialog";

const RAIL: { state: StateName; label: string; icon: typeof Circle }[] = [
  { state: "INIT", label: "Init", icon: CircleDashed },
  { state: "STANDBY", label: "Standby", icon: Circle },
  { state: "ARMED", label: "Armed", icon: ShieldCheck },
  { state: "ACTIVE", label: "Active", icon: Gauge },
  { state: "SAFE_STOP", label: "Safe stop", icon: OctagonX },
];

export function StatePanel({
  status,
  logs,
  replay,
  onAuthorize,
  onReset,
  onDisarm,
}: {
  status: Status | null;
  logs: LogRecord[];
  replay: boolean;
  onAuthorize: () => void;
  onReset: (reason: string) => void;
  onDisarm: () => void;
}) {
  const connection = useConsole((state) => state.connection);
  const [resetOpen, setResetOpen] = useState(false);
  if (!status) {
    return (
      <section className="panel state-panel" aria-label="Arbiter state">
        <PanelHead title="Arbiter state" icon={<ShieldCheck size={16} />} />
        <div className="empty-state">
          <CircleDashed size={28} />
          <strong>No status</strong>
          <span>Select a scenario recording.</span>
        </div>
      </section>
    );
  }

  const currentIndex = RAIL.findIndex((item) => item.state === status.state);
  const stopped = status.state === "SAFE_STOP";
  const stopEvent = [...logs].reverse().find((log) => log.state_to === "SAFE_STOP" || log.event === "SAFE_STOP");
  const sinceStop = stopped && stopEvent ? Math.max(0, status.t_ms - stopEvent.t_ms) : 0;
  const reason = status.safe_stop_reason;

  return (
    <section className={`panel state-panel ${stopped ? "is-stopped" : ""}`} aria-label="Arbiter state">
      <PanelHead title="Arbiter state" icon={<ShieldCheck size={16} />} right={<span className={`state-word state-${status.state}`}>{status.state.replace("_", " ")}</span>} />

      <ol className="state-rail" aria-label="State progression">
        {RAIL.map((item, index) => {
          const Icon = item.icon;
          const reached = currentIndex >= index;
          return (
            <li
              key={item.state}
              className={`${index === currentIndex ? "is-current" : ""} ${reached ? "is-reached" : ""} ${item.state === "SAFE_STOP" ? "is-alarm" : ""}`}
              aria-current={index === currentIndex ? "step" : undefined}
            >
              <span className="rail-node"><Icon size={15} aria-hidden="true" /></span>
              <span className="rail-label">{item.label}</span>
            </li>
          );
        })}
      </ol>

      {stopped ? (
        <div className="latched-banner" role="alert">
          <div className="latched-top">
            <span className="latched-word"><OctagonX size={20} /> SAFE STOP LATCHED</span>
            <span className="latched-time">+{(sinceStop / 1000).toFixed(1)}s</span>
          </div>
          <strong>{reason ?? "LATCHED"}</strong>
          <p>{reasonInWords(reason)}</p>
          <span className="latched-motion">Tractor commanded to 0 km/h · setpoint {(status.setpoint_kmh ?? 0).toFixed(1)} km/h</span>
        </div>
      ) : (
        <div className={`authority-strip ${status.state === "ACTIVE" ? "active" : ""}`}>
          <span className="authority-icon">{status.state === "ACTIVE" ? <Gauge size={18} /> : <ShieldCheck size={18} />}</span>
          <div>
            <strong>{status.state === "ACTIVE" ? "Motion authority active" : status.state === "ARMED" ? "Armed · waiting for a command" : "No motion authority"}</strong>
            <span>{status.state === "ACTIVE" ? "The authorized implement can command speed inside the envelope." : "Commands are rejected until the operator authorizes a NAME."}</span>
          </div>
        </div>
      )}

      <div className="authority-card">
        <span className="micro">Authorized implement</span>
        <code className="name-big">{status.authorized_name}</code>
        <div className="authority-facts">
          <span>SA 0x{status.implement_sa.toString(16).padStart(2, "0")}</span>
          <span>{status.rejects} rejects</span>
          <span>{status.clamps} clamps</span>
        </div>
      </div>

      <div className="control-stack">
        <button type="button" className="btn btn-outline" onClick={onAuthorize} disabled={replay || connection !== "live"}>
          <UserCheck size={15} /> Authorize name
        </button>
        <div className="control-row">
          <button
            type="button"
            className="btn btn-danger"
            onClick={() => setResetOpen(true)}
            disabled={replay || connection !== "live" || !stopped}
          >
            <RotateCcw size={15} /> Reset latch
          </button>
          <button type="button" className="btn btn-outline" onClick={onDisarm} disabled={replay || connection !== "live" || status.state === "STANDBY"}>
            <ShieldOff size={15} /> Disarm
          </button>
        </div>
        {replay && <span className="replay-note">Replay · controls disabled</span>}
        {!replay && connection !== "live" && <span className="replay-note">Bridge offline · controls disabled</span>}
        <ResetDialog
          open={resetOpen}
          onClose={() => setResetOpen(false)}
          onConfirm={(reason) => {
            onReset(reason);
            setResetOpen(false);
          }}
        />
      </div>
    </section>
  );
}

function PanelHead({ title, icon, right }: { title: string; icon: React.ReactNode; right?: React.ReactNode }) {
  return (
    <div className="panel-head">
      <span className="panel-title">{icon}{title}</span>
      {right}
    </div>
  );
}
