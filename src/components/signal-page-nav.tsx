import Link from 'next/link'

export function SignalPageNav({
  nextCursor,
  invalidCursor,
}: {
  nextCursor: number | null
  invalidCursor: boolean
}) {
  return (
    <div className="mt-6 flex flex-col items-start gap-3 text-sm leading-[1.4]">
      {invalidCursor ? (
        <p role="status" className="text-short">
          That page link was not valid, so this is the newest page.
        </p>
      ) : null}
      {nextCursor !== null ? (
        <Link
          href={`/signals?cursor=${nextCursor}`}
          className="inline-flex min-h-11 items-center rounded-[2px] border border-line bg-surface px-4 py-2 text-sm font-semibold text-ink transition-colors hover:border-cobalt hover:text-cobalt"
        >
          Older Signals
        </Link>
      ) : (
        <p className="text-muted">That is the first signal.</p>
      )}
    </div>
  )
}
