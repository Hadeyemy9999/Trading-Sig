import type { Metadata } from 'next'
import Link from 'next/link'
import { AuthShell } from '@/components/auth-shell'
import { SignupForm } from './signup-form'

export const metadata: Metadata = {
  title: 'Create Account',
  robots: { index: false, follow: false },
}

export default function SignupPage() {
  return (
    <AuthShell title="Create account">
      <SignupForm />
      <p className="mt-4 text-sm leading-[1.4] text-muted">
        Already have an account?{' '}
        <Link
          href="/login"
          className="font-semibold text-cobalt underline underline-offset-4 transition-colors hover:text-ink"
        >
          Sign in
        </Link>
      </p>
    </AuthShell>
  )
}
