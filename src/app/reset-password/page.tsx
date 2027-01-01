import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { AuthShell } from '@/components/auth-shell'
import { getCurrentUser } from '@/lib/auth'
import { ResetPasswordForm } from './reset-password-form'

export const metadata: Metadata = {
  title: 'Choose New Password',
  robots: { index: false, follow: false },
}

export const dynamic = 'force-dynamic'

export default async function ResetPasswordPage() {
  const user = await getCurrentUser()
  if (!user) redirect('/login?error=link')

  return (
    <AuthShell title="Choose a new password">
      <ResetPasswordForm email={user.email ?? ''} />
    </AuthShell>
  )
}
