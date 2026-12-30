import type { Metadata } from 'next'
import { LoginForm } from './login-form'

export const metadata: Metadata = {
  title: 'Sign In',
  robots: { index: false, follow: false },
}

type LoginPageProps = {
  searchParams: Promise<{ error?: string | string[] }>
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const { error } = await searchParams
  const initialError =
    error === 'link' ? 'That sign-in link is invalid or has expired. Request a new one.' : ''

  return (
    <main
      id="main"
      className="min-h-dvh bg-paper text-ink min-[760px]:grid min-[760px]:grid-cols-[44%_1fr]"
    >
      <section
        aria-labelledby="login-headline"
        className="flex flex-col bg-ink px-6 py-8 text-surface min-[760px]:min-h-dvh min-[760px]:justify-between min-[760px]:px-12 min-[760px]:py-12"
      >
        <p className="font-display text-xl font-semibold tracking-[-0.03em]">Bellwether</p>
        <div className="mt-8 max-w-md min-[760px]:mt-0">
          <h1
            id="login-headline"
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
        aria-label="Sign in"
        className="px-4 py-10 min-[760px]:flex min-[760px]:items-center min-[760px]:px-12 min-[760px]:py-16"
      >
        <div className="w-full max-w-md">
          <h2 className="font-display text-2xl leading-[1.25] font-semibold tracking-[-0.02em]">
            Sign in
          </h2>
          <div className="mt-6">
            <LoginForm initialError={initialError} />
          </div>
        </div>
      </section>
    </main>
  )
}
