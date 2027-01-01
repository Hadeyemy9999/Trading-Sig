'use client'

import Link from 'next/link'
import { useActionState, useEffect, useRef, useState } from 'react'
import { FormMessage } from '@/components/form-message'
import { SubmitButton } from '@/components/submit-button'
import { signUp } from './actions'
import type { SignupFormState } from './state'

const initialState: SignupFormState = { status: 'idle', message: '' }

export function SignupForm() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [state, formAction] = useActionState(signUp, initialState)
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
          Open the link in that email to confirm your address, then sign in with your password.
        </p>
        <Link
          href="/login"
          className="mt-4 inline-flex min-h-11 items-center text-sm font-semibold text-cobalt underline underline-offset-4 transition-colors hover:text-ink"
        >
          Go to sign in
        </Link>
      </div>
    )
  }

  const isError = state.status === 'error'
  const describedBy = isError ? 'signup-error' : undefined

  return (
    <form action={formAction} className="space-y-4">
      {isError ? (
        <FormMessage
          ref={statusRef}
          tone="error"
          id="signup-error"
          tabIndex={-1}
          className="text-sm leading-[1.4] text-short"
        >
          {state.message}
        </FormMessage>
      ) : null}
      <div className="space-y-2">
        <label htmlFor="signup-email" className="block text-sm font-medium text-ink">
          Email
        </label>
        <input
          id="signup-email"
          name="email"
          type="email"
          autoComplete="email"
          spellCheck={false}
          required
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          aria-invalid={isError || undefined}
          aria-describedby={describedBy}
          placeholder="you@example.com"
          className="min-h-11 w-full rounded-[2px] border border-line bg-surface px-3 py-2 text-base text-ink placeholder:text-muted/70"
        />
      </div>
      <div className="space-y-2">
        <label htmlFor="signup-password" className="block text-sm font-medium text-ink">
          Password
        </label>
        <input
          id="signup-password"
          name="password"
          type="password"
          autoComplete="new-password"
          required
          minLength={8}
          maxLength={72}
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          aria-invalid={isError || undefined}
          aria-describedby={describedBy}
          className="min-h-11 w-full rounded-[2px] border border-line bg-surface px-3 py-2 text-base text-ink"
        />
        <p className="text-sm leading-[1.4] text-muted">Use 8 to 72 characters.</p>
      </div>
      <div className="space-y-2">
        <label htmlFor="signup-confirm-password" className="block text-sm font-medium text-ink">
          Confirm Password
        </label>
        <input
          id="signup-confirm-password"
          name="confirmPassword"
          type="password"
          autoComplete="new-password"
          required
          minLength={8}
          maxLength={72}
          value={confirmPassword}
          onChange={(event) => setConfirmPassword(event.target.value)}
          aria-invalid={isError || undefined}
          aria-describedby={describedBy}
          className="min-h-11 w-full rounded-[2px] border border-line bg-surface px-3 py-2 text-base text-ink"
        />
      </div>
      <SubmitButton
        pendingLabel="Creating Account…"
        className="w-full bg-cobalt px-4 py-2 text-surface hover:bg-ink"
      >
        Create Account
      </SubmitButton>
      <p className="text-sm leading-[1.4] text-muted">
        Bellwether sends signals only. It does not place trades.
      </p>
    </form>
  )
}
