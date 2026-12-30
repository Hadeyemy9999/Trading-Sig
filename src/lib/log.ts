export type LogField = string | number | boolean | null

export function logEvent(
  level: 'info' | 'error',
  event: string,
  fields: Record<string, LogField>,
): void {
  const line = JSON.stringify({ time: new Date().toISOString(), level, event, ...fields })
  if (level === 'error') {
    console.error(line)
  } else {
    console.info(line)
  }
}
