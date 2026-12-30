'use client'

import { useEffect, useRef, useState, type FormEvent } from 'react'
import type { SmsPanelActions } from '@/features/alerts/action-types'
import type { AlertSettings } from '@/features/alerts/queries'
import { ChannelControls } from './channel-controls'
import { useRefresh } from './use-refresh'

export type SmsPanelProps = {
  settings: AlertSettings['sms']
  available: boolean
  actions: SmsPanelActions
}

type PendingState = 'send' | 'verify' | null

const inputClass =
  'mt-1 block min-h-11 w-full rounded-[2px] border border-line bg-surface px-3 text-base text-ink transition-colors placeholder:text-muted focus:border-cobalt'
const primaryButtonClass =
  'inline-flex min-h-11 touch-manipulation items-center justify-center gap-2 rounded-[2px] bg-cobalt px-4 text-sm font-semibold text-surface transition-colors hover:bg-ink disabled:cursor-not-allowed disabled:opacity-70'
const secondaryButtonClass =
  'inline-flex min-h-11 touch-manipulation items-center justify-center rounded-[2px] border border-line bg-surface px-4 text-sm font-semibold text-ink transition-colors hover:border-ink disabled:cursor-not-allowed disabled:opacity-70'

function Spinner() {
  return (
    <span
      aria-hidden="true"
      className="inline-block size-4 animate-spin rounded-full border-2 border-current border-t-transparent"
    />
  )
}

