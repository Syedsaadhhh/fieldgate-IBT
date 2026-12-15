import { Play, Radio, ShieldAlert, X } from "lucide-react";
import { useEffect } from "react";
import { SCENARIOS } from "../scenarios";
import type { RecordingIndexEntry } from "../lib/recording";
import { preferredRecording } from "../lib/data";

export function ScenarioDrawer({
  open,
  onClose,
  onPlay,
  onRunLive,
  entries,
  active,
  live,
}: {
  open: boolean;
  onClose: () => void;
  onPlay: (id: string) => void;
  onRunLive: (id: string) => void;
  entries: RecordingIndexEntry[];
  active: string | null;
  live: boolean;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="drawer-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <aside className="drawer" role="dialog" aria-modal="true" aria-labelledby="scenario-title">
        <div className="drawer-head">
          <div>
            <span className="section-label"><Radio size={15} /> Scenario runner</span>
            <h2 id="scenario-title">Eight ways the tractor can be lied to</h2>
            <p>Each card is a recorded run through the same arbiter. Host recordings are labelled host; QNX recordings are preferred when present.</p>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close scenario runner">
            <X size={20} />
          </button>
        </div>

        <div className="scenario-list">
          {SCENARIOS.map((scenario) => {
            const entry = preferredRecording(entries, scenario.id);
            const isActive = active === scenario.id;
            return (
              <article key={scenario.id} className={`scenario-card ${scenario.hero ? "is-hero" : ""} ${isActive ? "is-active" : ""}`}>
                <div className="scenario-index">{String(scenario.index).padStart(2, "0")}</div>
                <div className="scenario-body">
                  <div className="scenario-top">
                    <h3>{scenario.title}</h3>
                    {scenario.hero && <span className="hero-badge"><ShieldAlert size={12} /> hero</span>}
                    <span className={`scenario-source ${entry?.source ?? "none"}`}>{entry ? (entry.source === "qnx" ? "QNX 8.0" : "Linux host") : "no recording"}</span>
                  </div>
                  <p className="scenario-threat">{scenario.threat}</p>
                  <p className="scenario-basis">{scenario.basis}</p>
                  <div className="scenario-foot">
                    <span className="expected">{scenario.expected}</span>
                    <div className="scenario-actions">
                      {live && (
                        <button type="button" className="btn btn-outline btn-sm" onClick={() => onRunLive(scenario.id)}>
                          <Radio size={13} /> Run live
                        </button>
                      )}
                      <button
                        type="button"
                        className="btn btn-solid btn-sm"
                        disabled={!entry}
                        onClick={() => entry && onPlay(scenario.id)}
                      >
                        <Play size={13} /> Play
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>

        <div className="drawer-foot">
          <kbd>1</kbd>–<kbd>8</kbd> start a scenario · <kbd>P</kbd> presenter · <kbd>R</kbd> reset · <kbd>S</kbd> close
        </div>
      </aside>
    </div>
  );
}
