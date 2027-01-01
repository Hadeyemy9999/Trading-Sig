import type { ReactNode } from 'react'

export function AuthShell({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main
      id="main"
      className="min-h-dvh bg-paper text-ink min-[760px]:grid min-[760px]:grid-cols-[44%_1fr]"
    >
      <section
        aria-labelledby="auth-headline"
        className="flex flex-col bg-ink px-6 py-8 text-surface min-[760px]:min-h-dvh min-[760px]:justify-between min-[760px]:px-12 min-[760px]:py-12"
      >
        <p className="font-display text-xl font-semibold tracking-[-0.03em]">Bellwether</p>
        <div className="mt-8 max-w-md min-[760px]:mt-0">
          <h1
            id="auth-headline"
            className="font-display text-[2rem] leading-[1.05] font-semibold tracking-[-0.03em] text-balance min-[760px]:text-[3rem]"
          >
            The setup reaches you.
          </h1>
          <p className="mt-4 text-base leading-[1.55] text-paper/80">
            Bellwether watches XAU/USD for one fixed setup and sends the signal to Telegram or SMS.
            You decide what to do next.
          </p>
        </div>
        <div aria-hidden="true" className="hidden min-[760px]:block" />
      </section>

      <section
        aria-label={title}
        className="px-4 py-10 min-[760px]:flex min-[760px]:items-center min-[760px]:px-12 min-[760px]:py-16"
      >
        <div className="w-full max-w-md">
          <h2 className="font-display text-2xl leading-[1.25] font-semibold tracking-[-0.02em]">
            {title}
          </h2>
          <div className="mt-6">{children}</div>
        </div>
      </section>
    </main>
  )
}
