import type { Metadata } from 'next'

export const metadata: Metadata = { title: 'Signals' }

export default function SignalsPage() {
  return (
    <h1 className="font-display text-[28px] leading-[1.15] font-semibold tracking-[-0.03em] min-[900px]:text-[34px] min-[900px]:leading-[1.1]">
      Signals
    </h1>
  )
}
