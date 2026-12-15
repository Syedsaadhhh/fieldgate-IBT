import { Activity, Pause, Play, RotateCcw } from "lucide-react";
import type { LogRecord, Recording, Status } from "../lib/recording";
import type { Replay } from "../lib/replay";
import { scenarioById } from "../scenarios";
import { SpeedChart } from "./SpeedChart";

export function SpeedPanel({
  recording,
  replay,
  status,
  logs,
}: {
  recording: Recording | null;
  replay: Replay;
  status: Status | null;
  logs: LogRecord[];
}) {
  const scenario = recording ? scenarioById(recording.meta.scenario) : undefined;
  const stopped = status?.state === "SAFE_STOP";
  const elapsed = replay.t / 1000;

  return (
    <section className={`panel speed-panel ${stopped ? "is-stopped" : ""}`} aria-label="Tractor speed">
      <div className="speed-head">
        <div className="scenario-title">
          <span className="section-label">
            <Activity size={15} /> Scenario {scenario ? String(scenario.index).padStart(2, "0") : "—"} / 08
          </span>
          <h1>{scenario?.title ?? "No scenario loaded"}</h1>
          <p>{scenario?.expected ?? "Select a recording from the scenario runner."}</p>
        </div>
        <div className={`outcome-chip ${stopped ? "alarm" : status?.state === "ACTIVE" ? "normal" : "neutral"}`}>
          <span>{stopped ? "Intervention" : status?.state === "ACTIVE" ? "Normal" : "Idle"}</span>
          <strong>{stopped ? `SAFE STOP · ${status?.safe_stop_reason ?? ""}` : status?.state ?? "NO DATA"}</strong>
        </div>
      </div>

      <div className="speed-readouts">
        <div className="readout tractor">
          <span className="micro">Tractor</span>
          <strong>{status ? status.tractor_kmh.toFixed(1) : "—"}</strong>
          <span className="unit">km/h</span>
        </div>
        <div className="readout commanded">
          <span className="micro">Commanded</span>
          <strong>{status ? status.cmd_kmh.toFixed(1) : "—"}</strong>
          <span className="unit">km/h</span>
        </div>
        <div className="readout small">
          <span className="micro">Applied setpoint</span>
          <strong>{status ? (status.setpoint_kmh ?? 0).toFixed(1) : "—"}</strong>
          <span className="unit">km/h</span>
        </div>
        <div className="readout small">
          <span className="micro">Last command</span>
          <strong className={status && status.last_cmd_age_ms > 300 ? "warn" : ""}>
            {status ? status.last_cmd_age_ms : "—"}
          </strong>
          <span className="unit">ms</span>
        </div>
        <div className="event-counts">
          <span><b>{status?.rejects ?? 0}</b> rejects</span>
          <span><b>{status?.clamps ?? 0}</b> clamps</span>
        </div>
      </div>

      <div className="chart-frame">
        {recording ? (
          <SpeedChart recording={recording} t={replay.t} logs={logs} onSeek={replay.seek} />
        ) : (
          <div className="empty-state chart-empty">
            <Activity size={28} />
            <strong>No recording</strong>
            <span>Open the scenario runner and choose a run.</span>
          </div>
        )}
        <div className="chart-legend">
          <span><i className="dash advisory" />Commanded</span>
          <span><i className="info" />Applied setpoint</span>
          <span><i className="active" />Tractor</span>
          <span><i className="band" />±2 km/h ramp band</span>
          <span><i className="dash alarm" />Envelope max 12 km/h</span>
        </div>
      </div>

      <div className="transport">
        <button
          type="button"
          className="transport-btn"
          onClick={replay.toggle}
          aria-label={replay.playing ? "Pause replay" : "Play replay"}
        >
          {replay.playing ? <Pause size={16} /> : <Play size={16} />}
        </button>
        <span className="transport-time mono">{elapsed.toFixed(2)}s</span>
        <input
          className="scrubber"
          type="range"
          min={0}
          max={Math.max(1, replay.duration)}
          step={10}
          value={Math.min(replay.t, replay.duration)}
          onChange={(event) => replay.seek(Number(event.target.value))}
          aria-label="Replay position"
          style={{ ["--fill" as string]: `${replay.duration ? (replay.t / replay.duration) * 100 : 0}%` }}
        />
        <span className="transport-time mono">{(replay.duration / 1000).toFixed(2)}s</span>
        <div className="speed-toggle" role="group" aria-label="Replay speed">
          {[1, 2].map((value) => (
            <button
              key={value}
              type="button"
              className={replay.speed === value ? "is-on" : ""}
              onClick={() => replay.setSpeed(value)}
            >
              {value}×
            </button>
          ))}
        </div>
        <button type="button" className="icon-btn" onClick={replay.restart} aria-label="Restart replay" title="Restart">
          <RotateCcw size={15} />
        </button>
      </div>
    </section>
  );
}
