export interface CampaignCase {
  id: string;
  name: string;
  expected: string;
  trials: number;
  passed: number;
  p50_ms: number | null;
  p95_ms: number | null;
  min_ms: number | null;
  max_ms: number | null;
  rows: { n?: number; trial?: number; passed: boolean; note: string }[];
}

export interface Campaign {
  generated_at: string;
  label: string;
  repetitions: number;
  commit: string;
  dirty: boolean;
  environment: { os: string; release: string; machine: string; transport: string; target: string };
  upstream: { name: string; target: string; passed: number; total: number; note: string };
  qnx: null | { version: string; upstream_passed: number; upstream_total: number };
  cases: CampaignCase[];
  totals: { trials: number; passed: number };
}

export interface QnxEvidence {
  available: boolean;
  version?: string;
  note?: string;
  upstream_passed?: number;
  upstream_total?: number;
  features?: { name: string; evidence: string; status: "verified" | "not run" }[];
}

import { withBase } from "./base";

export async function fetchJson<T>(path: string): Promise<T | null> {
  try {
    const response = await fetch(withBase(path), { cache: "no-store" });
    if (!response.ok) return null;
    return (await response.json()) as T;
  } catch {
    return null;
  }
}
