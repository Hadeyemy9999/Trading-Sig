'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { SubmitButton } from '@/components/submit-button'

const links = [
  { href: '/watch', label: 'Watch' },
  { href: '/signals', label: 'Signals' },
  { href: '/alerts', label: 'Alerts' },
] as const

export function AppNav({
  email,
  signOutAction,
}: {
  email: string
  signOutAction: () => Promise<void>
}) {
  const pathname = usePathname()

  return (
    <nav
      aria-label="Primary"
      className="bg-ink text-surface min-[900px]:sticky min-[900px]:top-0 min-[900px]:flex min-[900px]:h-dvh min-[900px]:flex-col"
    >
      <div className="flex items-center justify-between gap-3 px-4 pt-4 min-[900px]:px-6 min-[900px]:pt-8">
        <Link
          href="/watch"
          className="font-display text-xl font-semibold tracking-[-0.03em] text-surface transition-colors hover:text-paper/80"
        >
          Bellwether
        </Link>
        <div className="flex items-center gap-2 min-[900px]:hidden">
          <span className="max-w-32 truncate text-xs text-paper/70" title={email}>
            {email}
          </span>
          <form action={signOutAction}>
            <SubmitButton
              pendingLabel="Signing Out…"
              className="px-2 text-paper/80 hover:bg-ink-soft hover:text-surface"
            >
              Sign Out
            </SubmitButton>
          </form>
        </div>
      </div>

      <ul className="mt-3 flex gap-1 overflow-x-auto px-2 pb-1 min-[900px]:mt-10 min-[900px]:flex-col min-[900px]:gap-1 min-[900px]:px-0 min-[900px]:pb-0">
        {links.map((link) => {
          const active = pathname === link.href || pathname.startsWith(`${link.href}/`)
          return (
            <li key={link.href}>
              <Link
                href={link.href}
                aria-current={active ? 'page' : undefined}
                className={`flex min-h-11 items-center border-l-[3px] px-4 text-sm font-medium whitespace-nowrap transition-colors ${
                  active
                    ? 'border-amber text-surface'
                    : 'border-transparent text-paper/70 hover:bg-ink-soft hover:text-surface'
                }`}
              >
                {link.label}
              </Link>
            </li>
          )
        })}
      </ul>

      <div className="mt-auto hidden px-6 pb-8 min-[900px]:block">
        <div className="flex items-center justify-between gap-3">
          <span className="min-w-0 truncate text-xs text-paper/70" title={email}>
            {email}
          </span>
          <form action={signOutAction}>
            <SubmitButton
              pendingLabel="Signing Out…"
              className="px-2 text-paper/80 hover:bg-ink-soft hover:text-surface"
            >
              Sign Out
            </SubmitButton>
          </form>
        </div>
        <p className="mt-6 text-sm leading-[1.4] text-paper/60">You place every trade.</p>
      </div>
    </nav>
  )
}