export function SmsPanel({ settings, available, actions }: SmsPanelProps) {
  const refresh = useRefresh()
  const [verified, setVerified] = useState(settings.verified)
  const [last4, setLast4] = useState(settings.last4)
  const [enabled, setEnabled] = useState(settings.enabled)
  const [syncedSettings, setSyncedSettings] = useState({
    verified: settings.verified,
    last4: settings.last4,
    enabled: settings.enabled,
  })
  const [editing, setEditing] = useState(false)
  const [phone, setPhone] = useState('')
  const [code, setCode] = useState('')
  const [codeSentLast4, setCodeSentLast4] = useState<string | null>(null)
  const [pending, setPending] = useState<PendingState>(null)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)
  const pendingFocusRef = useRef<'phone' | 'code' | null>(null)
  const phoneRef = useRef<HTMLInputElement>(null)
  const codeRef = useRef<HTMLInputElement>(null)

  if (
    syncedSettings.verified !== settings.verified ||
    syncedSettings.last4 !== settings.last4 ||
    syncedSettings.enabled !== settings.enabled
  ) {
    setSyncedSettings({
      verified: settings.verified,
      last4: settings.last4,
      enabled: settings.enabled,
    })
    setVerified(settings.verified)
    setLast4(settings.last4)
    setEnabled(settings.enabled)
  }

  useEffect(() => {
    const target = pendingFocusRef.current
    if (!target) return
    pendingFocusRef.current = null
    if (target === 'code') {
      codeRef.current?.focus()
    } else {
      phoneRef.current?.focus()
    }
  })

  async function handleSendCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return
    setPending('send')
    setError(null)
    setSuccess(null)
    try {
      const result = await actions.sendCode({ phone })
      if (result.ok) {
        setCodeSentLast4(result.data.last4)
        setCode('')
        setSuccess(`Code sent to the number ending in ${result.data.last4}. It expires in 10 minutes.`)
        pendingFocusRef.current = 'code'
      } else {
        setError(result.error.message)
        pendingFocusRef.current = 'phone'
      }
    } catch {
      setError('We could not send the text. Try again in a moment.')
      pendingFocusRef.current = 'phone'
    } finally {
      setPending(null)
    }
  }

  async function handleVerifyCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return
    setPending('verify')
    setError(null)
    setSuccess(null)
    try {
      const result = await actions.verifyCode({ code })
      if (result.ok) {
        setVerified(true)
        setLast4(result.data.last4)
        setEditing(false)
        setCodeSentLast4(null)
        setCode('')
        setSuccess('Phone verified.')
        refresh()
      } else {
        setError(result.error.message)
        if (
          result.error.code === 'expired_code' ||
          result.error.code === 'too_many_attempts' ||
          result.error.code === 'invalid_code' && codeSentLast4 === null
        ) {
          setCodeSentLast4(null)
          setCode('')
          pendingFocusRef.current = 'phone'
        } else {
          pendingFocusRef.current = 'code'
        }
      }
    } catch {
      setError('We could not verify the code. Try again in a moment.')
      pendingFocusRef.current = 'code'
    } finally {
      setPending(null)
    }
  }

  function showForms() {
    setEditing(true)
    setCodeSentLast4(null)
    setCode('')
    setError(null)
    setSuccess(null)
  }

  const showPhoneForm = !verified || editing
  const showCodeForm = showPhoneForm && codeSentLast4 !== null

  return (
    <section
      aria-labelledby="sms-heading"
      className="grid gap-6 border-t border-line p-6 min-[760px]:grid-cols-[220px_minmax(0,1fr)] min-[760px]:gap-8 min-[900px]:p-8"
    >
      <div>
        <h2 id="sms-heading" className="font-display text-xl leading-[1.25] font-semibold">
          SMS
        </h2>
        <p className="mt-2 text-sm leading-[1.55] text-muted">
          A text message to your phone. Message and data rates may apply. Availability depends on
          your country and carrier.
        </p>
      </div>

      <div className="min-w-0">
        <div
          id="sms-feedback"
          role="status"
          aria-live="polite"
          className={`text-sm ${error ? 'text-short' : 'text-muted'}`}
        >
          {error ?? success ?? ''}
        </div>

        {!available ? (
          <div className="mt-3">
            <p className="flex items-center gap-2 text-sm font-semibold">
              <span aria-hidden="true" className="text-muted">
                —
              </span>
              Not Available
            </p>
            <p className="mt-2 text-sm leading-[1.55] text-muted">
              SMS is not set up yet. Use Telegram for now.
            </p>
          </div>
        ) : (
          <div className="mt-3">
            {verified ? (
              <div>
                <p className="flex items-center gap-2 text-sm font-semibold">
                  <span aria-hidden="true" className="text-long">
                    ✓
                  </span>
                  Phone ending in {last4}
                </p>
                {!editing ? (
                  <div className="mt-4 flex flex-wrap items-center gap-3">
                    <ChannelControls
                      channel="sms"
                      enabled={enabled}
                      onLabel="Turn SMS Alerts On"
                      offLabel="Turn SMS Alerts Off"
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
                      onClick={showForms}
                      className={secondaryButtonClass}
                    >
                      Change Number
                    </button>
                  </div>
                ) : null}
              </div>
            ) : null}

            {showPhoneForm ? (
              <form onSubmit={handleSendCode} className="mt-4 max-w-md" noValidate>
                <label htmlFor="sms-phone" className="text-sm font-medium">
                  Phone Number
                </label>
                <input
                  ref={phoneRef}
                  id="sms-phone"
                  name="phone"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  placeholder="+1 415 555 0123"
                  value={phone}
                  onChange={(event) => setPhone(event.target.value)}
                  aria-describedby={
                    error && !showCodeForm ? 'sms-phone-help sms-feedback' : 'sms-phone-help'
                  }
                  className={inputClass}
                />
                <p id="sms-phone-help" className="mt-1 text-xs text-muted">
                  Use the country code. Example: +44 7700 900123.
                </p>
                <button
                  type="submit"
                  disabled={pending === 'send'}
                  aria-busy={pending === 'send' || undefined}
                  className={`${primaryButtonClass} mt-3`}
                >
                  {pending === 'send' ? (
                    <>
                      <Spinner />
                      Sending Code…
                    </>
                  ) : (
                    'Send Code'
                  )}
                </button>
              </form>
            ) : null}

            {showCodeForm ? (
              <form onSubmit={handleVerifyCode} className="mt-5 max-w-md" noValidate>
                <label htmlFor="sms-code" className="text-sm font-medium">
                  6-Digit Code
                </label>
                <input
                  ref={codeRef}
                  id="sms-code"
                  name="code"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  spellCheck={false}
                  maxLength={6}
                  value={code}
                  onChange={(event) => setCode(event.target.value)}
                  aria-describedby={error ? 'sms-feedback' : undefined}
                  className={inputClass}
                />
                <button
                  type="submit"
                  disabled={pending === 'verify'}
                  aria-busy={pending === 'verify' || undefined}
                  className={`${primaryButtonClass} mt-3`}
                >
                  {pending === 'verify' ? (
                    <>
                      <Spinner />
                      Verifying…
                    </>
                  ) : (
                    'Verify Phone'
                  )}
                </button>
              </form>
            ) : null}
          </div>
        )}
      </div>
    </section>
  )
}
