'use client'

import { useState } from 'react'
import type { ActionResult, SetChannelEnabledInput } from '@/features/alerts/action-types'

type ChannelControlsProps = {
  channel: 'telegram' | 'sms'
  enabled: boolean
  onLabel: string
  offLabel: string
  setEnabled: (input: SetChannelEnabledInput) => Promise<ActionResult<SetChannelEnabledInput>>
  onUpdated: (enabled: boolean) => void
  onError: (message: string) => void
}

export function ChannelControls({
  channel,
  enabled,
  onLabel,
  offLabel,
  setEnabled,
  onUpdated,
  onError,
}: ChannelControlsProps) {
  const [pending, setPending] = useState(false)

  async function handleToggle() {
    if (pending) return
    setPending(true)
    try {
      const result = await setEnabled({ channel, enabled: !enabled })
      if (result.ok) {
        onUpdated(result.data.enabled)
      } else {
        onError(result.error.message)
      }
    } catch {
      onError('We could not update alerts. Try again.')
    } finally {
      setPending(false)
    }
  }

  const label = enabled ? offLabel : onLabel
  const pendingLabel = enabled ? 'Turning Off…' : 'Turning On…'

  return (
    <button
      type="button"
      onClick={handleToggle}
      disabled={pending}
      aria-busy={pending || undefined}
      className="inline-flex min-h-11 touch-manipulation items-center justify-center gap-2 rounded-[2px] bg-cobalt px-4 text-sm font-semibold text-surface transition-colors hover:bg-ink disabled:cursor-not-allowed disabled:opacity-70"
    >
      {pending ? (
        <>
          <span
            aria-hidden="true"
            className="inline-block size-4 animate-spin rounded-full border-2 border-current border-t-transparent"
          />
          {pendingLabel}
        </>
      ) : (
        label
      )}
    </button>
  )
}
