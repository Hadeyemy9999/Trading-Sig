import type { Metadata } from 'next'
import { Bricolage_Grotesque, Instrument_Sans } from 'next/font/google'
import { SiteFooter } from '@/components/site-footer'
import { SiteHeader } from '@/components/site-header'
import { getCurrentUser } from '@/lib/auth'
import { signOut } from '@/app/(app)/actions'
import './globals.css'

const bricolage = Bricolage_Grotesque({
  subsets: ['latin'],
  weight: ['600'],
  variable: '--font-bricolage',
  display: 'swap',
})

const instrument = Instrument_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-instrument',
  display: 'swap',
})

export const metadata: Metadata = {
  title: {
    default: 'Bellwether',
    template: '%s | Bellwether',
  },
  description: 'Quiet 1-minute EMA crossover alerts across major pairs.',
}

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const user = await getCurrentUser()

  return (
    <html lang="en" className={`${bricolage.variable} ${instrument.variable}`}>
      <body>
        <a className="skip-link" href="#main">
          Skip to content
        </a>
        <div className="flex min-h-dvh flex-col bg-paper">
          <SiteHeader
            signedIn={Boolean(user)}
            email={user?.email ?? ''}
            signOutAction={user ? signOut : null}
          />
          {children}
          <SiteFooter />
        </div>
      </body>
    </html>
  )
}
