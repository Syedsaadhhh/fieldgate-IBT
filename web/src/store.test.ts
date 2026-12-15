import { beforeEach, describe, expect, it } from "vitest";
import { reasonInWords, stateLabel, useConsole } from "./store";
import type { LogRecord, Status } from "./lib/recording";

const status: Status = {
  v: 1,
  t_ms: 6100,
  state: "SAFE_STOP",
  authorized_name: "0x810000000012345",
  implement_sa: 0x26,
  cmd_kmh: 0,
  setpoint_kmh: 0,
  tractor_kmh: 0,
  last_cmd_age_ms: 200,
  rejects: 0,
  clamps: 0,
  safe_stop_reason: "IDENTITY",
  netd_alive: true,
  log_seq: 5,
};

const log: LogRecord = {
  seq: 5,
  t_ms: 6100,
  event: "SAFE_STOP",
  state_from: "ACTIVE",
  state_to: "SAFE_STOP",
  detail: "identity change",
  prev_hash: "a".repeat(64),
  hash: "b".repeat(64),
};

describe("console store", () => {
  beforeEach(() => {
    useConsole.getState().reset();
    useConsole.setState({ source: "none", sourceLabel: "NO SOURCE", connection: "disconnected" });
  });

  it("stores status with the wall clock time it arrived", () => {
    useConsole.getState().setStatus(status, 1700000000000);
    expect(useConsole.getState().status?.state).toBe("SAFE_STOP");
    expect(useConsole.getState().lastStatusAt).toBe(1700000000000);
  });

  it("ignores a repeated record but keeps a new hash on the same sequence", () => {
    useConsole.getState().addLog(log);
    useConsole.getState().addLog({ ...log });
    expect(useConsole.getState().logs).toHaveLength(1);
    useConsole.getState().addLog({ ...log, hash: "c".repeat(64) });
    expect(useConsole.getState().logs).toHaveLength(2);
  });

  it("reset clears evidence and status, and lifts a stale link", () => {
    const store = useConsole.getState();
    store.setStatus(status);
    store.addLog(log);
    store.setChain("broken", "record 5 does not match its hash", 5);
    store.setConnection("stale");
    store.reset();
    const next = useConsole.getState();
    expect(next.status).toBeNull();
    expect(next.logs).toEqual([]);
    expect(next.chain).toBe("unchecked");
    expect(next.chainRecords).toBe(0);
    expect(next.connection).toBe("live");
  });

  it("keepMeta preserves the recording identity across a seek", () => {
    const meta = {
      source: "host" as const,
      source_label: "Linux host harness",
      scenario: "address-hijack",
      target: "host",
      qnx_version: null,
      commit: "abc1234",
      recorded_at: "2026-12-15T10:00:00Z",
      duration_ms: 9000,
      label: "Address hijack",
    };
    useConsole.getState().setMeta(meta);
    useConsole.getState().setScenario("address-hijack");
    useConsole.getState().reset({ keepMeta: true });
    expect(useConsole.getState().meta?.scenario).toBe("address-hijack");
    expect(useConsole.getState().scenario).toBe("address-hijack");
    useConsole.getState().reset();
    expect(useConsole.getState().meta).toBeNull();
    expect(useConsole.getState().scenario).toBeNull();
  });

  it("keeps labels plain and reasons honest", () => {
    expect(stateLabel("SAFE_STOP")).toBe("SAFE STOP");
    expect(stateLabel("ACTIVE")).toBe("ACTIVE");
    expect(reasonInWords("IDENTITY")).toContain("address");
    expect(reasonInWords("TIMEOUT")).toContain("stopped sending");
    expect(reasonInWords("SOMETHING_NEW")).toContain("safe stop");
  });
});
