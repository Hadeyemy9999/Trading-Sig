import type { ReactNode } from 'react'
import type { ScanRun } from '@/features/signals/queries'
import { formatUtc } from '@/lib/format'
import { nextScanAt } from '@/lib/time'

function StatusLineFrame({ dotClass, children }: { dotClass: string; children: ReactNode }) {
  return (
    <p className="flex items-start gap-2 text-sm leading-[1.4] text-muted">
      <span
        aria-hidden="true"
        className={`mt-1.5 inline-block size-2 shrink-0 rounded-full ${dotClass}`}
      />
      <span>{children}</span>
    </p>
  )
}

export function StatusLine({ scan, now }: { scan: ScanRun | null; now: Date }) {
  const nextCheck = formatUtc(nextScanAt(now), 'time')

  if (!scan) {
    return (
      <StatusLineFrame dotClass="bg-muted">
        No checks recorded yet. The next check is about {nextCheck}.
      </StatusLineFrame>
    )
  }

  const checkedAt = formatUtc(scan.finishedAt, 'time')

  if (scan.status === 'failed') {
    return (
      <StatusLineFrame dotClass="bg-short">
        The {checkedAt} check failed, so it sent no alert. The next check is about {nextCheck}.
      </StatusLineFrame>
    )
  }

  return (
    <StatusLineFrame dotClass="bg-amber">
      Last check {checkedAt}. Succeeded. Next check about {nextCheck}.
    </StatusLineFrame>
  )
}
