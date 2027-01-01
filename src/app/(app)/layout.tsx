import type { Metadata } from 'next'
import { requireUser } from '@/lib/auth'

export const metadata: Metadata = {
  robots: { index: false, follow: false },
}

export default async function AppLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  await requireUser()

  return (
    <main
      id="main"
      className="min-w-0 flex-1 px-4 pt-6 pb-16 min-[900px]:px-12 min-[900px]:pt-10 min-[900px]:pb-20"
    >
      <div className="mx-auto w-full max-w-[1120px]">{children}</div>
    </main>
  )
}
