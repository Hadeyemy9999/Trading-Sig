'use client'

import { useActionState, useEffect, useRef, useState } from 'react'
import { FormMessage } from '@/components/form-message'
import { SubmitButton } from '@/components/submit-button'
import { updatePassword } from './actions'
import type { ResetPasswordFormState } from './state'

const initialState: ResetPasswordFormState = { status: 'idle', message: '' }

export function ResetPasswordForm({ email }: { email: string }) {
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [state, formAction] = useActionState(updatePassword, initialState)
  const errorRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (state.status === 'error') errorRef.current?.focus()
  }, [state])

  const isError = state.status === 'error'

  return (
    <form action={formAction} className="space-y-4">
      {isError ? (
        <FormMessage
          ref={errorRef}
          tone="error"
          id="reset-password-error"
          tabIndex={-1}
          className="text-sm leading-[1.4] text-short"
        >
          {state.message}
        </FormMessage>
      ) : null}
      <p className="text-sm leading-[1.4] text-muted">
        Signed in as <span className="font-medium text-ink">{email}</span>
      </p>
      <div className="space-y-2">
        <label htmlFor="reset-password-password" className="block text-sm font-medium text-ink">
          New Password
        </label>
        <input
          id="reset-password-password"
          name="password"
          type="password"
          autoComplete="new-password"
          required
          minLength={8}
          maxLength={72}
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          aria-invalid={isError || undefined}
          aria-describedby={isError ? 'reset-password-error' : undefined}
          className="min-h-11 w-full rounded-[2px] border border-line bg-surface px-3 py-2 text-base text-ink"
        />
        <p className="text-sm leading-[1.4] text-muted">Use 8 to 72 characters.</p>
      </div>
      <div className="space-y-2">
        <label htmlFor="reset-password-confirm" className="block text-sm font-medium text-ink">
          Confirm New Password
        </label>
        <input
          id="reset-password-confirm"
          name="confirmPassword"
          type="password"
          autoComplete="new-password"
          required
          minLength={8}
          maxLength={72}
          value={confirmPassword}
          onChange={(event) => setConfirmPassword(event.target.value)}
          aria-invalid={isError || undefined}
          aria-describedby={isError ? 'reset-password-error' : undefined}
          className="min-h-11 w-full rounded-[2px] border border-line bg-surface px-3 py-2 text-base text-ink"
        />
      </div>
      <SubmitButton
        pendingLabel="Updating Password…"
        className="w-full bg-cobalt px-4 py-2 text-surface hover:bg-ink"
      >
        Update Password
      </SubmitButton>
    </form>
  )
}
