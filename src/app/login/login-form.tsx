'use client'

import { useActionState, useEffect, useRef, useState } from 'react'
import { FormMessage } from '@/components/form-message'
import { SubmitButton } from '@/components/submit-button'
import { signInWithPassword } from './actions'
import type { LoginFormState } from './state'

const initialState: LoginFormState = { status: 'idle', message: '' }

export function LoginForm({
  initialError = '',
  next,
}: {
  initialError?: string
  next?: string
}) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [state, formAction] = useActionState(signInWithPassword, initialState)
  const errorRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (state.status === 'error') errorRef.current?.focus()
  }, [state])

  const errorMessage = state.status === 'error' ? state.message : initialError
  const errorId = state.status === 'error' ? 'login-error' : 'login-link-error'

  return (
    <form action={formAction} className="space-y-4">
      {next ? <input type="hidden" name="next" value={next} /> : null}
      {errorMessage ? (
        <FormMessage
          ref={errorRef}
          tone="error"
          id={errorId}
          tabIndex={-1}
          className="text-sm leading-[1.4] text-short"
        >
          {errorMessage}
        </FormMessage>
      ) : null}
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
          aria-invalid={state.status === 'error' || undefined}
          aria-describedby={errorMessage ? errorId : undefined}
          placeholder="you@example.com"
          className="min-h-11 w-full rounded-[2px] border border-line bg-surface px-3 py-2 text-base text-ink placeholder:text-muted/70"
        />
      </div>
      <div className="space-y-2">
        <label htmlFor="login-password" className="block text-sm font-medium text-ink">
          Password
        </label>
        <input
          id="login-password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          aria-invalid={state.status === 'error' || undefined}
          aria-describedby={errorMessage ? errorId : undefined}
          className="min-h-11 w-full rounded-[2px] border border-line bg-surface px-3 py-2 text-base text-ink"
        />
      </div>
      <SubmitButton
        pendingLabel="Signing In…"
        className="w-full bg-cobalt px-4 py-2 text-surface hover:bg-ink"
      >
        Sign In
      </SubmitButton>
      <p className="text-sm leading-[1.4] text-muted">
        Use the email and password for your Bellwether account.
      </p>
    </form>
  )
}
