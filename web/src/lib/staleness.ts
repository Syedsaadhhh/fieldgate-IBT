/**
 * Live links are declared STALE when a status frame is late. One constant and
 * one predicate so the rule can be unit-tested instead of living inside an
 * interval callback.
 */
export const STALE_AFTER_MS = 1000;
export const STALE_POLL_MS = 400;

export function isStale(lastStatusAt: number, now: number, threshold = STALE_AFTER_MS): boolean {
  return now - lastStatusAt > threshold;
}
