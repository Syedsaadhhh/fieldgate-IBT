import { create } from "zustand";
import type { LogRecord, RecordingMeta, StateName, Status } from "./lib/recording";

export type Source = "qnx" | "host" | "none";
export type Connection = "live" | "replay" | "stale" | "disconnected";
export type ChainState = "unchecked" | "checking" | "verified" | "broken";

interface ConsoleState {
  source: Source;
  sourceLabel: string;
  connection: Connection;
  status: Status | null;
  logs: LogRecord[];
  lastStatusAt: number;
  latencyMs: number | null;
  chain: ChainState;
  chainDetail: string;
  chainRecords: number;
  scenario: string | null;
  meta: RecordingMeta | null;
  reset: (options?: { keepMeta?: boolean }) => void;
  setSource: (source: Source, label: string) => void;
  setConnection: (connection: Connection) => void;
  setStatus: (status: Status, wall?: number) => void;
  addLog: (log: LogRecord) => void;
  setLogs: (logs: LogRecord[]) => void;
  setLatency: (ms: number | null) => void;
  setChain: (state: ChainState, detail: string, records?: number) => void;
  setScenario: (scenario: string | null) => void;
  setMeta: (meta: RecordingMeta | null) => void;
}

export const useConsole = create<ConsoleState>((set) => ({
  source: "none",
  sourceLabel: "NO SOURCE",
  connection: "disconnected",
  status: null,
  logs: [],
  lastStatusAt: 0,
  latencyMs: null,
  chain: "unchecked",
  chainDetail: "Not verified",
  chainRecords: 0,
  scenario: null,
  meta: null,
  reset: (options) =>
    set((state) => ({
      status: null,
      logs: [],
      lastStatusAt: 0,
      chain: "unchecked",
      chainDetail: "Not verified",
      chainRecords: 0,
      ...(options?.keepMeta ? {} : { meta: null, scenario: null }),
      connection: state.connection === "stale" ? "live" : state.connection,
    })),
  setSource: (source, sourceLabel) => set({ source, sourceLabel }),
  setConnection: (connection) => set({ connection }),
  setStatus: (status, wall = Date.now()) => set({ status, lastStatusAt: wall }),
  addLog: (log) =>
    set((state) =>
      state.logs.some((item) => item.seq === log.seq && item.hash === log.hash)
        ? state
        : { logs: [...state.logs, log] },
    ),
  setLogs: (logs) => set({ logs }),
  setLatency: (latencyMs) => set({ latencyMs }),
  setChain: (chain, chainDetail, chainRecords = 0) => set({ chain, chainDetail, chainRecords }),
  setScenario: (scenario) => set({ scenario }),
  setMeta: (meta) => set({ meta }),
}));

export function stateLabel(state: StateName): string {
  return state === "SAFE_STOP" ? "SAFE STOP" : state;
}

export function reasonInWords(reason: string | null): string {
  switch (reason) {
    case "OVERSPEED":
      return "The implement asked for more than the tractor's speed envelope.";
    case "TIMEOUT":
      return "The implement stopped sending commands. FieldGate ramped the tractor to zero.";
    case "NETD_DOWN":
      return "The network process went down. FieldGate latched the stop.";
    case "UNAUTHORIZED":
      return "A second device sent commands under a different name.";
    case "IDENTITY":
      return "Another device took the implement's address.";
    case "ESTOP":
      return "The operator pressed emergency stop.";
    case "DISARM":
      return "The operator disarmed the tractor.";
    case "STALE_SEQ":
      return "A stale or repeated command was rejected.";
    case "REVERSAL":
      return "A direction reversal at speed was rejected.";
    default:
      return "The arbiter latched a safe stop.";
  }
}
