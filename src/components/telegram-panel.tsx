'use client'

import { useEffect, useRef, useState } from 'react'
import type { TelegramPanelActions } from '@/features/alerts/action-types'
import type { AlertSettings } from '@/features/alerts/queries'
import { ChannelControls } from './channel-controls'
import { useRefresh } from './use-refresh'

export type TelegramPanelProps = {
  settings: AlertSettings['telegram']
  botUsername: string
  actions: TelegramPanelActions
  navigate?: (url: string) => void
}

function handle(value: string): string {
  return value.startsWith('@') ? value : `@${value}`
}

export function TelegramPanel({ settings, botUsername, actions, navigate }: TelegramPanelProps) {
  const refresh = useRefresh()
  const [connected, setConnected] = useState(settings.connected)
  const [enabled, setEnabled] = useState(settings.enabled)
  const [syncedSettings, setSyncedSettings] = useState({
    connected: settings.connected,
    enabled: settings.enabled,
  })
  const [linkPending, setLinkPending] = useState(false)
  const [linkNote, setLinkNote] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [confirmPending, setConfirmPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const confirmRef = useRef<HTMLParagraphElement>(null)

  if (
    syncedSettings.connected !== settings.connected ||
    syncedSettings.enabled !== settings.enabled
  ) {
    setSyncedSettings({ connected: settings.connected, enabled: settings.enabled })
    setConnected(settings.connected)
    setEnabled(settings.enabled)
  }

  useEffect(() => {
    if (confirming) confirmRef.current?.focus()
  }, [confirming])

  async function handleConnect() {
    if (linkPending) return
    setLinkPending(true)
    setError(null)
    setLinkNote(false)
    try {
      const result = await actions.createLink()
      if (result.ok) {
        setLinkNote(true)
        if (navigate) {
          navigate(result.data.url)
        } else {
          window.location.assign(result.data.url)
        }
      } else {
        setError(result.error.message)
      }
    } catch {
      setError('We could not create the Telegram link. Try again in a moment.')
    } finally {
      setLinkPending(false)
    }
  }

  async function handleDisconnect() {
    if (confirmPending) return
    setConfirmPending(true)
    setError(null)
    try {
      const result = await actions.disconnect()
      if (result.ok) {
        setConnected(false)
        setEnabled(false)
        setConfirming(false)
        setLinkNote(false)
        refresh()
      } else {
        setError(result.error.message)
      }
    } catch {
      setError('We could not disconnect Telegram. Try again.')
    } finally {
      setConfirmPending(false)
    }
  }

  return (
    <section
      aria-labelledby="telegram-heading"
      className="grid gap-6 p-6 min-[760px]:grid-cols-[220px_minmax(0,1fr)] min-[760px]:gap-8 min-[900px]:p-8"
    >
      <div>
        <h2
          id="telegram-heading"
          className="font-display text-xl leading-[1.25] font-semibold"
        >
          Telegram
        </h2>
        <p className="mt-2 text-sm leading-[1.55] text-muted">
          Alerts arrive in a chat with our bot. Free, and usually faster than SMS.
        </p>
      </div>

      <div className="min-w-0">
        <div role="status" aria-live="polite" className="text-sm text-short">
          {error}
        </div>

        {!connected ? (
          <div>
            <p className="flex items-center gap-2 text-sm font-semibold">
              <span aria-hidden="true" className="text-muted">
                —
              </span>
              Not Connected
            </p>
            <button
              type="button"
              onClick={handleConnect}
              disabled={linkPending}
              aria-busy={linkPending || undefined}
              className="mt-4 inline-flex min-h-11 touch-manipulation items-center justify-center gap-2 rounded-[2px] bg-cobalt px-4 text-sm font-semibold text-surface transition-colors hover:bg-ink disabled:cursor-not-allowed disabled:opacity-70"
            >
              {linkPending ? (
                <>
                  <span
                    aria-hidden="true"
                    className="inline-block size-4 animate-spin rounded-full border-2 border-current border-t-transparent"
                  />
                  Connecting…
                </>
              ) : (
                'Connect Telegram'
              )}
            </button>

            {linkNote ? (
              <div className="mt-4 border border-line bg-paper p-4 text-sm leading-[1.55]">
                <p role="status" aria-live="polite">
                  Press Start in Telegram, then return and refresh this page.
                </p>
                <p className="mt-2 text-muted">
                  If nothing happened in Telegram, the link may have expired. Select Connect
                  Telegram again.
                </p>
              </div>
            ) : null}
          </div>
        ) : (
          <div>
            <p className="flex items-center gap-2 text-sm font-semibold">
              <span aria-hidden="true" className="text-long">
                ✓
              </span>
              Connected
            </p>
            <p className="mt-1 text-sm text-muted">{handle(botUsername)}</p>
            {settings.username ? (
              <p className="mt-1 text-sm text-muted">Linked chat: {handle(settings.username)}</p>
            ) : null}

            {confirming ? (
              <div className="mt-4">
                <p ref={confirmRef} tabIndex={-1} className="text-sm font-medium">
                  Disconnect Telegram? Alerts stop until you connect again.
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handleDisconnect}
                    disabled={confirmPending}
                    aria-busy={confirmPending || undefined}
                    className="inline-flex min-h-11 touch-manipulation items-center justify-center gap-2 rounded-[2px] bg-short px-4 text-sm font-semibold text-surface transition-colors hover:bg-ink disabled:cursor-not-allowed disabled:opacity-70"
                  >
                    {confirmPending ? 'Disconnecting…' : 'Disconnect'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setConfirming(false)
                      setError(null)
                    }}
                    disabled={confirmPending}
                    className="inline-flex min-h-11 touch-manipulation items-center justify-center rounded-[2px] border border-line bg-surface px-4 text-sm font-semibold text-ink transition-colors hover:border-ink disabled:cursor-not-allowed disabled:opacity-70"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <div className="mt-4 flex flex-wrap items-center gap-3">
                <ChannelControls
                  channel="telegram"
                  enabled={enabled}
                  onLabel="Turn Telegram Alerts On"
                  offLabel="Turn Telegram Alerts Off"
                  setEnabled={actions.setEnabled}
                  onUpdated={(next) => {
                    setEnabled(next)
                    setError(null)
                    refresh()
                  }}
                  onError={(message) => setError(message)}
                />
                <button
                  type="button"
                  onClick={() => {
                    setConfirming(true)
                    setError(null)
                  }}
                  className="inline-flex min-h-11 touch-manipulation items-center justify-center rounded-[2px] px-2 text-sm font-semibold text-short underline-offset-2 transition-colors hover:underline"
                >
                  Disconnect Telegram
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  )
}
