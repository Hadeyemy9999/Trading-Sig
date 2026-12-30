'use client'

import { useActionState, useEffect, useRef, useState } from 'react'
import { FormMessage } from '@/components/form-message'
import { SubmitButton } from '@/components/submit-button'
import { sendMagicLink } from './actions'
import type { LoginFormState } from './state'

const initialState: LoginFormState = { status: 'idle', message: '' }

export function LoginForm({ initialError = '' }: { initialError?: string }) {
  const [round, setRound] = useState(0)

  return (
    <LoginFormRound
      key={round}
      initialError={round === 0 ? initialError : ''}
      onStartOver={() => setRound((value) => value + 1)}
    />
  )
}

function LoginFormRound({
  initialError,
  onStartOver,
}: {
  initialError: string
  onStartOver: () => void
}) {
  const [email, setEmail] = useState('')
  const [state, formAction] = useActionState(sendMagicLink, initialState)
  const statusRef = useRef<HTMLDivElement>(null)
  const errorRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (state.status === 'sent') statusRef.current?.focus()
    else if (state.status === 'error') errorRef.current?.focus()
  }, [state])

  if (state.status === 'sent') {
    return (
      <div
        ref={statusRef}
        tabIndex={-1}
        role="status"
        aria-live="polite"
        className="rounded-[4px] border border-line bg-surface p-5"
      >
        <p className="font-display text-2xl leading-[1.25] font-semibold tracking-[-0.02em]">
          {state.message}
        </p>
        <p className="mt-2 text-base leading-[1.55] text-muted">
          If that address can receive mail, a sign-in link is on its way. It works once and expires
          after one hour.
        </p>
        <button
          type="button"
          onClick={onStartOver}
          className="mt-4 inline-flex min-h-11 items-center text-sm font-semibold text-cobalt underline underline-offset-4 transition-colors hover:text-ink"
        >
          Use a different email
        </button>
      </div>
    )
  }

  const isFieldError = state.status === 'error'
  const describedBy = isFieldError ? 'login-email-error' : initialError ? 'login-link-error' : undefined

  return (
    <form action={formAction} className="space-y-4">
      <div className="space-y-2">
        <label htmlFor="login-email" className="block text-sm font-medium text-ink">
          Email
        </label>
        <input
          id="login-email"
          name="email"
          type="email"
          autoComplete="email"
          spellCheck={false}
          required
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          aria-invalid={isFieldError || undefined}
          aria-describedby={describedBy}
          placeholder="you@example.com"
          className="min-h-11 w-full rounded-[2px] border border-line bg-surface px-3 py-2 text-base text-ink placeholder:text-muted/70"
        />
        {isFieldError ? (
          <FormMessage
            ref={errorRef}
            tone="error"
            id="login-email-error"
            tabIndex={-1}
            className="text-sm leading-[1.4] text-short"
          >
            {state.message}
          </FormMessage>
        ) : initialError ? (
          <FormMessage
            tone="error"
            id="login-link-error"
            className="text-sm leading-[1.4] text-short"
          >
            {initialError}
          </FormMessage>
        ) : null}
      </div>
      <SubmitButton
        pendingLabel="Sending Link…"
        className="w-full bg-cobalt px-4 py-2 text-surface hover:bg-ink"
      >
        Send Sign-In Link
      </SubmitButton>
      <p className="text-sm leading-[1.4] text-muted">
        No password. The link opens Bellwether once and expires after one hour.
      </p>
    </form>
  )
}
