import { useCallback, useEffect, useRef, useState } from "react";
import type { Recording, RecordingIndexEntry } from "../lib/recording";
import { fetchIndex, fetchRecording, preferredRecording, REPLAY_BUILD, streamUrl } from "../lib/data";
import { useReplayEngine } from "../lib/replay";
import { useConsole } from "../store";
import { scenarioById, SCENARIOS, beatAt } from "../scenarios";
import { StatePanel } from "../components/StatePanel";
import { SpeedPanel } from "../components/SpeedPanel";
import { IdentityPanel } from "../components/IdentityPanel";
import { InterventionLog } from "../components/InterventionLog";
import { ScenarioDrawer } from "../components/ScenarioDrawer";
import { ResetDialog } from "../components/ResetDialog";
import { api } from "../lib/data";
import { isStale, STALE_POLL_MS } from "../lib/staleness";

export function ConsolePage({
  drawerOpen,
  onDrawerChange,
}: {
  drawerOpen: boolean;
  onDrawerChange: (open: boolean) => void;
}) {
  const [entries, setEntries] = useState<RecordingIndexEntry[]>([]);
  const [recording, setRecording] = useState<Recording | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [startAtEnd, setStartAtEnd] = useState(true);
  const [playToken, setPlayToken] = useState(0);
  const [presenter, setPresenter] = useState(false);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [pending, setPending] = useState<string | null>(null);
  const [resetOpen, setResetOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const status = useConsole((state) => state.status);
  const logs = useConsole((state) => state.logs);
  const meta = useConsole((state) => state.meta);
  const connection = useConsole((state) => state.connection);
  const replay = useReplayEngine(recording, { startAtEnd, playToken });
  const toggleReplay = replay.toggle;
  const pendingRef = useRef(pending);
  pendingRef.current = pending;

  useEffect(() => {
    let cancelled = false;
    fetchIndex()
      .then((list) => {
        if (cancelled) return;
        setEntries(list);
        const first = preferredRecording(list, "address-hijack") ?? list[0];
        if (first) {
          setSelected(first.id);
          return fetchRecording(first).then((loaded) => {
            if (!cancelled) setRecording(loaded);
          });
        }
        return undefined;
      })
      .catch((err: Error) => setError(err.message));
    return () => {
      cancelled = true;
    };
  }, []);

  const loadScenario = useCallback(
    async (id: string, auto: boolean) => {
      const entry = preferredRecording(entries, id);
      if (!entry) return;
      try {
        const loaded = await fetchRecording(entry);
        setSelected(id);
        setStartAtEnd(!auto);
        setRecording(loaded);
        if (auto) setPlayToken((value) => value + 1);
        onDrawerChange(false);
      } catch (err) {
        setError((err as Error).message);
      }
    },
    [entries, onDrawerChange],
  );

  const beginScenario = useCallback(
    (id: string) => {
      setPending(id);
      setCountdown(3);
      onDrawerChange(false);
    },
    [onDrawerChange],
  );

  useEffect(() => {
    if (countdown === null) return;
    if (countdown <= 0) {
      const id = pendingRef.current;
      setCountdown(null);
      if (id) void loadScenario(id, true);
      return;
    }
    const timer = window.setTimeout(() => setCountdown((value) => (value === null ? null : value - 1)), 900);
    return () => window.clearTimeout(timer);
  }, [countdown, loadScenario]);

  const startNext = useCallback(() => {
    const current = SCENARIOS.findIndex((scenario) => scenario.id === selected);
    const next = SCENARIOS[(current + 1) % SCENARIOS.length];
    beginScenario(next.id);
  }, [beginScenario, selected]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;
      if (target.matches("input, textarea, select") || target.isContentEditable) return;
      if (event.key === "s" || event.key === "S") {
        event.preventDefault();
        onDrawerChange(!drawerOpen);
      } else if (event.key === "p" || event.key === "P") {
        setPresenter((value) => !value);
      } else if (event.key === "r" || event.key === "R") {
        setResetOpen(true);
      } else if (event.key === " ") {
        event.preventDefault();
        toggleReplay();
      } else if (/^[1-8]$/.test(event.key)) {
        beginScenario(SCENARIOS[Number(event.key) - 1].id);
      } else if (event.key === "n" || event.key === "N") {
        startNext();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [beginScenario, drawerOpen, onDrawerChange, startNext, toggleReplay]);

  useEffect(() => {
    document.body.classList.toggle("presenter-active", presenter);
    return () => document.body.classList.remove("presenter-active");
  }, [presenter]);

  useLiveBridge(!recording);

  const scenario = recording ? scenarioById(recording.meta.scenario) : undefined;
  const caption = beatAt(scenario, replay.t);
  const replayMode = REPLAY_BUILD || connection === "replay" || Boolean(meta);

  const authorize = async () => {
    if (!window.confirm("Authorize the implement NAME shown in the identity card? This enables speed commands.")) return;
    const name = status?.authorized_name;
    if (!name) return;
    await command("authorize", name);
  };

  const command = async (cmd: string, arg?: string) => {
    try {
      await api("/api/cmd", { method: "POST", body: JSON.stringify({ cmd, arg }) });
    } catch (err) {
      setError((err as Error).message);
    }
  };

  if (error && !recording) {
    return (
      <main className="centered-state">
        <strong>Console data unavailable</strong>
        <p>{error}</p>
        <p className="mono">Record the host scenarios with <code>python3 scripts/evidence.py recordings</code>.</p>
      </main>
    );
  }

  if (!recording) {
    return (
      <main className="console-grid skeleton-grid" aria-busy="true">
        <div className="panel skeleton tall" />
        <div className="panel skeleton" />
        <div className="panel skeleton tall" />
        <div className="panel skeleton wide" />
      </main>
    );
  }

  return (
    <main className={`console-page ${presenter ? "presenter" : ""}`}>
      <div className="console-grid">
        <StatePanel
          status={status}
          logs={logs}
          replay={replayMode}
          onAuthorize={() => void authorize()}
          onReset={(reason) => void command("reset", reason)}
          onDisarm={() => void command("disarm")}
        />
        <SpeedPanel recording={recording} replay={replay} status={status} logs={logs} />
        <IdentityPanel status={status} logs={logs} />
        <InterventionLog logs={logs} replay={replayMode} />
      </div>

      {presenter && (
        <div className="caption-strip" aria-live="polite">
          <span className="caption-index">{scenario ? String(scenario.index).padStart(2, "0") : "—"}</span>
          <p>{caption}</p>
          <span className="caption-hint">P exit presenter · N next scenario</span>
        </div>
      )}

      {countdown !== null && (
        <div className="countdown" role="status" aria-live="assertive">
          <span>{scenarioById(pending ?? "")?.title}</span>
          <strong>{countdown === 0 ? "GO" : countdown}</strong>
          <em>starts in</em>
        </div>
      )}

      <ScenarioDrawer
        open={drawerOpen}
        onClose={() => onDrawerChange(false)}
        onPlay={(id) => void loadScenario(id, true)}
        onRunLive={(id) => void api("/api/scenario", { method: "POST", body: JSON.stringify({ id }) })
          .then(() => onDrawerChange(false))
          .catch((err: Error) => setError(err.message))}
        entries={entries}
        active={selected}
        live={!REPLAY_BUILD && connection === "live"}
      />

      <ResetDialog
        open={resetOpen}
        onClose={() => setResetOpen(false)}
        onConfirm={(reason) => void command("reset", reason)}
      />

      {error && (
        <div className="toast" role="alert">
          {error}
          <button type="button" className="icon-btn" onClick={() => setError(null)} aria-label="Dismiss error">×</button>
        </div>
      )}
    </main>
  );
}

function useLiveBridge(enabled: boolean) {
  const setSource = useConsole((state) => state.setSource);
  const setConnection = useConsole((state) => state.setConnection);
  const setStatus = useConsole((state) => state.setStatus);
  const addLog = useConsole((state) => state.addLog);
  const setLatency = useConsole((state) => state.setLatency);

  useEffect(() => {
    if (REPLAY_BUILD || !enabled) return;
    let socket: WebSocket | null = null;
    let closed = false;
    let retry: number | null = null;

    const connect = async () => {
      try {
        const health = await api<{ source: "qnx" | "host" | "none"; source_label: string; qnx_version?: string; commit?: string }>("/api/health");
        if (closed) return;
        setSource(health.source, health.source_label);
        setConnection(health.source === "none" ? "disconnected" : "live");
      } catch {
        setConnection("disconnected");
      }
      if (closed) return;
      try {
        socket = new WebSocket(streamUrl());
        socket.onopen = () => {
          setConnection("live");
        };
        socket.onmessage = (event) => {
          const message = JSON.parse(event.data) as { type: string; data?: unknown; ms?: number };
          if (message.type === "status" && message.data) {
            setStatus(message.data as never);
            if (typeof message.ms === "number") setLatency(message.ms);
            setConnection("live");
          } else if (message.type === "log" && message.data) {
            addLog(message.data as never);
          }
        };
        socket.onclose = () => {
          if (!closed) {
            setConnection("disconnected");
            retry = window.setTimeout(connect, 3000);
          }
        };
      } catch {
        setConnection("disconnected");
      }
    };
    void connect();

    const stale = window.setInterval(() => {
      const state = useConsole.getState();
      if (state.connection === "live" && isStale(state.lastStatusAt, Date.now())) {
        state.setConnection("stale");
      }
    }, STALE_POLL_MS);

    return () => {
      closed = true;
      if (retry) window.clearTimeout(retry);
      stale && window.clearInterval(stale);
      socket?.close();
    };
  }, [addLog, enabled, setConnection, setLatency, setSource, setStatus]);
}
