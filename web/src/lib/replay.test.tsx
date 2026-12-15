import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useReplayEngine } from "./replay";
import { useConsole } from "../store";
import type { LogRecord, Recording, RecordingMeta, Status, StreamMessage } from "./recording";

const META: RecordingMeta = {
  source: "host",
  source_label: "Linux host harness",
  scenario: "address-hijack",
  target: "host",
  qnx_version: null,
  commit: "abc1234",
  recorded_at: "2026-12-15T10:00:00Z",
  duration_ms: 1000,
  label: "Address hijack",
};

function status(t: number): Status {
  return {
    v: 1,
    t_ms: t,
    state: "ACTIVE",
    authorized_name: "0x810000000012345",
    implement_sa: 38,
    cmd_kmh: 6,
    setpoint_kmh: 6,
    tractor_kmh: 6,
    last_cmd_age_ms: 40,
    rejects: 0,
    clamps: 0,
    safe_stop_reason: null,
    netd_alive: true,
    log_seq: 1,
  };
}

function log(seq: number, t: number): LogRecord {
  return {
    seq,
    t_ms: t,
    event: "ACTIVATE",
    state_from: "ARMED",
    state_to: "ACTIVE",
    detail: "baler",
    prev_hash: "a".repeat(64),
    hash: "b".repeat(64),
  };
}

const messages: StreamMessage[] = [
  { type: "status", t: 0, data: status(0) },
  { type: "log", t: 500, data: log(1, 500) },
  { type: "status", t: 800, data: status(800) },
];

const recording: Recording = { meta: META, messages, duration: 1000 };

let frames: FrameRequestCallback[] = [];
let clock = 0;

function pump(ms: number): void {
  clock = ms;
  act(() => {
    const due = frames;
    frames = [];
    for (const callback of due) callback(clock);
  });
}

beforeEach(() => {
  frames = [];
  clock = 0;
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
    frames.push(callback);
    return frames.length;
  });
  vi.stubGlobal("cancelAnimationFrame", () => undefined);
  useConsole.getState().reset();
  useConsole.setState({ connection: "disconnected", source: "none", sourceLabel: "NO SOURCE" });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("replay engine", () => {
  it("reports the recording source and starts paused at the end", () => {
    const { result } = renderHook(() => useReplayEngine(recording, { startAtEnd: true }));
    const store = useConsole.getState();
    expect(result.current.t).toBe(1000);
    expect(result.current.playing).toBe(false);
    expect(store.source).toBe("host");
    expect(store.connection).toBe("replay");
    expect(store.scenario).toBe("address-hijack");
    expect(store.meta?.scenario).toBe("address-hijack");
    expect(store.chain).toBe("unchecked");
  });

  it("seek applies exactly the messages at or before the target time", () => {
    const { result } = renderHook(() => useReplayEngine(recording, { startAtEnd: true }));
    act(() => result.current.seek(600));
    expect(result.current.t).toBe(600);
    expect(useConsole.getState().status?.t_ms).toBe(0);
    expect(useConsole.getState().logs.map((item) => item.seq)).toEqual([1]);
    act(() => result.current.seek(900));
    expect(useConsole.getState().status?.t_ms).toBe(800);
    act(() => result.current.seek(60_000));
    expect(result.current.t).toBe(1000);
  });

  it("advances with the animation clock, applies logs in time, then stops at the end", () => {
    const { result } = renderHook(() => useReplayEngine(recording, { startAtEnd: true }));
    act(() => result.current.play());
    pump(1000);
    expect(result.current.t).toBe(0);
    pump(1500);
    expect(result.current.t).toBe(500);
    expect(useConsole.getState().logs.map((item) => item.seq)).toEqual([1]);
    pump(2000);
    expect(result.current.t).toBe(1000);
    expect(result.current.playing).toBe(false);
    expect(useConsole.getState().status?.t_ms).toBe(800);
  });

  it("scales the clock with playback speed", () => {
    const { result } = renderHook(() => useReplayEngine(recording, { startAtEnd: true }));
    act(() => result.current.setSpeed(2));
    act(() => result.current.play());
    pump(1000);
    pump(1100);
    expect(result.current.t).toBe(200);
    expect(result.current.speed).toBe(2);
  });

  it("pause freezes time and play resumes from the same point", () => {
    const { result } = renderHook(() => useReplayEngine(recording, { startAtEnd: true }));
    act(() => result.current.seek(300));
    act(() => result.current.play());
    pump(1000);
    pump(1200);
    expect(result.current.t).toBe(500);
    act(() => result.current.pause());
    pump(1500);
    expect(result.current.t).toBe(500);
    expect(result.current.playing).toBe(false);
  });
});
