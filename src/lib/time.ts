/** The 1-minute strategy scans on every worker tick (once per minute). */
export function isScanDue(now: Date): boolean {
  void now
  return true
}

/** The next worker tick starts at five seconds past the next minute. */
export function nextScanAt(now: Date): Date {
  const result = new Date(now)
  result.setUTCSeconds(5, 0)
  if (result.getTime() <= now.getTime()) {
    result.setUTCMinutes(result.getUTCMinutes() + 1)
  }
  return result
}
