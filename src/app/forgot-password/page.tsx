import type { Metadata } from 'next'
import Link from 'next/link'
import { AuthShell } from '@/components/auth-shell'
import { ForgotPasswordForm } from './forgot-password-form'

export const metadata: Metadata = {
  title: 'Reset Password',
  robots: { index: false, follow: false },
}

export default function ForgotPasswordPage() {
  return (
    <AuthShell title="Reset your password">
      <ForgotPasswordForm />
      <p className="mt-4 text-sm leading-[1.4] text-muted">
        Remembered it?{' '}
        <Link
          href="/login"
          className="font-semibold text-cobalt underline underline-offset-4 transition-colors hover:text-ink"
        >
          Back to sign in
        </Link>
      </p>
    </AuthShell>
  )
}
