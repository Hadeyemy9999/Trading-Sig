import { isScanDue } from '@/lib/time'
import { logEvent } from '@/lib/log'

export { isScanDue }

export function nextTickDelay(now: Date): number {
  const target = new Date(now.getTime())
  target.setUTCSeconds(5, 0)
  if (target.getTime() <= now.getTime()) {
    target.setUTCMinutes(target.getUTCMinutes() + 1)
  }
  return target.getTime() - now.getTime()
}

export type TickDeps = {
  scan: () => Promise<unknown>
  dispatch: () => Promise<unknown>
  now: Date
}

export async function runTick({ scan, dispatch, now }: TickDeps): Promise<void> {
  if (isScanDue(now)) {
    try {
      await scan()
    } catch {
      logEvent('error', 'scan_tick_failed', { code: 'scan_failed' })
    }
  }

  try {
    await dispatch()
  } catch {
    logEvent('error', 'dispatch_tick_failed', { code: 'dispatch_failed' })
  }
}
