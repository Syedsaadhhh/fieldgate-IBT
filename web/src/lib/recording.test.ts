import { describe, expect, it } from "vitest";
import { parseRecording } from "./recording";
import type { RecordingMeta } from "./recording";

const meta: RecordingMeta = {
  source: "host",
  source_label: "Linux host harness",
  scenario: "address-hijack",
  target: "host",
  qnx_version: null,
  commit: "abc1234",
  recorded_at: "2026-12-15T10:00:00Z",
  duration_ms: 9000,
  label: "Address hijack",
};

function statusLine(t: number): string {
  return JSON.stringify({
    type: "status",
    t,
    data: {
      v: 1,
      t_ms: t,
      state: "ACTIVE",
      authorized_name: "0x810000000012345",
      implement_sa: 38,
      cmd_kmh: 6,
      tractor_kmh: 6,
      last_cmd_age_ms: 40,
      rejects: 0,
      clamps: 0,
      safe_stop_reason: null,
      netd_alive: true,
      log_seq: 1,
    },
  });
}

describe("recording parser", () => {
  it("reads the meta line first and sorts messages by time", () => {
    const text = [
      JSON.stringify({ meta }),
      statusLine(900),
      JSON.stringify({
        type: "log",
        t: 500,
        data: {
          seq: 2,
          t_ms: 500,
          event: "ACTIVATE",
          state_from: "ARMED",
          state_to: "ACTIVE",
          detail: "baler",
          prev_hash: "a".repeat(64),
          hash: "b".repeat(64),
        },
      }),
      statusLine(0),
    ].join("\n");
    const recording = parseRecording(text);
    expect(recording.meta.scenario).toBe("address-hijack");
    expect(recording.messages.map((message) => message.t)).toEqual([0, 500, 900]);
    expect(recording.duration).toBe(9000);
  });

  it("rejects a recording with no meta line", () => {
    expect(() => parseRecording(statusLine(0))).toThrow(/meta/);
    expect(() => parseRecording("\n\n")).toThrow(/empty/);
  });

  it("uses the last message time when it outruns the declared duration", () => {
    const text = [JSON.stringify({ meta: { ...meta, duration_ms: 1000 } }), statusLine(4000)].join("\n");
    expect(parseRecording(text).duration).toBe(4000);
  });
});
