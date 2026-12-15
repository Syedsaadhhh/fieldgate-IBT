import type { Recording, RecordingIndexEntry } from "./recording";
import { parseRecording } from "./recording";
import { withBase } from "./base";

export async function fetchIndex(): Promise<RecordingIndexEntry[]> {
  const response = await fetch(withBase("/recordings/index.json"), { cache: "no-store" });
  if (!response.ok) throw new Error("recording index unavailable");
  const data = (await response.json()) as { recordings: RecordingIndexEntry[] };
  return data.recordings;
}

export async function fetchRecording(entry: RecordingIndexEntry): Promise<Recording> {
  const response = await fetch(withBase(`/recordings/${entry.file}`), { cache: "no-store" });
  if (!response.ok) throw new Error(`recording ${entry.file} unavailable`);
  return parseRecording(await response.text());
}

export function preferredRecording(
  entries: RecordingIndexEntry[],
  scenario: string,
): RecordingIndexEntry | undefined {
  return (
    entries.find((entry) => entry.id === scenario && entry.source === "qnx") ??
    entries.find((entry) => entry.id === scenario)
  );
}

export const REPLAY_BUILD = import.meta.env.VITE_DATA_MODE === "replay";

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });
  if (!response.ok) {
    const text = await response.text();
    throw new Error(text || `${response.status} ${response.statusText}`);
  }
  return (await response.json()) as T;
}

export function streamUrl(): string {
  if (import.meta.env.VITE_BRIDGE_URL) return `${import.meta.env.VITE_BRIDGE_URL}/api/stream`;
  const protocol = location.protocol === "https:" ? "wss:" : "ws:";
  return `${protocol}//${location.hostname}:8787/api/stream`;
}
