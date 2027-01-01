'use client'

import Link from 'next/link'
import { useActionState, useEffect, useRef, useState } from 'react'
import { FormMessage } from '@/components/form-message'
import { SubmitButton } from '@/components/submit-button'
import { requestPasswordReset } from './actions'
import type { ForgotPasswordFormState } from './state'

const initialState: ForgotPasswordFormState = { status: 'idle', message: '' }

export function ForgotPasswordForm() {
  const [email, setEmail] = useState('')
  const [state, formAction] = useActionState(requestPasswordReset, initialState)
  const statusRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (state.status === 'sent' || state.status === 'error') statusRef.current?.focus()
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
          If an account exists for that email, a reset link is on its way. Open the link to choose a
          new password.
        </p>
        <Link
          href="/login"
          className="mt-4 inline-flex min-h-11 items-center text-sm font-semibold text-cobalt underline underline-offset-4 transition-colors hover:text-ink"
        >
          Back to sign in
        </Link>
      </div>
    )
  }

  const isError = state.status === 'error'

  return (
    <form action={formAction} className="space-y-4">
      {isError ? (
        <FormMessage
          ref={statusRef}
          tone="error"
          id="forgot-password-error"
          tabIndex={-1}
          className="text-sm leading-[1.4] text-short"
        >
          {state.message}
        </FormMessage>
      ) : null}
      <div className="space-y-2">
        <label htmlFor="forgot-password-email" className="block text-sm font-medium text-ink">
          Email
        </label>
        <input
          id="forgot-password-email"
          name="email"
          type="email"
          autoComplete="email"
          spellCheck={false}
          required
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          aria-invalid={isError || undefined}
          aria-describedby={isError ? 'forgot-password-error' : undefined}
          placeholder="you@example.com"
          className="min-h-11 w-full rounded-[2px] border border-line bg-surface px-3 py-2 text-base text-ink placeholder:text-muted/70"
        />
      </div>
      <SubmitButton
        pendingLabel="Sending Link…"
        className="w-full bg-cobalt px-4 py-2 text-surface hover:bg-ink"
      >
        Send Reset Link
      </SubmitButton>
      <p className="text-sm leading-[1.4] text-muted">
        We send a link to your email. Open it to choose a new password.
      </p>
    </form>
  )
}
