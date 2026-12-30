const SCAN_MINUTES = [1, 16, 31, 46] as const

export function isScanDue(now: Date): boolean {
  return now.getUTCMinutes() % 15 === 1
}

export function nextScanAt(now: Date): Date {
  const result = new Date(now)
  result.setUTCSeconds(0, 0)
  const nextMinute = SCAN_MINUTES.find((minute) => minute > now.getUTCMinutes())
  if (nextMinute !== undefined) {
    result.setUTCMinutes(nextMinute)
  } else {
    result.setUTCHours(now.getUTCHours() + 1, SCAN_MINUTES[0], 0, 0)
  }
  return result
}
