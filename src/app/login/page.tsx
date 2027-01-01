import type { Metadata } from 'next'
import Link from 'next/link'
import { AuthShell } from '@/components/auth-shell'
import { LoginForm } from './login-form'

export const metadata: Metadata = {
  title: 'Sign In',
  robots: { index: false, follow: false },
}

type LoginPageProps = {
  searchParams: Promise<{ error?: string | string[]; next?: string | string[] }>
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const { error, next } = await searchParams
  const initialError =
    error === 'link'
      ? 'That link is invalid or has expired. Sign in with your password, or request a new one.'
      : ''

  return (
    <AuthShell title="Sign in">
      <LoginForm
        initialError={initialError}
        next={typeof next === 'string' ? next : undefined}
      />
      <p className="mt-4 text-sm leading-[1.4] text-muted">
        Forgot your password?{' '}
        <Link
          href="/forgot-password"
          className="font-semibold text-cobalt underline underline-offset-4 transition-colors hover:text-ink"
        >
          Reset it
        </Link>
      </p>
      <p className="mt-2 text-sm leading-[1.4] text-muted">
        No account yet?{' '}
        <Link
          href="/signup"
          className="font-semibold text-cobalt underline underline-offset-4 transition-colors hover:text-ink"
        >
          Create an account
        </Link>
      </p>
    </AuthShell>
  )
}
