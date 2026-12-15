export type StateName = "INIT" | "STANDBY" | "ARMED" | "ACTIVE" | "SAFE_STOP";

export interface Status {
  v: number;
  t_ms: number;
  state: StateName;
  authorized_name: string;
  implement_sa: number;
  cmd_kmh: number;
  setpoint_kmh?: number;
  tractor_kmh: number;
  last_cmd_age_ms: number;
  rejects: number;
  clamps: number;
  safe_stop_reason: string | null;
  netd_alive: boolean;
  log_seq: number;
}

export interface LogRecord {
  seq: number;
  t_ms: number;
  event: string;
  state_from: StateName;
  state_to: StateName;
  detail: string;
  prev_hash: string;
  hash: string;
  raw?: string;
}

export interface RecordingMeta {
  source: "host" | "qnx";
  source_label: string;
  scenario: string;
  target: string;
  qnx_version: string | null;
  commit: string;
  recorded_at: string;
  duration_ms: number;
  tamper_seq?: number | null;
  label: string;
}

export interface StreamMessage {
  type: "status" | "log";
  t: number;
  data: Status | LogRecord;
  raw?: string;
}

export interface Recording {
  meta: RecordingMeta;
  messages: StreamMessage[];
  duration: number;
}

export interface RecordingIndexEntry {
  id: string;
  source: "host" | "qnx";
  file: string;
  recorded_at: string;
  duration_ms: number;
  commit: string;
  tamper_seq?: number | null;
}

export function parseRecording(text: string): Recording {
  const lines = text.split(/\r?\n/).filter((line) => line.trim().length > 0);
  if (!lines.length) throw new Error("empty recording");
  const first = JSON.parse(lines[0]) as { meta?: RecordingMeta };
  if (!first.meta) throw new Error("recording has no meta line");
  const messages: StreamMessage[] = [];
  for (const line of lines.slice(1)) {
    const message = JSON.parse(line) as StreamMessage;
    if (message.type === "status" || message.type === "log") messages.push(message);
  }
  messages.sort((a, b) => a.t - b.t || (a.type === "status" ? -1 : 1));
  const last = messages[messages.length - 1]?.t ?? 0;
  return { meta: first.meta, messages, duration: Math.max(last, first.meta.duration_ms) };
}
