import { afterEach, describe, expect, it, vi } from 'vitest'
import { logEvent } from '@/lib/log'
import { nextTickDelay, runTick } from '@/features/worker/loop'

afterEach(() => {
  vi.restoreAllMocks()
})

describe('nextTickDelay', () => {
  it('waits until five seconds past the next minute', () => {
    expect(nextTickDelay(new Date('2026-12-29T14:16:10.000Z'))).toBe(55_000)
    expect(nextTickDelay(new Date('2026-12-29T14:16:55.000Z'))).toBe(10_000)
  })

  it('moves to the following minute when the tick time is exactly now', () => {
    expect(nextTickDelay(new Date('2026-12-29T14:16:05.000Z'))).toBe(60_000)
  })
})

describe('logEvent', () => {
  it('writes one JSON line with the level, event, and safe fields', () => {
    const infoSpy = vi.spyOn(console, 'info').mockImplementation(() => {})

    logEvent('info', 'scan_finished', { scanStatus: 'succeeded', count: 0 })

    expect(infoSpy).toHaveBeenCalledTimes(1)
    const line = String(infoSpy.mock.calls[0]?.[0])
    expect(line).not.toContain('\n')
    const parsed = JSON.parse(line) as Record<string, unknown>
    expect(parsed).toMatchObject({
      level: 'info',
      event: 'scan_finished',
      scanStatus: 'succeeded',
      count: 0,
    })
    expect(new Date(String(parsed.time)).toISOString()).toBe(parsed.time)
    expect(Object.keys(parsed)).not.toContain('undefined')
  })

  it('writes error events to console.error', () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})

    logEvent('error', 'dispatch_failed', { code: 'unexpected_error' })

    expect(errorSpy).toHaveBeenCalledTimes(1)
    expect(JSON.parse(String(errorSpy.mock.calls[0]?.[0]))).toMatchObject({
      level: 'error',
      event: 'dispatch_failed',
      code: 'unexpected_error',
    })
  })
})

describe('runTick', () => {
  it('runs scan and dispatch on a scan minute, and still dispatches when scan fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const scan = vi.fn(async () => {
      throw new Error('scan failed')
    })
    const dispatch = vi.fn(async () => {})

    await runTick({ scan, dispatch, now: new Date('2026-12-29T14:16:00.000Z') })

    expect(scan).toHaveBeenCalledTimes(1)
    expect(dispatch).toHaveBeenCalledTimes(1)
  })

  it('skips scan when the minute is not due but still dispatches', async () => {
    const scan = vi.fn(async () => {})
    const dispatch = vi.fn(async () => {})

    await runTick({ scan, dispatch, now: new Date('2026-12-29T14:17:00.000Z') })

    expect(scan).not.toHaveBeenCalled()
    expect(dispatch).toHaveBeenCalledTimes(1)
  })

  it('does not throw when dispatch fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const scan = vi.fn(async () => {})
    const dispatch = vi.fn(async () => {
      throw new Error('dispatch failed')
    })

    await expect(
      runTick({ scan, dispatch, now: new Date('2026-12-29T14:17:00.000Z') }),
    ).resolves.toBeUndefined()
    expect(scan).not.toHaveBeenCalled()
    expect(dispatch).toHaveBeenCalledTimes(1)
  })
})
