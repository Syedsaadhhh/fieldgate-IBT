export interface VerifyResult {
  ok: boolean;
  records: number;
  brokenSeq: number | null;
  head: string;
  reason: string;
}

const GENESIS = "0".repeat(64);

function hex(buffer: ArrayBuffer): string {
  return Array.from(new Uint8Array(buffer))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

async function sha256(text: string): Promise<string> {
  const bytes = new TextEncoder().encode(text);
  return hex(await crypto.subtle.digest("SHA-256", bytes));
}

/**
 * Verifies the exact bytes the C logger hashed: the canonical JSON prefix of
 * each line plus the previous record's hash. No re-serialisation, so browser
 * verification agrees with fglog on the recorded file.
 */
export async function verifyChain(lines: string[]): Promise<VerifyResult> {
  let prev = GENESIS;
  let records = 0;

  for (const raw of lines) {
    const line = raw.replace(/\r$/, "");
    if (!line.trim()) continue;
    const cut = line.indexOf(',"prev_hash":"');
    if (cut < 0) {
      return {
        ok: false,
        records,
        brokenSeq: records + 1,
        head: prev,
        reason: "record has no hash envelope",
      };
    }
    const canonical = line.slice(0, cut);
    const match = line.slice(cut).match(/^,"prev_hash":"([0-9a-f]{64})","hash":"([0-9a-f]{64})"\}$/);
    if (!match) {
      return {
        ok: false,
        records,
        brokenSeq: records + 1,
        head: prev,
        reason: "record hash envelope is malformed",
      };
    }
    const [, recordedPrev, recordedHash] = match;
    const seqMatch = canonical.match(/^\{"seq":(\d+),/);
    if (!seqMatch) {
      return {
        ok: false,
        records,
        brokenSeq: records + 1,
        head: prev,
        reason: "record has no sequence",
      };
    }
    const seq = Number(seqMatch[1]);
    if (seq !== records + 1) {
      return {
        ok: false,
        records,
        brokenSeq: records + 1,
        head: prev,
        reason: `expected sequence ${records + 1}, found ${seq}`,
      };
    }
    if (recordedPrev !== prev) {
      return {
        ok: false,
        records,
        brokenSeq: seq,
        head: prev,
        reason: "previous-hash link is broken",
      };
    }
    const computed = await sha256(prev + canonical);
    if (computed !== recordedHash) {
      return {
        ok: false,
        records,
        brokenSeq: seq,
        head: prev,
        reason: "record content does not match its hash",
      };
    }
    prev = recordedHash;
    records += 1;
  }

  return {
    ok: true,
    records,
    brokenSeq: null,
    head: prev,
    reason: "every record links to the one before it",
  };
}

/** Flip a byte inside a middle record, exactly like an export edit would. */
export function tamper(lines: string[]): { lines: string[]; seq: number } {
  const copy = [...lines];
  const index = Math.max(1, Math.floor(copy.length / 2) - 1);
  const line = copy[index];
  const seq = Number(line.match(/"seq":(\d+)/)?.[1] ?? 0);
  if (line.includes('"state_to":"SAFE_STOP"')) {
    copy[index] = line.replace('"state_to":"SAFE_STOP"', '"state_to":"ACTIVE"');
  } else if (line.includes('"state_to":"ACTIVE"')) {
    copy[index] = line.replace('"state_to":"ACTIVE"', '"state_to":"ARMED"');
  } else {
    copy[index] = line.replace(/"t_ms":(\d+)/, (_m, t: string) => `"t_ms":${Number(t) + 7}`);
  }
  return { lines: copy, seq };
}
