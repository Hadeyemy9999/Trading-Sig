import type { Metadata } from 'next'
import { AppNav } from '@/components/app-nav'
import { requireUser } from '@/lib/auth'
import { signOut } from './actions'

export const metadata: Metadata = {
  robots: { index: false, follow: false },
}

export default async function AppLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const user = await requireUser()

  return (
    <div className="min-h-dvh bg-paper text-ink min-[900px]:grid min-[900px]:grid-cols-[232px_minmax(0,1fr)]">
      <AppNav email={user.email ?? ''} signOutAction={signOut} />
      <main
        id="main"
        className="min-w-0 px-4 pt-6 pb-16 min-[900px]:px-12 min-[900px]:pt-12 min-[900px]:pb-20"
      >
        <div className="mx-auto w-full max-w-[1120px]">{children}</div>
      </main>
    </div>
  )
}
