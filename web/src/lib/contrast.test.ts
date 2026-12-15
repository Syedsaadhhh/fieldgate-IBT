import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * WCAG relative luminance and contrast, applied to the tokens the console
 * actually renders text and state colours with.
 */
function channel(value: number): number {
  const v = value / 255;
  return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
}

function luminance(hex: string): number {
  const value = hex.replace("#", "");
  const r = parseInt(value.slice(0, 2), 16);
  const g = parseInt(value.slice(2, 4), 16);
  const b = parseInt(value.slice(4, 6), 16);
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

function contrast(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

const css = readFileSync(resolve(process.cwd(), "src/styles/tokens.css"), "utf8");
const tokens = new Map<string, string>();
for (const match of css.matchAll(/--([a-z-]+):\s*(#[0-9a-fA-F]{6})\s*;/g)) {
  tokens.set(match[1], match[2].toLowerCase());
}
const token = (name: string): string => {
  const value = tokens.get(name);
  if (!value) throw new Error(`token --${name} is missing from tokens.css`);
  return value;
};

describe("design tokens", () => {
  it("keeps the palette pinned by the Run 2 plan", () => {
    expect(token("bg")).toBe("#0e1113");
    expect(token("surface")).toBe("#161a1d");
    expect(token("raised")).toBe("#1e2327");
    expect(token("border")).toBe("#2a3036");
    expect(token("text")).toBe("#e6e8ea");
    expect(token("muted")).toBe("#9aa3ab");
    expect(token("neutral")).toBe("#8a96a0");
    expect(token("active")).toBe("#7fb38a");
    expect(token("advisory")).toBe("#e0a43a");
    expect(token("alarm")).toBe("#e5484d");
    expect(token("info")).toBe("#6ea8d9");
  });

  it("meets WCAG AA for body and tertiary text on both dark surfaces", () => {
    const surfaces = ["bg", "surface"];
    for (const surface of surfaces) {
      expect(contrast(token("text"), token(surface))).toBeGreaterThanOrEqual(7);
      expect(contrast(token("muted"), token(surface))).toBeGreaterThanOrEqual(4.5);
      expect(contrast(token("faint"), token(surface))).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("meets AA for every state colour used as text", () => {
    for (const state of ["neutral", "active", "advisory", "alarm-text", "info"]) {
      expect(contrast(token(state), token("surface"))).toBeGreaterThanOrEqual(4.5);
      expect(contrast(token(state), token("bg"))).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("keeps the alarm fill visible against both surfaces", () => {
    expect(contrast(token("alarm"), token("surface"))).toBeGreaterThanOrEqual(3);
    expect(contrast(token("alarm"), token("bg"))).toBeGreaterThanOrEqual(3);
  });
});
