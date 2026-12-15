import { describe, expect, it } from "vitest";
import { isStale, STALE_AFTER_MS } from "./staleness";

describe("STALE detection", () => {
  it("stays fresh while status frames keep arriving", () => {
    expect(isStale(10_000, 10_500)).toBe(false);
  });

  it("turns stale only after the full one-second budget", () => {
    expect(isStale(10_000, 10_000 + STALE_AFTER_MS)).toBe(false);
    expect(isStale(10_000, 10_000 + STALE_AFTER_MS + 1)).toBe(true);
  });

  it("treats a live link that never delivered status as stale", () => {
    expect(isStale(0, 5_000)).toBe(true);
  });
});
