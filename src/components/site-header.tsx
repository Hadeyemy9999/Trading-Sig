'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { SubmitButton } from '@/components/submit-button'

const links = [
  { href: '/watch', label: 'Watch' },
  { href: '/strategy', label: 'Strategy' },
  { href: '/signals', label: 'Signals' },
  { href: '/alerts', label: 'Alerts' },
] as const

export function SiteHeader({
  signedIn,
  email,
  signOutAction,
}: {
  signedIn: boolean
  email: string
  signOutAction: (() => Promise<void>) | null
}) {
  const pathname = usePathname()

  return (
    <header className="sticky top-0 z-40 border-b border-ink-soft bg-ink text-surface">
      <div className="mx-auto flex w-full max-w-[1400px] flex-wrap items-center gap-x-6 gap-y-1 px-4 py-2 min-[900px]:px-12">
        <Link
          href={signedIn ? '/watch' : '/login'}
          className="flex min-h-11 items-center font-display text-xl font-semibold tracking-[-0.03em] text-surface transition-colors hover:text-paper/80"
        >
          Bellwether
        </Link>

        {signedIn ? (
          <nav aria-label="Primary" className="min-w-0 flex-1">
            <ul className="flex items-center gap-1 overflow-x-auto">
              {links.map((link) => {
                const active = pathname === link.href || pathname.startsWith(`${link.href}/`)
                return (
                  <li key={link.href}>
                    <Link
                      href={link.href}
                      aria-current={active ? 'page' : undefined}
                      className={`flex min-h-11 items-center border-b-2 px-3 text-sm font-medium whitespace-nowrap transition-colors ${
                        active
                          ? 'border-amber text-surface'
                          : 'border-transparent text-paper/70 hover:text-surface'
                      }`}
                    >
                      {link.label}
                    </Link>
                  </li>
                )
              })}
            </ul>
          </nav>
        ) : (
          <div className="min-w-0 flex-1" />
        )}

        {signedIn && signOutAction ? (
          <div className="flex items-center gap-2">
            <span className="hidden max-w-48 truncate text-xs text-paper/70 min-[640px]:inline" title={email}>
              {email}
            </span>
            <form action={signOutAction}>
              <SubmitButton
                pendingLabel="Signing Out…"
                className="px-2 py-1 text-paper/80 hover:bg-ink-soft hover:text-surface"
              >
                Sign Out
              </SubmitButton>
            </form>
          </div>
        ) : null}
      </div>
    </header>
  )
}
