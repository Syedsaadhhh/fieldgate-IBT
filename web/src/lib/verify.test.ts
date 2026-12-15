// @vitest-environment node
import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { tamper, verifyChain } from "./verify";

const GENESIS = "0".repeat(64);

function line(seq: number, prev: string, content: Record<string, unknown>): string {
  const canonical = JSON.stringify({ seq, ...content });
  const hash = createHash("sha256").update(prev + canonical).digest("hex");
  return `${canonical},"prev_hash":"${prev}","hash":"${hash}"}`;
}

function chain(): string[] {
  const first = line(1, GENESIS, {
    t_ms: 0,
    event: "BOOT",
    state_from: "INIT",
    state_to: "STANDBY",
    detail: "start",
  });
  const second = line(2, JSON.parse(`{${first.slice(first.indexOf('"hash"'))}`).hash as string, {
    t_ms: 2000,
    event: "ACTIVATE",
    state_from: "ARMED",
    state_to: "ACTIVE",
    detail: "baler",
  });
  const third = line(3, JSON.parse(`{${second.slice(second.indexOf('"hash"'))}`).hash as string, {
    t_ms: 6100,
    event: "SAFE_STOP",
    state_from: "ACTIVE",
    state_to: "SAFE_STOP",
    detail: "identity",
  });
  return [first, second, third];
}

describe("hash-chain verification", () => {
  it("accepts an untouched recording and reports its head", async () => {
    const lines = chain();
    const result = await verifyChain(lines);
    expect(result.ok).toBe(true);
    expect(result.records).toBe(3);
    expect(result.brokenSeq).toBeNull();
    expect(result.head).toHaveLength(64);
  });

  it("names the first edited sequence and refuses the chain", async () => {
    const lines = chain();
    const { lines: edited, seq } = tamper(lines);
    expect(seq).toBe(2);
    const result = await verifyChain(edited);
    expect(result.ok).toBe(false);
    expect(result.brokenSeq).toBe(2);
    expect(result.reason).toContain("hash");
  });

  it("rejects a record with no hash envelope", async () => {
    const result = await verifyChain(['{"seq":1,"event":"BOOT"}']);
    expect(result.ok).toBe(false);
    expect(result.brokenSeq).toBe(1);
    expect(result.reason).toContain("envelope");
  });
});
