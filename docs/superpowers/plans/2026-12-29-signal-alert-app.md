# Bellwether Signal Alert App Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a private web app that watches XAU/USD for one fixed 1-hour breakout setup and sends each closed signal to the user's Telegram or verified SMS.

**Architecture:** A Next.js 16 App Router web app reads signals and user settings from Supabase with row-level security. A separate long-running Node worker in the same repository scans the active strategy through a market-data provider on a 15-minute schedule, saves signals, and dispatches Telegram and Twilio messages through a database-backed delivery queue. Supabase Auth handles email magic links. No broker connection exists. The selected provider adapter uses Deriv's public WebSocket. [The options review](../specs/2026-12-29-market-data-options.md) keeps Twelve Data as the documented paid fallback.

**Tech Stack:** Node 24, Next.js 16.5.3 (App Router), React 19.3.1, TypeScript 6.0.3 strict, Tailwind CSS 4.3.5, Zod 4.6.7, decimal.js 10.6.0, Supabase JS 2.121.0, Supabase SSR 0.12.7, Twilio 6.4.1, Vitest 5.1.2, Testing Library 16.3.3, tsx 4.23.18.

**Spec:**

- [Product and technical spec](../specs/2026-12-29-signal-alert-app.md)
- [Visual and interface design](../specs/2026-12-29-signal-alert-app-visual-design.md)

## Global Constraints

- Working name: Bellwether. No profit claims, trade recommendations, or broker connections.
- One instrument (`XAU/USD`), one timeframe (`1h`), one active strategy version: `xauusd-1h-donchian-20-ema50-atr14-v1`. Strategy rules sit behind `StrategyDefinition` and are selected through a registry.
- The worker depends on the `MarketDataProvider` port, not on a vendor SDK. Only the provider adapter maps `XAU/USD` to a provider symbol.
- To change a rule or parameter, add a new strategy version, register it, and switch `ACTIVE_STRATEGY`. Never edit a released version in place.
- Node `>=24`. Use npm and commit `package-lock.json`. Pin the versions listed under Tech Stack.
- Use the App Router only. Server Components by default; add `'use client'` only to the smallest interactive component.
- All secrets are server environment variables. No `NEXT_PUBLIC_` secret exists. The service-role client imports `server-only` and is never imported by a client component.
- Every page under `(app)` and every user action calls `requireUser()`. User IDs come only from the session.
- Every public table has RLS enabled. Browser access is read-only except `alert_preferences` updates on the user's own row.
- Prices are stored and calculated as decimals, rounded half-up to 5 places. UI prices show 2 places with `en-US` grouping. All times are UTC and formatted with `en-GB` day-month-year.
- Alert messages are plain text. Do not set Telegram `parse_mode`.
- Logs never contain phone numbers, phone ciphertext, OTP codes, link tokens, message bodies, API keys, or bot tokens.
- TDD for every behavioural task: write the failing test, see it fail, implement, see it pass, commit. Do not commit `.env` files.
- The worker is a long-running process, not a Next.js route. Vercel Cron is not used.

## Review Focus

These failure modes are implied by the spec but are not visible from the happy path. Each one has a test in the task that owns the code.

1. **Malformed, duplicate, out-of-order, forming, or stale market data.** A bar that has not closed yet or a duplicate bar must never produce a signal. The adapter filters, dedupes, and sorts; Task 3 tests forming, duplicate, unordered, and invalid responses.
2. **A crash or repeated tick between saving a signal and creating deliveries.** A user must not lose an alert because the worker died after the signal insert, and must not get a duplicate delivery row. Enqueue runs for an existing signal and uses a unique key; Tasks 6 and 12 test repeated enqueue and duplicate saves.
3. **Duplicate, late, or out-of-order provider callbacks and normal retries.** A repeated callback or a late `sent` event must not re-send an alert or move `delivered` back to `sent`. Task 11 tests callback dedupe and state guards, Task 12 tests retry classification, and Task 8 renders each delivery state as text.
4. **Disabling a channel or replacing a destination after a delivery is queued.** The alert must not go to a disabled channel or an old phone number. The dispatcher rechecks settings and loads the current destination at send time; Task 12 tests disabled and unavailable channels, and Tasks 6 and 13 test phone replacement.
5. **Expired, reused, or misdirected link tokens and codes, plus forged webhooks.** A token must work once for the right chat, an OTP must expire and cap attempts, and a bad webhook secret or Twilio signature must be rejected. Tasks 6, 10, and 11 test these cases.
6. **A strategy tweak silently changing old signals or staying tied to one rule function.** A variant must have its own version, and the worker must resolve the active definition through the registry rather than importing Donchian code. Task 2 tests versioned registration and a config-built variant; Task 12 scans through the injected `StrategyDefinition`.

---

## File Map

```text
.env.example
.gitignore
README.md
next.config.ts
package.json
postcss.config.mjs
tsconfig.json
vitest.config.ts
vitest.setup.ts
src/
  proxy.ts
  app/
    layout.tsx
    globals.css
    robots.ts
    page.tsx
    login/page.tsx
    login/actions.ts
    login/login-form.tsx
    auth/callback/route.ts
    (app)/layout.tsx
    (app)/watch/page.tsx
    (app)/signals/page.tsx
    (app)/alerts/page.tsx
    api/health/route.ts
    api/ready/route.ts
    api/webhooks/telegram/route.ts
    api/webhooks/twilio/status/route.ts
  components/
    app-nav.tsx
    signal-ticket.tsx
    dispatch-panel.tsx
    delivery-status-list.tsx
    status-line.tsx
    signal-table.tsx
    signal-page-nav.tsx
    telegram-panel.tsx
    sms-panel.tsx
    channel-controls.tsx
    submit-button.tsx
    form-message.tsx
  features/
    signals/
      types.ts
      indicators.ts
      registry.ts
      strategies/
        donchian-ema-breakout.ts
      format.ts
      pagination.ts
      queries.ts
    market/
      provider.ts
      deriv.ts
    alerts/
      action-types.ts
      providers.ts
      messages.ts
      telegram.ts
      sms.ts
      queries.ts
      actions.ts
    worker/
      scan.ts
      dispatch.ts
      loop.ts
      supabase-store.ts
      main.ts
  lib/
    env.ts
    crypto.ts
    format.ts
    time.ts
    log.ts
    supabase/
      server.ts
      admin.ts
      proxy.ts
  test/
    setup.ts
    fixtures.ts
supabase/
  config.toml
  migrations/202612290001_initial_schema.sql
  tests/rls_test.sql
tests/
  unit/
  routes/
```

Files that change together live together: strategy rules and their types in `features/signals`, delivery behaviour in `features/alerts` and `features/worker`, and route handlers beside their pages.

---

### Task 1: Project Foundation, Formatting, and Design Tokens

**Files:**

- Create: `package.json`, `tsconfig.json`, `next.config.ts`, `postcss.config.mjs`, `vitest.config.ts`, `vitest.setup.ts`, `.gitignore`, `.env.example`
- Create: `src/app/layout.tsx`, `src/app/page.tsx`, `src/app/globals.css`
- Create: `src/lib/format.ts`, `src/lib/time.ts`, `src/test/setup.ts`
- Test: `tests/unit/format.test.ts`, `tests/unit/time.test.ts`

**Interfaces:**

- Consumes: nothing.
- Produces:
  - `formatPrice(value: Decimal.Value): string` returns `en-US` with 2 decimals, for example `2,341.20`.
  - `formatUtc(date: Date, style?: 'time' | 'datetime'): string` returns `14:00 UTC` or `29 Dec 2026, 14:00 UTC`.
  - `formatDirection(direction: 'long' | 'short'): 'Long' | 'Short'`.
  - `nextScanAt(now: Date): Date` returns the next UTC time whose minute is 1, 16, 31, or 46 and is strictly after `now`.
  - `isScanDue(now: Date): boolean` is true only when `now.getUTCMinutes() % 15 === 1`.
  - npm scripts: `dev`, `build`, `start`, `lint`, `typecheck`, `test`, `test:watch`, `worker`.
  - Design tokens in `globals.css`: `ink`, `ink-soft`, `paper`, `surface`, `cobalt`, `amber`, `long`, `short`, `muted`, `line`; font variables `--font-display` and `--font-body`.

- [ ] **Step 1: Scaffold the pinned project**

Create `package.json` with the exact dependencies in the Tech Stack plus `@tailwindcss/postcss@4.3.5`, `@types/node`, `@types/react`, `@types/react-dom`, `@vitejs/plugin-react@6.4.0`, `jsdom@31.3.0`, `@testing-library/react@16.3.3`, `@testing-library/user-event@14.6.15`, `@testing-library/jest-dom@8.0.0`, `eslint@10.17.0`, `eslint-config-next@16.5.3`, `supabase@3.8.0`, and `server-only@0.0.1`. Run `npm install` and commit the lockfile.

Configure `tsconfig.json` with `"strict": true`, `"noUncheckedIndexedAccess": true`, `"paths": { "@/*": ["./src/*"] }`, and the Next.js plugin. Configure `vitest.config.ts` with the React plugin, `environment: 'jsdom'`, `setupFiles: ['./vitest.setup.ts']`, and the `@` alias to `src`. `vitest.setup.ts` imports `@testing-library/jest-dom/vitest`. `src/test/setup.ts` can stay empty until a later task needs a shared helper.

Create `.gitignore` for `node_modules`, `.next`, `.env*` except `.env.example`, `coverage`, and `supabase/.temp`. Create `.env.example` with blank keys for every variable in section 11.1 of the spec.

- [ ] **Step 2: Write the failing formatting and time tests**

`tests/unit/format.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { formatDirection, formatPrice, formatUtc } from '@/lib/format'

describe('formatPrice', () => {
  it('groups thousands and always shows two decimals', () => {
    expect(formatPrice('2341.2')).toBe('2,341.20')
    expect(formatPrice('98.892857')).toBe('98.89')
    expect(formatPrice(0)).toBe('0.00')
  })
})

describe('formatDirection', () => {
  it('uses title case words', () => {
    expect(formatDirection('long')).toBe('Long')
    expect(formatDirection('short')).toBe('Short')
  })
})

describe('formatUtc', () => {
  const date = new Date('2026-12-29T14:00:00.000Z')

  it('formats a UTC clock time', () => {
    expect(formatUtc(date, 'time')).toBe('14:00 UTC')
  })

  it('formats a UTC date and time', () => {
    expect(formatUtc(date, 'datetime')).toBe('29 Dec 2026, 14:00 UTC')
  })
})
```

`tests/unit/time.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { isScanDue, nextScanAt } from '@/lib/time'

describe('isScanDue', () => {
  it.each(['2026-12-29T14:01:00Z', '2026-12-29T14:16:00Z', '2026-12-29T14:31:00Z', '2026-12-29T14:46:00Z'])(
    'is true at %s',
    (iso) => expect(isScanDue(new Date(iso))).toBe(true),
  )

  it.each(['2026-12-29T14:00:00Z', '2026-12-29T14:15:00Z', '2026-12-29T14:17:00Z'])('is false at %s', (iso) => {
    expect(isScanDue(new Date(iso))).toBe(false)
  })
})

describe('nextScanAt', () => {
  it('finds the next quarter-hour check', () => {
    expect(nextScanAt(new Date('2026-12-29T14:07:00Z')).toISOString()).toBe('2026-12-29T14:16:00.000Z')
  })

  it('moves forward when now is exactly a scan minute', () => {
    expect(nextScanAt(new Date('2026-12-29T14:16:00Z')).toISOString()).toBe('2026-12-29T14:31:00.000Z')
  })

  it('wraps over midnight and month end', () => {
    expect(nextScanAt(new Date('2026-12-31T23:59:00Z')).toISOString()).toBe('2027-01-01T00:01:00.000Z')
  })
})
```

- [ ] **Step 3: Run the tests and see them fail**

Run: `npm test -- tests/unit/format.test.ts tests/unit/time.test.ts`
Expected: FAIL because `@/lib/format` and `@/lib/time` do not exist.

- [ ] **Step 4: Create the app shell, tokens, and helpers**

Create `src/lib/format.ts` with the three formatters from Interfaces. Use `Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })` and `Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })`. Append `' UTC'` instead of relying on the runtime's time-zone name.

Create `src/lib/time.ts`:

```ts
const SCAN_MINUTES = [1, 16, 31, 46] as const

export function isScanDue(now: Date): boolean {
  return now.getUTCMinutes() % 15 === 1
}

export function nextScanAt(now: Date): Date {
  const result = new Date(now)
  result.setUTCSeconds(0, 0)
  const nextMinute = SCAN_MINUTES.find((minute) => minute > now.getUTCMinutes())
  if (nextMinute !== undefined) {
    result.setUTCMinutes(nextMinute)
  } else {
    result.setUTCHours(now.getUTCHours() + 1, SCAN_MINUTES[0], 0, 0)
  }
  return result
}
```

This returns a time strictly after `now`: at 14:16:00 it returns 14:31, and at 23:59 it returns 00:01 the next day. Do not use local-time getters anywhere.

Create `src/app/globals.css` with `@import "tailwindcss";`, an `@theme` block that maps the tokens in the visual spec to Tailwind color and font variables, base styles for `body` (`paper` background, `ink` text, Instrument Sans), and one reduced-motion block that removes smooth scrolling, transitions, and animations. Create `src/app/layout.tsx` with `Bricolage_Grotesque` and `Instrument_Sans` from `next/font/google`, `lang="en"`, a skip link to `#main`, and metadata title template `%s | Bellwether`. Create a temporary `src/app/page.tsx` that renders an empty `<main id="main">` placeholder; Task 7 replaces it with the redirect. Add `next.config.ts` with no custom settings yet. Add `postcss.config.mjs` using `@tailwindcss/postcss`.

- [ ] **Step 5: Run the tests and see them pass**

Run: `npm test -- tests/unit/format.test.ts tests/unit/time.test.ts`
Expected: PASS. Then run `npm run build`.
Expected: build completes with the placeholder page and no type errors.

- [ ] **Step 6: Commit**

```bash
git add package.json package-lock.json tsconfig.json next.config.ts postcss.config.mjs vitest.config.ts vitest.setup.ts .gitignore .env.example src/app src/lib src/test tests/unit
git commit -m "add project foundation, design tokens, and format helpers"
```

---

### Task 2: Modular Strategy Engine

**Files:**

- Create: `src/features/signals/types.ts`, `src/features/signals/indicators.ts`, `src/features/signals/strategies/donchian-ema-breakout.ts`, `src/features/signals/registry.ts`
- Test: `tests/unit/strategy.test.ts`, `tests/unit/fixtures/bars.ts`

**Interfaces:**

- Consumes: nothing.
- Produces:
  - `Bar = { openTime: Date; open: string; high: string; low: string; close: string }`.
  - `SignalDirection = 'long' | 'short'`.
  - `StrategyCandidate = { instrument: string; timeframe: '1h'; strategyVersion: string; barOpenTime: Date; direction: SignalDirection; entryPrice: string; stopPrice: string; targetPrice: string; atr: string }`.
  - `StrategyDefinition = { version: string; instrument: string; timeframe: '1h'; minBars: number; evaluate(bars: Bar[]): StrategyCandidate | null }`.
  - `Signal = StrategyCandidate & { id: string; seq: number; createdAt: Date }`.
  - `emaOnClose(bars: Bar[], period: number): Decimal | null` returns the final EMA or `null` when there are fewer than `period` bars.
  - `donchianChannel(bars: Bar[], period: number, fromEnd: number): { upper: Decimal; lower: Decimal } | null` takes the last `period` bars that end `fromEnd` bars before the end of the input. `fromEnd = 1` is the channel before the current bar; `fromEnd = 2` is the channel before the previous bar.
  - `wilderAtr(bars: Bar[], period: number): Decimal | null` returns the final Wilder ATR or `null` when there are fewer than `period + 1` bars.
  - `DonchianEmaBreakoutConfig = { version: string; instrument: string; timeframe: '1h'; emaPeriod: number; channelPeriod: number; atrPeriod: number; stopAtrMultiple: string; rewardRisk: string }`.
  - `createDonchianEmaBreakoutStrategy(config): StrategyDefinition` computes `minBars = max(emaPeriod + 1, channelPeriod + 2, atrPeriod + 1)`.
  - `XAUUSD_DONCHIAN_V1 = createDonchianEmaBreakoutStrategy({ version: 'xauusd-1h-donchian-20-ema50-atr14-v1', instrument: 'XAU/USD', timeframe: '1h', emaPeriod: 50, channelPeriod: 20, atrPeriod: 14, stopAtrMultiple: '1.5', rewardRisk: '2' })`.
  - `ACTIVE_STRATEGY = XAUUSD_DONCHIAN_V1`; `getStrategy(version: string): StrategyDefinition | null` resolves registered versions from a read-only list.

- [ ] **Step 1: Write the bar fixture and failing strategy tests**

Create `tests/unit/fixtures/bars.ts` with helpers that build ascending hourly bars ending at `2026-12-29T14:00:00Z` for the current bar:

```ts
import type { Bar } from '@/features/signals/types'

export type BarRow = { high: string; low: string; close: string }

export const FLAT_ROW: BarRow = { high: '101', low: '99', close: '100' }

export function barsFromRows(rows: BarRow[], lastOpen = new Date('2026-12-29T14:00:00Z')): Bar[] {
  const start = lastOpen.getTime() - (rows.length - 1) * 3_600_000
  return rows.map((row, index) => ({
    openTime: new Date(start + index * 3_600_000),
    open: row.close,
    high: row.high,
    low: row.low,
    close: row.close,
  }))
}

export function flatRows(count: number, row: BarRow = FLAT_ROW): BarRow[] {
  return Array.from({ length: count }, () => row)
}

export function flatBars(count: number, row: BarRow = FLAT_ROW): Bar[] {
  return barsFromRows(flatRows(count, row))
}
```

`tests/unit/strategy.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { barsFromRows, flatBars, flatRows } from './fixtures/bars'
import { donchianChannel, emaOnClose, wilderAtr } from '@/features/signals/indicators'
import { ACTIVE_STRATEGY, getStrategy } from '@/features/signals/registry'
import { createDonchianEmaBreakoutStrategy } from '@/features/signals/strategies/donchian-ema-breakout'

describe('ACTIVE_STRATEGY', () => {
  it('returns a long fresh breakout with ATR stop and 2R target', () => {
    const bars = barsFromRows([...flatRows(54), { high: '103', low: '100', close: '102' }])
    expect(ACTIVE_STRATEGY.evaluate(bars)).toEqual({
      instrument: 'XAU/USD',
      timeframe: '1h',
      strategyVersion: ACTIVE_STRATEGY.version,
      barOpenTime: new Date('2026-12-29T14:00:00Z'),
      direction: 'long',
      entryPrice: '102',
      stopPrice: '98.89286',
      targetPrice: '108.21429',
      atr: '2.07143',
    })
  })

  it('returns a short fresh breakout', () => {
    const bars = barsFromRows([...flatRows(54), { high: '100', low: '98', close: '98' }])
    expect(ACTIVE_STRATEGY.evaluate(bars)).toMatchObject({
      direction: 'short',
      entryPrice: '98',
      stopPrice: '101',
      targetPrice: '92',
      atr: '2',
    })
  })

  it('does not fire when the close only touches the channel', () => {
    const bars = barsFromRows([...flatRows(54), { high: '101', low: '99', close: '101' }])
    expect(ACTIVE_STRATEGY.evaluate(bars)).toBeNull()
  })

  it('does not fire when the previous close was already above the previous channel', () => {
    const bars = barsFromRows([
      ...flatRows(53),
      { high: '103', low: '100', close: '102' },
      { high: '105', low: '102', close: '104' },
    ])
    expect(ACTIVE_STRATEGY.evaluate(bars)).toBeNull()
  })

  it('does not fire when the trend filter disagrees', () => {
    const highTrend = Array.from({ length: 30 }, () => ({ high: '111', low: '109', close: '110' }))
    const lowTrend = Array.from({ length: 20 }, () => ({ high: '93', low: '89', close: '90' }))
    const bars = barsFromRows([...highTrend, ...lowTrend, { high: '95', low: '92', close: '94' }])
    expect(ACTIVE_STRATEGY.evaluate(bars)).toBeNull()
  })

  it('returns null with fewer than 51 bars', () => {
    expect(ACTIVE_STRATEGY.evaluate(flatBars(50))).toBeNull()
  })
})

describe('indicators', () => {
  it('uses Wilder smoothing and returns null before enough bars exist', () => {
    expect(wilderAtr(flatBars(14), 14)).toBeNull()
    expect(wilderAtr(flatBars(15), 14)?.toFixed(5)).toBe('2.00000')
  })

  it('excludes bars before each channel endpoint', () => {
    const bars = barsFromRows([
      ...flatRows(22),
      { high: '110', low: '90', close: '100' },
      { high: '101', low: '99', close: '100' },
    ])
    const current = donchianChannel(bars, 20, 1)
    const previous = donchianChannel(bars, 20, 2)
    expect(current?.upper.toString()).toBe('110')
    expect(current?.lower.toString()).toBe('90')
    expect(previous?.upper.toString()).toBe('101')
    expect(previous?.lower.toString()).toBe('99')
  })

  it('seeds EMA with a simple average', () => {
    const bars = barsFromRows([...flatRows(49), { high: '111', low: '109', close: '110' }])
    expect(emaOnClose(bars, 50)?.toFixed(1)).toBe('100.2')
  })
})

describe('strategy module and registry', () => {
  it('registers the current version as active and resolves it by version', () => {
    expect(ACTIVE_STRATEGY.version).toBe('xauusd-1h-donchian-20-ema50-atr14-v1')
    expect(ACTIVE_STRATEGY.minBars).toBe(51)
    expect(getStrategy(ACTIVE_STRATEGY.version)).toBe(ACTIVE_STRATEGY)
    expect(getStrategy('missing-version')).toBeNull()
  })

  it('builds a separately versioned variant from config without editing rule code', () => {
    const variant = createDonchianEmaBreakoutStrategy({
      version: 'test-v2',
      instrument: 'XAU/USD',
      timeframe: '1h',
      emaPeriod: 50,
      channelPeriod: 19,
      atrPeriod: 14,
      stopAtrMultiple: '1.5',
      rewardRisk: '2',
    })
    const bars = barsFromRows([...flatRows(54), { high: '103', low: '100', close: '102' }])
    expect(variant.evaluate(bars)).toMatchObject({ strategyVersion: 'test-v2', direction: 'long' })
  })
})
```

- [ ] **Step 2: Run the tests and see them fail**

Run: `npm test -- tests/unit/strategy.test.ts`
Expected: FAIL because the strategy modules do not exist.

- [ ] **Step 3: Implement the strategy**

Create `types.ts`, `indicators.ts`, `strategies/donchian-ema-breakout.ts`, and `registry.ts` with the exact names above. In `indicators.ts`, use `Decimal` from `decimal.js` for every arithmetic operation. Return `null` for invalid prices, non-positive or non-integer periods, or too few bars.

- `emaOnClose` seeds with the simple average of the first `period` closes and then applies `(close - prev) * 2 / (period + 1) + prev`.
- `donchianChannel` slices `[bars.length - fromEnd - period, bars.length - fromEnd)` and returns the highest high and lowest low. Return `null` when the slice starts before index 0.
- `wilderAtr` computes true ranges (first bar `high - low`, later bars `max(high - low, |high - prevClose|, |low - prevClose|)`), seeds with the mean of the first `period` true ranges, and smooths each later value as `(prev * (period - 1) + tr) / period`.

In the strategy module, implement only the Donchian breakout rules. The factory returns a `StrategyDefinition` whose `evaluate` builds the candidate from the config and uses `emaOnClose(bars, emaPeriod)`, `donchianChannel(bars, channelPeriod, 1)`, `donchianChannel(bars, channelPeriod, 2)`, and `wilderAtr(bars, atrPeriod)`. Use `Decimal` for every arithmetic operation. Round only at the output with `round5(value: Decimal): string`, which returns `value.toDecimalPlaces(5, Decimal.ROUND_HALF_UP).toFixed()`. Do not pad trailing zeros: it yields `'102'`, `'98.89286'`, and `'2'`, which are the expected strings in the tests. All intermediate math uses unrounded `Decimal` values.

Guard invalid input by returning `null` when any required price is not finite or is zero or negative, when `atr <= 0`, or when the computed stop and target are not on the correct side of entry. Round the ATR output to 5 places as well.

`registry.ts` keeps a read-only list of known definitions, exports `ACTIVE_STRATEGY`, and resolves by exact version. Do not put rule parameters in the registry. To tune the strategy, add a config or factory call with a new version, add its definition to the list, and switch `ACTIVE_STRATEGY`. Never edit the rules of a released version in place. The worker imports `ACTIVE_STRATEGY` or a `StrategyDefinition` passed to it, never the concrete factory.

- [ ] **Step 4: Run the tests and see them pass**

Run: `npm test -- tests/unit/strategy.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/features/signals tests/unit/strategy.test.ts tests/unit/fixtures/bars.ts
git commit -m "add modular strategy engine and versioned Donchian breakout"
```

---

### Task 3: Market Data Port and Deriv Public Adapter

**Files:**

- Create: `src/features/market/provider.ts`, `src/features/market/deriv.ts`
- Test: `tests/unit/deriv.test.ts`

**Interfaces:**

- Consumes: `Bar` from `@/features/signals/types`.
- Produces:
  - `Timeframe = '1h'`.
  - `MarketDataProvider = { name: string; fetchClosedBars(instrument: string, timeframe: Timeframe, now: Date): Promise<Bar[]> }` in `provider.ts`.
  - `MarketDataError extends Error` with `code: 'provider' | 'invalid' | 'network'` and safe messages.
  - `DERIV_PUBLIC_URL = 'wss://api.derivws.com/trading/v1/options/ws/public'`.
  - `DerivSocket = { addEventListener(type: string, listener: (event: unknown) => void): void; send(data: string): void; close(): void }`; `DerivSocketFactory = (url: string) => DerivSocket`.
  - `createDerivProvider(config?: { url?: string; webSocketFactory?: DerivSocketFactory; timeoutMs?: number }): MarketDataProvider`.
  - `normalizeDerivCandles(values: unknown[], now: Date): Bar[]` is exported for direct tests.

The Deriv public feed is the selected adapter. It needs no account or key. The provider port keeps the worker independent of it. The [options review](../specs/2026-12-29-market-data-options.md) keeps Twelve Data as a documented fallback; adding it later means adding an adapter, not changing the port.

- [ ] **Step 1: Write the failing adapter tests**

`tests/unit/deriv.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { createDerivProvider, DERIV_PUBLIC_URL, MarketDataError, normalizeDerivCandles } from '@/features/market/deriv'
import type { DerivSocket, DerivSocketFactory } from '@/features/market/deriv'

const now = new Date('2026-12-29T14:30:00Z')
const epoch = (iso: string) => Date.parse(iso) / 1000
const candle = (openTime: string, close: number) => ({ epoch: epoch(openTime), open: 100, high: 104, low: 99, close })

class FakeSocket implements DerivSocket {
  sent: string[] = []
  closed = false
  private listeners = new Map<string, Array<(event: unknown) => void>>()

  addEventListener(type: string, listener: (event: unknown) => void) {
    this.listeners.set(type, [...(this.listeners.get(type) ?? []), listener])
  }

  send(data: string) {
    this.sent.push(data)
  }

  close() {
    this.closed = true
  }

  emit(type: string, event: unknown = {}) {
    for (const listener of this.listeners.get(type) ?? []) listener(event)
  }
}

function setup(timeoutMs?: number) {
  const socket = new FakeSocket()
  let requestedUrl = ''
  const webSocketFactory: DerivSocketFactory = (url) => {
    requestedUrl = url
    return socket
  }
  const provider = createDerivProvider({ webSocketFactory, timeoutMs })
  return { provider, socket, requestedUrl: () => requestedUrl }
}

describe('normalizeDerivCandles', () => {
  it('drops the forming bar, dedupes, and sorts oldest first', () => {
    const bars = normalizeDerivCandles(
      [candle('2026-12-29T14:00:00Z', 104), candle('2026-12-29T12:00:00Z', 101), candle('2026-12-29T13:00:00Z', 102), candle('2026-12-29T13:00:00Z', 103)],
      now,
    )
    expect(bars.map((bar) => [bar.openTime.toISOString(), bar.close])).toEqual([
      ['2026-12-29T12:00:00.000Z', '101'],
      ['2026-12-29T13:00:00.000Z', '103'],
    ])
  })

  it('rejects a malformed row instead of guessing', () => {
    expect(() => normalizeDerivCandles([{ epoch: epoch('2026-12-29T13:00:00Z'), close: 'oops' }], now)).toThrow(MarketDataError)
  })
})

describe('createDerivProvider', () => {
  it('sends a public hourly candle request for frxXAUUSD and returns closed bars', async () => {
    const { provider, socket, requestedUrl } = setup()
    const pending = provider.fetchClosedBars('XAU/USD', '1h', now)
    await Promise.resolve()
    socket.emit('open')

    expect(requestedUrl()).toBe(DERIV_PUBLIC_URL)
    expect(requestedUrl()).not.toContain('apikey')
    expect(JSON.parse(socket.sent[0] ?? '{}')).toMatchObject({
      ticks_history: 'frxXAUUSD',
      adjust_start_time: 1,
      count: 120,
      end: 'latest',
      granularity: 3600,
      style: 'candles',
      req_id: 1,
    })

    socket.emit('message', { data: JSON.stringify({ msg_type: 'candles', req_id: 1, candles: [candle('2026-12-29T13:00:00Z', 102)] }) })
    await expect(pending).resolves.toEqual([
      { openTime: new Date('2026-12-29T13:00:00Z'), open: '100', high: '104', low: '99', close: '102' },
    ])
    expect(socket.closed).toBe(true)
  })

  it('rejects an unsupported instrument before it connects', async () => {
    const socket = new FakeSocket()
    const provider = createDerivProvider({ webSocketFactory: () => socket })
    await expect(provider.fetchClosedBars('EUR/USD', '1h', now)).rejects.toMatchObject({ code: 'invalid' })
    expect(socket.sent).toHaveLength(0)
  })

  it('maps a provider error frame to a safe typed error', async () => {
    const { provider, socket } = setup()
    const pending = provider.fetchClosedBars('XAU/USD', '1h', now)
    await Promise.resolve()
    socket.emit('open')
    socket.emit('message', { data: JSON.stringify({ error: { code: 'RateLimit', message: 'Rate limit exceeded' }, msg_type: 'ticks_history', req_id: 1 }) })
    await expect(pending).rejects.toMatchObject({ code: 'provider' })
    expect(socket.closed).toBe(true)
  })

  it('maps a socket error to a network error', async () => {
    const { provider, socket } = setup()
    const pending = provider.fetchClosedBars('XAU/USD', '1h', now)
    await Promise.resolve()
    socket.emit('error', new Error('connection failed'))
    await expect(pending).rejects.toMatchObject({ code: 'network' })
  })

  it('times out when the feed does not answer', async () => {
    const { provider, socket } = setup(10)
    const pending = provider.fetchClosedBars('XAU/USD', '1h', now)
    await Promise.resolve()
    socket.emit('open')
    await expect(pending).rejects.toMatchObject({ code: 'network' })
    expect(socket.closed).toBe(true)
  })
})
```

- [ ] **Step 2: Run the tests and see them fail**

Run: `npm test -- tests/unit/deriv.test.ts`
Expected: FAIL because the adapter does not exist.

- [ ] **Step 3: Implement the adapter**

`provider.ts` defines `Timeframe`, `MarketDataError`, and the `MarketDataProvider` port; it imports `Bar` as a type and contains no vendor code. `deriv.ts` keeps the selected public endpoint and the symbol map `{ 'XAU/USD': 'frxXAUUSD' }`.

`normalizeDerivCandles` validates every row with Zod: `epoch` is a positive integer, and `open`, `high`, `low`, and `close` are positive finite numbers. Convert each price to a decimal string with `String(value)`; do no arithmetic on the number. Build `openTime = new Date(epoch * 1000)`, keep the last row for duplicate epochs, sort ascending, and drop bars where `openTime.getTime() + 3_600_000 > now.getTime()`. Throw `MarketDataError('invalid', 'Invalid market data')` on a bad row.

`createDerivProvider` returns `{ name: 'deriv_public', fetchClosedBars }`. `fetchClosedBars` rejects any timeframe other than `'1h'` and any instrument not in the symbol map with `MarketDataError('invalid', 'Unsupported market request')` before it opens a socket. It opens one WebSocket per call with `new WebSocket(url) as unknown as DerivSocket` by default, or the injected factory. On `open`, send the JSON request with `ticks_history`, `adjust_start_time: 1`, `count: 120`, `end: 'latest'`, `granularity: 3600`, `style: 'candles'`, and `req_id: 1`. On a message, parse JSON. If `error` is present, reject with `MarketDataError('provider', 'Market data provider returned an error')`. If `msg_type === 'candles'` and `candles` is an array, normalize and resolve. Any malformed frame, socket `error`, socket `close` before a response, or the request timeout (default 10,000 ms) rejects with `MarketDataError('network', 'Market data request failed')`. Clear the timer, remove listeners, and close the socket exactly once in every outcome. Never include the provider message, payload, or URL in an error message or log. The connection is closed after each scan, so no reconnect state is kept between scans.

- [ ] **Step 4: Run tests, then verify the real provider before continuing**

Run: `npm test -- tests/unit/deriv.test.ts`
Expected: PASS.

Manual gate against the real public feed (no key or account):

```bash
npx tsx -e "import { createDerivProvider } from './src/features/market/deriv'; const p = createDerivProvider(); p.fetchClosedBars('XAU/USD', '1h', new Date()).then(b => console.log(p.name, b.length, b.at(-1))).catch(e => { console.error(e.code, e.message); process.exit(1) })"
```

Expected: prints `deriv_public`, at least 51 bars, and the newest closed bar, with exit code 0. If the public feed stops returning XAU/USD hourly bars, stop here and revise the spec and plan before continuing. The server may cap the request below 120 bars; 51 closed bars is the requirement.

- [ ] **Step 5: Commit**

```bash
git add src/features/market/provider.ts src/features/market/deriv.ts tests/unit/deriv.test.ts
git commit -m "add market data port and Deriv public hourly bar adapter"
```

---

### Task 4: Validation, Tokens, and PII Encryption

**Files:**

- Create: `src/lib/crypto.ts`, `src/lib/validation.ts`
- Test: `tests/unit/crypto.test.ts`, `tests/unit/validation.test.ts`

**Interfaces:**

- Consumes: nothing.
- Produces:
  - `generateToken(): string` returns 32 random bytes as base64url (43 characters).
  - `hashToken(token: string): string` returns a lowercase SHA-256 hex digest.
  - `hashOtp(userId: string, code: string): string` returns an HMAC-SHA256 hex digest keyed from the PII key.
  - `parsePiiKey(base64: string): Buffer` returns exactly 32 bytes or throws `Error('PII_ENCRYPTION_KEY must be 32 bytes in base64')`.
  - `encryptPii(plaintext: string, key: Buffer): string` and `decryptPii(payload: string, key: Buffer): string` use AES-256-GCM with a random 12-byte IV and format `v1.<iv>.<tag>.<ciphertext>`.
  - `safeEqualHex(a: string, b: string): boolean` compares equal-length hex strings in constant time and returns false for unequal lengths.
  - Zod schemas: `emailSchema`, `e164PhoneSchema` (`/^\+[1-9]\d{7,14}$/`), `smsCodeSchema` (`/^\d{6}$/`), `telegramUsernameSchema` (`/^[A-Za-z][A-Za-z0-9_]{4,31}$/`).

- [ ] **Step 1: Write the failing tests**

`tests/unit/crypto.test.ts`:

```ts
import { randomBytes } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { decryptPii, encryptPii, generateToken, hashOtp, hashToken, parsePiiKey, safeEqualHex } from '@/lib/crypto'

const key = randomBytes(32)

describe('PII encryption', () => {
  it('round-trips a phone number and uses a fresh IV each time', () => {
    const first = encryptPii('+14155550123', key)
    const second = encryptPii('+14155550123', key)
    expect(first).not.toBe(second)
    expect(decryptPii(first, key)).toBe('+14155550123')
    expect(decryptPii(second, key)).toBe('+14155550123')
  })

  it('rejects tampering and the wrong key', () => {
    const encrypted = encryptPii('+14155550123', key)
    const parts = encrypted.split('.')
    parts[2] = (parts[2][0] === 'A' ? 'B' : 'A') + parts[2].slice(1)
    expect(() => decryptPii(parts.join('.'), key)).toThrow()
    expect(() => decryptPii(encrypted, randomBytes(32))).toThrow()
  })

  it('requires a 32-byte base64 key', () => {
    expect(parsePiiKey(key.toString('base64'))).toHaveLength(32)
    expect(() => parsePiiKey('short')).toThrow('PII_ENCRYPTION_KEY must be 32 bytes in base64')
  })
})

describe('tokens and OTP hashes', () => {
  it('creates URL-safe random tokens and stable hashes', () => {
    const token = generateToken()
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/)
    expect(hashToken(token)).toBe(hashToken(token))
    expect(hashToken(token)).toHaveLength(64)
  })

  it('binds an OTP hash to the user', () => {
    process.env.PII_ENCRYPTION_KEY = key.toString('base64')
    expect(hashOtp('user-a', '123456')).toBe(hashOtp('user-a', '123456'))
    expect(hashOtp('user-a', '123456')).not.toBe(hashOtp('user-b', '123456'))
    expect(safeEqualHex(hashOtp('user-a', '123456'), hashOtp('user-a', '654321'))).toBe(false)
    expect(safeEqualHex('aa', 'aaa')).toBe(false)
  })
})
```

`tests/unit/validation.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { e164PhoneSchema, emailSchema, smsCodeSchema, telegramUsernameSchema } from '@/lib/validation'

describe('input schemas', () => {
  it('accepts normal values', () => {
    expect(emailSchema.parse('trader@example.com')).toBe('trader@example.com')
    expect(e164PhoneSchema.parse('+14155550123')).toBe('+14155550123')
    expect(smsCodeSchema.parse('012345')).toBe('012345')
    expect(telegramUsernameSchema.parse('BellwetherBot')).toBe('BellwetherBot')
  })

  it.each(['trader@', 'a b@example.com', ''])('rejects bad email %s', (value) => {
    expect(emailSchema.safeParse(value).success).toBe(false)
  })

  it.each(['4155550123', '+0123456789', '+1234567890123456', '+1 415 555 0123'])('rejects bad phone %s', (value) => {
    expect(e164PhoneSchema.safeParse(value).success).toBe(false)
  })

  it.each(['12345', '1234567', '12a456'])('rejects bad code %s', (value) => {
    expect(smsCodeSchema.safeParse(value).success).toBe(false)
  })
})
```

- [ ] **Step 2: Run the tests and see them fail**

Run: `npm test -- tests/unit/crypto.test.ts tests/unit/validation.test.ts`
Expected: FAIL because the modules do not exist.

- [ ] **Step 3: Implement crypto and validation**

Use `node:crypto` only. `hashOtp` reads the parsed key from `process.env.PII_ENCRYPTION_KEY` with `createHmac('sha256', parsePiiKey(...)).update(userId + ':' + code).digest('hex')`. `encryptPii` throws when plaintext is empty. `decryptPii` validates the `v1` prefix and four parts, then calls `createDecipheriv('aes-256-gcm', key, iv)` with the decoded tag. Use `timingSafeEqual` inside `safeEqualHex` after checking that both strings are equal-length hex.

Use `z.string().trim()` with the email transform to lowercase, and `.strict()` on object schemas added later.

- [ ] **Step 4: Run tests and see them pass**

Run: `npm test -- tests/unit/crypto.test.ts tests/unit/validation.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/crypto.ts src/lib/validation.ts tests/unit/crypto.test.ts tests/unit/validation.test.ts
git commit -m "add validation, token hashing, and PII encryption helpers"
```

---

### Task 5: Plain-Text Alert Messages

**Files:**

- Create: `src/features/alerts/messages.ts`
- Test: `tests/unit/messages.test.ts`

**Interfaces:**

- Consumes: `formatPrice`, `formatUtc` from `@/lib/format`; `SignalDirection` from `@/features/signals/types`.
- Produces:
  - `AlertMessageSignal = { instrument: string; timeframe: '1h'; barOpenTime: Date; direction: SignalDirection; entryPrice: string; stopPrice: string; targetPrice: string }`.
  - `renderTelegramMessage(signal: AlertMessageSignal): string`.
  - `renderSmsMessage(signal: AlertMessageSignal): string`.
  - Constant strings `TELEGRAM_LINKED_REPLY`, `TELEGRAM_EXPIRED_REPLY`, `TELEGRAM_CHAT_IN_USE_REPLY`, `smsCodeMessage(code: string): string`.

- [ ] **Step 1: Write the failing message tests**

`tests/unit/messages.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { renderSmsMessage, renderTelegramMessage, smsCodeMessage } from '@/features/alerts/messages'

const signal = {
  instrument: 'XAU/USD',
  timeframe: '1h' as const,
  barOpenTime: new Date('2026-12-29T13:00:00Z'),
  direction: 'long' as const,
  entryPrice: '2341.2',
  stopPrice: '2326.8',
  targetPrice: '2370',
}

describe('renderTelegramMessage', () => {
  it('renders the exact long template using the bar close time', () => {
    expect(renderTelegramMessage(signal)).toBe(
      [
        'Bellwether signal',
        'XAU/USD, 1-hour bars',
        'LONG breakout at 2,341.20',
        'Stop: 2,326.80',
        'Target: 2,370.00',
        'Reward/risk: 2 to 1',
        'Bar closed: 29 Dec 2026, 14:00 UTC',
        '',
        'Signal only. Check your broker before you trade.',
      ].join('\n'),
    )
  })

  it('uses SHORT for a short signal', () => {
    expect(renderTelegramMessage({ ...signal, direction: 'short' })).toContain('SHORT breakout at 2,341.20')
  })
})

describe('renderSmsMessage', () => {
  it('renders one plain-text segment under 320 characters', () => {
    const message = renderSmsMessage(signal)
    expect(message).toBe(
      'Bellwether LONG XAU/USD 1h at 2,341.20. Stop 2,326.80. Target 2,370.00. Reward/risk 2 to 1. Bar closed 14:00 UTC. Signal only. Check your broker before you trade.',
    )
    expect(message.length).toBeLessThan(320)
  })
})

describe('smsCodeMessage', () => {
  it('renders the verification text', () => {
    expect(smsCodeMessage('012345')).toBe('Bellwether code: 012345. It expires in 10 minutes.')
  })
})
```

- [ ] **Step 2: Run the tests and see them fail**

Run: `npm test -- tests/unit/messages.test.ts`
Expected: FAIL because the module does not exist.

- [ ] **Step 3: Implement the templates**

Derive `barClosedAt = new Date(signal.barOpenTime.getTime() + 3_600_000)`. Use `formatPrice` for entry, stop, and target, and `formatUtc(barClosedAt, 'datetime')` or `formatUtc(barClosedAt, 'time')` for the close stamp. Direction is `signal.direction.toUpperCase()`. Keep the exact punctuation, line breaks, and disclaimer from the tests. Export the reply constants from section 8 of the spec as plain strings.

- [ ] **Step 4: Run tests and see them pass**

Run: `npm test -- tests/unit/messages.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/features/alerts/messages.ts tests/unit/messages.test.ts
git commit -m "add plain-text Telegram and SMS alert templates"
```

---

### Task 6: Database Schema, RLS, and Service-Only Functions

**Files:**

- Create: `supabase/config.toml` (generated by `npx supabase init`)
- Create: `supabase/migrations/202612290001_initial_schema.sql`
- Create: `supabase/tests/rls_test.sql`
- Create: `src/lib/database.types.ts` (generated from the local database)
- Modify: `package.json` (add `db:reset`, `db:test`, `db:types` scripts)

**Interfaces:**

- Consumes: `ACTIVE_STRATEGY.version` only as a value used in test rows.
- Produces:
  - Tables and enums from section 6 of the spec, with exact column names.
  - `enqueue_signal_deliveries(p_signal_id uuid) returns integer`
  - `claim_deliveries(p_limit integer default 50) returns setof public.deliveries`
  - `redeem_telegram_link(p_token_hash text, p_chat_id text, p_username text, p_now timestamptz) returns text`
  - `activate_sms_destination(p_code_id uuid, p_user_id uuid, p_phone_ciphertext text, p_phone_last4 text, p_now timestamptz) returns boolean`
  - Generated `Database` type in `@/lib/database.types`.
  - npm scripts: `db:reset` = `supabase db reset`, `db:test` = `supabase test db`, `db:types` = `supabase gen types typescript --local > src/lib/database.types.ts`.

- [ ] **Step 1: Start the local database**

Docker is required. Run `npx supabase init`, then `npx supabase start`. Record the local API URL, anon key, and service-role key in `.env` (not committed).

- [ ] **Step 2: Write the failing pgTAP tests**

Create `supabase/tests/rls_test.sql` inside a transaction with `select plan(<exact number of assertions>);`. Count every assertion before running; pgTAP fails when the plan count and the finished count differ. Insert three users into `auth.users` with fixed IDs `11111111-1111-1111-1111-111111111111`, `22222222-2222-2222-2222-222222222222`, and `33333333-3333-3333-3333-333333333333` and emails `a@example.com`, `b@example.com`, `c@example.com`. Use only the auth columns required by the installed Supabase version. Let the profile trigger create the three profiles and preference rows.

The test must include these assertions, with the exact expected values:

```sql
-- As postgres: seed signal, links, destinations, tokens, and codes.
-- A is user 1111..., B is 2222..., C is 3333....

-- 1. A signed-in user sees only their own alert_preferences row.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);
select results_eq(
  'select user_id::text from public.alert_preferences order by user_id',
  $$ values ('11111111-1111-1111-1111-111111111111') $$,
  'user A sees only their own preferences'
);

-- 2. A cannot update B's preferences, but can update their own.
select is_empty(
  $$ update public.alert_preferences set telegram_enabled = true where user_id = '22222222-2222-2222-2222-222222222222' returning user_id $$,
  'user A cannot update user B preferences'
);
select throws_ok(
  $$ update public.alert_preferences set user_id = '22222222-2222-2222-2222-222222222222' where user_id = '11111111-1111-1111-1111-111111111111' $$,
  '42501', null, 'signed-in user cannot reassign their preference row'
);

-- 3. A can read signals and scan runs, but cannot write them.
select isnt_empty('select id from public.signals', 'signed-in user can read signals');
select throws_ok(
  $$ insert into public.signals (instrument, timeframe, bar_open_time, direction, entry_price, stop_price, target_price, atr, strategy_version) values ('XAU/USD', '1h', now(), 'long', 1, 1, 1, 1, 'x') $$,
  '42501', null, 'signed-in user cannot insert signals'
);

-- 4. A sees only their own deliveries and cannot change status.
select results_eq(
  'select user_id::text from public.deliveries order by id',
  $$ values ('11111111-1111-1111-1111-111111111111') $$,
  'user A sees only their own deliveries'
);
select throws_ok(
  $$ update public.deliveries set status = 'sent' where user_id = '11111111-1111-1111-1111-111111111111' $$,
  '42501', null, 'signed-in user cannot update deliveries'
);

-- 5. Anonymous users cannot read signals.
reset role;
set local role anon;
select throws_ok('select id from public.signals', '42501', null, 'anonymous user cannot read signals');

-- 6. Service-only functions are not callable by signed-in users.
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);
select throws_ok('select * from public.claim_deliveries(10)', '42501', null, 'signed-in user cannot claim deliveries');
select throws_ok($$ select public.enqueue_signal_deliveries('00000000-0000-0000-0000-000000000000') $$, '42501', null, 'signed-in user cannot enqueue deliveries');

reset role;
```

Add the remaining assertions, run as `service_role` or reset to the test owner after each block:

- Enqueue for user A (Telegram on with link, SMS on with verified destination), user B (both on, no destinations), and user C (Telegram on with link, SMS off) returns `3`. A second call returns `0` and the delivery count stays `3`.
- `claim_deliveries(1)` returns one row with `status = 'sending'` and `attempt_count = 1`; `claim_deliveries(10)` returns the other two; the next call returns zero rows.
- `redeem_telegram_link` with a valid token returns `linked`, creates the link, consumes the token, and sets `telegram_enabled = true`. A second call with the same token returns `invalid`.
- `redeem_telegram_link` with an expired token returns `invalid`; with a chat already owned by another user returns `chat_in_use` and leaves the token unconsumed.
- `activate_sms_destination` returns `true` for an unconsumed code owned by the user, replaces the destination, and sets `sms_enabled = true`; a second call with the same code returns `false`; a call with another user's ID returns `false`.
- The unique keys reject a duplicate signal, a duplicate delivery, and a duplicate Telegram chat.
- The plan count at the top matches the total number of assertions; end with `select * from finish(); rollback;`.

- [ ] **Step 3: Run the tests and see them fail**

Run: `npm run db:test`
Expected: FAIL because the migration and tables do not exist.

- [ ] **Step 4: Create the migration**

Create every enum, table, column, default, unique key, index, and foreign key from section 6. Create the `auth.users` trigger and backfill in the same migration. Enable RLS on every table and create only these policies:

- `signals`: `SELECT` for `authenticated` using `true`.
- `alert_preferences`: `SELECT` and `UPDATE` for `authenticated` using `(select auth.uid()) = user_id` with the same check on `UPDATE`.
- `deliveries`: `SELECT` for `authenticated` using `(select auth.uid()) = user_id`.
- `scan_runs`: `SELECT` for `authenticated` using `true`.

Revoke all privileges on all public tables from `anon` and `authenticated`, then grant only the table and column privileges needed by those policies: `SELECT` on `signals` and `scan_runs`, `SELECT` on `alert_preferences` plus `UPDATE (telegram_enabled, sms_enabled, updated_at)` on it, and `SELECT` on `deliveries`. No other table has a browser grant.

Create the four functions exactly as section 6.3 describes. Put `set search_path = ''` on each function, schema-qualify every table and type inside them, revoke execute from `public`, `anon`, and `authenticated`, and grant execute to `service_role`. `redeem_telegram_link` must lock the token row with `FOR UPDATE` and check chat ownership before changing anything. `claim_deliveries` must use `FOR UPDATE SKIP LOCKED` and filter `status = 'pending'`, `next_attempt_at <= now()`, and `attempt_count < 5`.

Add `updated_at` triggers for `alert_preferences` and `deliveries`. Create a trigger that inserts a default `alert_preferences` row when a profile is created.

- [ ] **Step 5: Reset, run the database tests, and generate types**

Run: `npm run db:reset`, then `npm run db:test`.
Expected: every assertion passes and the planned count matches.

Run `npm run db:types`. Check that `src/lib/database.types.ts` includes the four functions and all tables. Commit the generated file with the migration.

- [ ] **Step 6: Commit**

```bash
git add package.json package-lock.json supabase src/lib/database.types.ts
git commit -m "add database schema, row-level security, and queue functions"
```

---

### Task 7: Environment, Authentication, and Protected Shell

**Files:**

- Create: `src/lib/env.ts`
- Create: `src/lib/supabase/server.ts`, `src/lib/supabase/admin.ts`, `src/lib/supabase/proxy.ts`
- Create: `src/proxy.ts`
- Create: `src/lib/auth.ts`
- Create: `src/app/login/page.tsx`, `src/app/login/actions.ts`, `src/app/login/login-form.tsx`, `src/app/login/state.ts`
- Create: `src/app/auth/callback/route.ts`
- Create: `src/app/(app)/layout.tsx`, `src/app/(app)/actions.ts`, `src/app/(app)/watch/page.tsx`, `src/app/(app)/signals/page.tsx`, `src/app/(app)/alerts/page.tsx` (temporary placeholders for the last three)
- Create: `src/app/api/health/route.ts`, `src/app/api/ready/route.ts`, `src/app/robots.ts`
- Create: `src/components/app-nav.tsx`, `src/components/submit-button.tsx`, `src/components/form-message.tsx`
- Modify: `src/app/page.tsx`, `src/app/layout.tsx`
- Test: `tests/unit/auth-helpers.test.ts`, `tests/unit/env.test.ts`, `tests/routes/auth-callback.test.ts`

**Interfaces:**

- Consumes: `parsePiiKey`, `emailSchema`, `telegramUsernameSchema` from earlier tasks.
- Produces:
  - `getWebEnv(env?: NodeJS.ProcessEnv): WebEnv` and `getWorkerEnv(env?: NodeJS.ProcessEnv): WorkerEnv`.
  - `WebEnv = { appUrl: string; supabaseUrl: string; supabaseAnonKey: string; supabaseServiceRoleKey: string; piiEncryptionKey: Buffer; telegramBotToken: string; telegramBotUsername: string; telegramWebhookSecret: string; twilio: TwilioConfig | null }`.
  - `WorkerEnv = { appUrl: string; supabaseUrl: string; supabaseServiceRoleKey: string; piiEncryptionKey: Buffer; telegramBotToken: string; twilio: TwilioConfig | null }`.
  - `TwilioConfig = { accountSid: string; authToken: string; messagingServiceSid: string }`.
  - `createServerSupabaseClient(): Promise<SupabaseClient<Database>>` and `createAdminSupabaseClient(): SupabaseClient<Database>`.
  - `getCurrentUser(): Promise<User | null>`, `requireUser(): Promise<User>` (redirects to `/login` when absent).
  - `safeNextPath(value: string | null | undefined): string` returns the path when it starts with one `/`, does not start with `//`, and contains no scheme or backslash; otherwise `/watch`.
  - `buildCsp(nonce: string, isDev: boolean): string`.
  - `LoginFormState = { status: 'idle' | 'sent' | 'error'; message: string }`.
  - `signOut(): Promise<void>` in `(app)/actions.ts`.

- [ ] **Step 1: Write the failing env and auth helper tests**

`tests/unit/env.test.ts` must assert:

- A complete web env returns a parsed `Buffer` of 32 bytes and `appUrl` without a trailing slash. Reject `http://example.com` when `NODE_ENV=production`, and reject any trailing slash on `APP_URL`.
- Setting all three Twilio variables returns a `twilio` object; setting none returns `null`; setting one or two throws with a message that names the Twilio group.
- A missing `PII_ENCRYPTION_KEY`, `TELEGRAM_BOT_TOKEN`, or `TELEGRAM_BOT_USERNAME`, a bad bot username such as `@bad name`, or a webhook secret shorter than 32 characters throws.
- `getWorkerEnv` requires `TELEGRAM_BOT_TOKEN`, keeps Twilio optional, rejects a non-HTTPS `APP_URL` in production, and does not require a market-data key.

Use a complete fake environment object for each test and pass it as the function argument. Never read the test runner's real environment.

`tests/unit/auth-helpers.test.ts` must assert:

```ts
import { describe, expect, it } from 'vitest'
import { safeNextPath } from '@/lib/auth'
import { buildCsp } from '@/lib/env'

describe('safeNextPath', () => {
  it.each(['/signals', '/signals?cursor=12', '/alerts'])('accepts %s', (value) => expect(safeNextPath(value)).toBe(value))
  it.each(['//evil.test', 'https://evil.test', '/\\evil.test', 'signals', '', null, undefined])('rejects %s', (value) => {
    expect(safeNextPath(value)).toBe('/watch')
  })
})

describe('buildCsp', () => {
  it('uses a nonce in production and allows no unsafe script source', () => {
    const csp = buildCsp('nonce-123', false)
    expect(csp).toContain("script-src 'self' 'nonce-nonce-123' 'strict-dynamic'")
    expect(csp).not.toContain('unsafe-eval')
    expect(csp).not.toContain('unsafe-inline')
    expect(csp).toContain("frame-ancestors 'none'")
    expect(csp).toContain("object-src 'none'")
  })
  it('allows eval only in development', () => {
    expect(buildCsp('n', true)).toContain("'unsafe-eval'")
  })
})
```

- [ ] **Step 2: Write the failing auth callback route test**

Mock `@/lib/supabase/server` so `createServerSupabaseClient()` returns a fake whose `auth.exchangeCodeForSession` is a `vi.fn()`. Call `GET(new NextRequest('http://localhost/auth/callback?...'))` and assert:

- No `code`: `307` with `Location: http://localhost/login?error=link`.
- Exchange returns `{ error: { message: 'bad' } }`: same redirect.
- Valid exchange with `next=/signals`: `307` with `Location: http://localhost/signals`.
- Valid exchange with `next=//evil.test`: `307` with `Location: http://localhost/watch`.

- [ ] **Step 3: Run the tests and see them fail**

Run: `npm test -- tests/unit/env.test.ts tests/unit/auth-helpers.test.ts tests/routes/auth-callback.test.ts`
Expected: FAIL because the modules do not exist.

- [ ] **Step 4: Implement environment parsing and Supabase clients**

Build Zod schemas in `src/lib/env.ts` with `.strict()`-style explicit fields. Validate `APP_URL` with `new URL`, reject a trailing slash, and require `https:` in production. Parse `PII_ENCRYPTION_KEY` with `parsePiiKey`. Validate `TELEGRAM_BOT_TOKEN` as a non-empty string of at least 20 characters, `TELEGRAM_BOT_USERNAME` with `telegramUsernameSchema`, and the webhook secret with `min(32)`. Extract the Twilio group with a shared helper: zero present returns `null`, three present returns the config, and any other count throws. Use the same `APP_URL` and Twilio-group rules for `getWorkerEnv`.

Keep env reads inside `getWebEnv` and `getWorkerEnv`; do not parse at module top level, so `next build` does not need secrets. The Deriv public feed adds no worker environment variable.

`src/lib/supabase/server.ts` uses `createServerClient` from `@supabase/ssr` with `getWebEnv()`. Read cookies with `await cookies()`. In `setAll`, set cookies on the store inside a `try/catch` and ignore the error when called from a Server Component, where cookies cannot be set. `src/lib/supabase/admin.ts` starts with `import 'server-only'`, creates a client with the service-role key and `auth: { persistSession: false, autoRefreshToken: false }`, and has no browser import path.

`refreshSession(request: NextRequest, requestHeaders: Headers): Promise<NextResponse>` in `supabase/proxy.ts` copies request cookies into `createServerClient`, sets refreshed cookies on the response, and returns `NextResponse.next({ request: { headers: requestHeaders } })`.

- [ ] **Step 5: Implement auth, proxy, and routes**

`src/proxy.ts` exports `proxy(request: NextRequest)`. It generates a nonce with `Buffer.from(crypto.randomUUID()).toString('base64')`, clones the request headers, computes `buildCsp(nonce, process.env.NODE_ENV === 'development')`, sets both `x-nonce` and `Content-Security-Policy` on the cloned request headers (Next.js reads the nonce from the request CSP header), calls `refreshSession`, and sets the same CSP and security headers on the response. Export a matcher that excludes `_next/static`, `_next/image`, `favicon.ico`, `/api/health`, `/api/ready`, and `/api/webhooks`. Do not use `middleware.ts`; Next.js 16 uses `proxy.ts`.

`buildCsp` uses `default-src 'self'`, `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'` plus `'unsafe-eval'` only when `isDev`, `style-src 'self' 'unsafe-inline'`, `img-src 'self' data:`, `font-src 'self'`, `connect-src 'self'`, `frame-ancestors 'none'`, `base-uri 'self'`, `form-action 'self'`, and `object-src 'none'`. The style rule keeps inline style attributes working with Next.js; scripts still require the nonce.

`src/lib/auth.ts` uses `createServerSupabaseClient()` and `supabase.auth.getUser()`. `requireUser` calls `redirect('/login')` when `getUser` returns no user or an error.

`login/actions.ts` has `'use server'` and exports only `async function sendMagicLink(prevState: LoginFormState, formData: FormData): Promise<LoginFormState>`. It validates `email`, calls `signInWithOtp({ email, options: { emailRedirectTo: new URL('/auth/callback', getWebEnv().appUrl).toString() } })`, and returns `invalid_email`, `rate_limited`, `auth_unavailable`, or `{ status: 'sent', message: 'Check your inbox.' }`. Do not reveal whether an account exists. The login form is a client component using `useActionState`; after `sent`, replace the form with the exact copy in the visual spec. Move focus to the status block when it appears. Give the login page `metadata = { title: 'Sign In', robots: { index: false, follow: false } }`.

`auth/callback/route.ts` reads `code` and `next`, exchanges the code, and redirects to `safeNextPath(next)` or `/login?error=link`. Use `new URL(path, request.url)` so tests get the request origin.

`(app)/layout.tsx` calls `requireUser`, renders `AppNav` with the three links, the user's email, and a sign-out form calling `signOut()`. It also exports `metadata = { robots: { index: false, follow: false } }` so every private page inherits `noindex`; page-level titles still merge from each `page.tsx`. `src/app/page.tsx` calls `getCurrentUser` and redirects to `/watch` or `/login`. `robots.ts` returns `{ rules: { userAgent: '*', disallow: '/' } }`. `health` and `ready` follow section 10 of the spec. `ready` catches every error and returns `503 { status: 'unavailable' }`.

Create temporary placeholder pages for `/watch`, `/signals`, and `/alerts` with an `h1`, so the layout and build work before Tasks 8, 9, and 13 replace them.

- [ ] **Step 6: Run the tests and build**

Run: `npm test -- tests/unit/env.test.ts tests/unit/auth-helpers.test.ts tests/routes/auth-callback.test.ts`
Expected: PASS.

Run: `npm run typecheck && npm run build`
Expected: both succeed without secrets in the shell. If the build queries env at module top level, move the read inside the function.

Manual smoke when local Supabase is running: open `/watch`, confirm redirect to `/login`, sign in with a magic link, confirm `/watch` loads, sign out, and confirm `/watch` redirects again.

- [ ] **Step 7: Commit**

```bash
git add src tests package.json package-lock.json
git commit -m "add environment validation, magic-link auth, and protected app shell"
```

---

### Task 8: Watch Dashboard and Latest Signal UI

**Files:**

- Create: `src/features/signals/format.ts`, `src/features/signals/queries.ts`
- Create: `src/features/alerts/queries.ts`
- Create: `src/components/signal-ticket.tsx`, `src/components/dispatch-panel.tsx`, `src/components/delivery-status-list.tsx`, `src/components/status-line.tsx`, `src/components/signal-table.tsx`
- Modify: `src/app/(app)/watch/page.tsx`, `src/app/globals.css` (ticket and reveal styles only)
- Test: `tests/unit/watch-ui.test.tsx`, `tests/unit/delivery-views.test.ts`

**Interfaces:**

- Consumes: `Signal`, `formatPrice`, `formatUtc`, `formatDirection`, `nextScanAt`, `createServerSupabaseClient`, `createAdminSupabaseClient`, `getWebEnv`.
- Produces:
  - `ScanRun = { id: string; status: 'succeeded' | 'failed'; finishedAt: Date; barOpenTime: Date | null; signalId: string | null }`.
  - `DeliveryState = 'not_set_up' | 'off' | 'not_sent' | 'pending' | 'sending' | 'sent' | 'delivered' | 'failed'`.
  - `DeliveryView = { channel: 'telegram' | 'sms'; state: DeliveryState }`.
  - `AlertSettings = { telegram: { connected: boolean; enabled: boolean; username: string | null }; sms: { verified: boolean; last4: string | null; enabled: boolean }; smsAvailable: boolean }`.
  - `getAlertSettings(userId: string): Promise<AlertSettings>` in `features/alerts/queries.ts`.
  - `buildDeliveryViews(settings: AlertSettings, rows: Array<{ signalId: string; channel: 'telegram' | 'sms'; status: 'pending' | 'sending' | 'sent' | 'delivered' | 'failed' }>, signalIds: string[]): Record<string, DeliveryView[]>`.
  - `listRecentSignals(limit: number): Promise<Signal[]>` and `getLatestScanRun(): Promise<ScanRun | null>` in `features/signals/queries.ts`.
  - `getDeliveryViews(userId: string, signalIds: string[]): Promise<Record<string, DeliveryView[]>>`.
  - Components: `SignalTicket({ signal })`, `DispatchPanel({ signal, deliveries, nextCheckAt })`, `DeliveryStatusList({ deliveries })`, `StatusLine({ scan, now })`, `SignalTable({ signals, deliveriesBySignal, caption, emptyMessage? })`.
  - `formatBarClose(barOpenTime: Date): string` returns `formatUtc(new Date(barOpenTime.getTime() + 3_600_000), 'datetime')`.

- [ ] **Step 1: Write the failing delivery-state and UI tests**

`tests/unit/delivery-views.test.ts` must assert:

- Telegram connected and on with no delivery row for a signal produces `{ channel: 'telegram', state: 'not_sent' }`; SMS not configured produces `not_set_up`; a configured channel turned off produces `off` even when an old delivery row exists.
- Rows for `pending`, `sending`, `sent`, `delivered`, and `failed` map to the same state for every signal ID, for both channels.
- The returned array always has Telegram first and SMS second, even when no rows exist.

`tests/unit/watch-ui.test.tsx` renders with a fixed signal (`barOpenTime` `2026-12-29T13:00:00Z`, long, entry `2341.2`, stop `2326.8`, target `2370`):

- `SignalTicket` shows one `h2` or lower-level heading, the text `Long`, `Breakout at 2,341.20`, `Entry`, `Stop`, `Target`, `2,370.00`, `2R`, and `Bar closed 29 Dec 2026, 14:00 UTC`. It includes `Signal only. Check your broker before you trade.`
- `DispatchPanel` with `signal={null}` shows `No signal yet.` and the next check time `14:16 UTC`; it does not show `Long`, `Short`, or any price.
- `StatusLine` with a failed scan at `2026-12-29T14:01:00Z` shows `failed`, `sent no alert`, and `14:16 UTC`. A `succeeded` scan shows `Succeeded` and the last check time.
- A `DeliveryStatusList` test covers every `DeliveryState` value and proves each renders a word and a decorative mark with `aria-hidden="true"`; the mark alone is never the only content.
- `SignalTable` with an empty array shows the empty sentence, not a `<table>`.

- [ ] **Step 2: Run the tests and see them fail**

Run: `npm test -- tests/unit/delivery-views.test.ts tests/unit/watch-ui.test.tsx`
Expected: FAIL because the modules and components do not exist.

- [ ] **Step 3: Implement queries and state mapping**

Map generated snake_case rows to the camelCase domain types in one place per query module. Parse numeric columns with `Number` only for display strings; do not run strategy math on those values.

`getAlertSettings(userId)` uses the admin client, queries only rows with `user_id = userId`, and returns defaults for missing rows. Set `smsAvailable` from `getWebEnv().twilio !== null`.

`buildDeliveryViews` is pure. For each signal ID and channel, pick the row's state when the channel is configured and enabled; otherwise return `off` when the channel is configured but off, or `not_set_up` when it has no destination. If the channel is on and configured but has no row for that signal, return `not_sent`. If a row exists with a non-final state but the channel is now off, return `off`; otherwise use the row state. This is the state the user sees; it does not change what the dispatcher does later.

`getDeliveryViews(userId, signalIds)` returns `{}` for an empty list. Otherwise it reads the user's settings and delivery rows through `createAdminSupabaseClient()`, filters by `user_id` and the signal IDs, then calls `buildDeliveryViews`.

`listRecentSignals(limit)` uses the signed-in server client, orders by `seq` descending, limits to `limit`, and maps rows. `getLatestScanRun()` uses the signed-in server client, orders by `finished_at` descending, and returns the first row or `null`.

- [ ] **Step 4: Implement the Watch components and page**

Follow the visual spec sections 3 and 4.2. `SignalTicket` is a `section` with an `h2` that names the instrument and direction, for example `XAU/USD Long signal`. The direction stamp is `aria-hidden="true"` and the same word appears in the heading or adjacent text. The `2R` tag is visible only on the target column. Decorative ticket edge and punch marks use CSS pseudo-elements, so the DOM order stays readable.

`DispatchPanel` renders the empty sheet when `signal` is `null`; otherwise it renders `SignalTicket` and `DeliveryStatusList` inside the ink panel. The ticket reveal animation class is on the ticket wrapper only. Add the `@media (prefers-reduced-motion: reduce)` override in `globals.css`.

`StatusLine` renders a status dot with `aria-hidden="true"` and one text sentence. When `scan` is `null`, it says `No checks recorded yet. The next check is about 14:16 UTC.` Use `nextScanAt(now)` for the time.

`SignalTable` renders a real `<table>` with a visually hidden `<caption>` and `scope="col"` headers. Delivery cells render the word state, not only a mark. Wrap the table in a focusable `overflow-x-auto` region with an accessible name on small screens. When `signals` is empty, it renders `emptyMessage` in a paragraph, defaulting to `Signals will collect here, newest first.`, and no table.

`watch/page.tsx` calls `requireUser()`, reads `now = new Date()`, loads the recent signals, the latest scan, and the delivery views, and renders the status line, dispatch panel, and recent table. Add `export const metadata = { title: 'Watch' }`. The page stays a Server Component. Use `nextCheckAt={nextScanAt(now)}`.

- [ ] **Step 5: Run tests and build**

Run: `npm test -- tests/unit/delivery-views.test.ts tests/unit/watch-ui.test.tsx`
Expected: PASS.

Run: `npm run typecheck && npm run build`
Expected: both pass.

- [ ] **Step 6: Commit**

```bash
git add src/features/signals src/features/alerts/queries.ts src/components src/app tests/unit/watch-ui.test.tsx tests/unit/delivery-views.test.ts
git commit -m "add watch dashboard with dispatch ticket and delivery states"
```

---

### Task 9: Signal History with Cursor Pagination

**Files:**

- Create: `src/features/signals/pagination.ts`, `src/components/signal-page-nav.tsx`
- Modify: `src/features/signals/queries.ts` (add page query)
- Modify: `src/app/(app)/signals/page.tsx`
- Test: `tests/unit/pagination.test.ts`, `tests/unit/signal-page.test.tsx`

**Interfaces:**

- Consumes: `Signal`, `listRecentSignals` row mapping, `SignalTable` (including its optional `emptyMessage`), `getDeliveryViews`, `requireUser`.
- Produces:
  - `SIGNAL_PAGE_SIZE = 20`.
  - `toSignalPage(rows: Signal[], pageSize?: number): { items: Signal[]; nextCursor: number | null }`.
  - `parseCursor(raw: string | string[] | undefined): number | null` returns a positive safe integer or `null`.
  - `listSignalPage(input: { cursor: number | null; pageSize?: number }): Promise<{ items: Signal[]; nextCursor: number | null }>`.
  - `SignalPageNav({ nextCursor, invalidCursor }: { nextCursor: number | null; invalidCursor: boolean })`.

- [ ] **Step 1: Write the failing pagination tests**

`tests/unit/pagination.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { parseCursor, toSignalPage } from '@/features/signals/pagination'

const row = (seq: number) => ({ seq })

describe('parseCursor', () => {
  it.each([['12', 12], ['1', 1], ['9007199254740991', 9007199254740991]])('parses %s', (raw, expected) => {
    expect(parseCursor(raw)).toBe(expected)
  })
  it.each(['0', '-1', 'abc', '1.5', '', undefined, ['1', '2']])('rejects %s', (raw) => {
    expect(parseCursor(raw as string | string[] | undefined)).toBeNull()
  })
})

describe('toSignalPage', () => {
  it('uses the extra row only to prove another page exists', () => {
    const page = toSignalPage([11, 10, 9, 8].map(row) as never, 3)
    expect(page.items.map((item) => item.seq)).toEqual([11, 10, 9])
    expect(page.nextCursor).toBe(9)
  })
  it('returns no cursor when no extra row exists', () => {
    const page = toSignalPage([11, 10, 9].map(row) as never, 3)
    expect(page.nextCursor).toBeNull()
  })
})
```

`tests/unit/signal-page.test.tsx` renders `SignalPageNav` and asserts:

- With `nextCursor={41}`, it renders a real link named `Older Signals` with `href="/signals?cursor=41"`.
- With `nextCursor={null}` and `invalidCursor={false}`, it renders `That is the first signal.` and no link.
- With `invalidCursor={true}`, it renders `That page link was not valid, so this is the newest page.`

- [ ] **Step 2: Run the tests and see them fail**

Run: `npm test -- tests/unit/pagination.test.ts tests/unit/signal-page.test.tsx`
Expected: FAIL because the modules do not exist.

- [ ] **Step 3: Implement pagination and the page**

`parseCursor` treats arrays as invalid and uses `Number` plus `Number.isSafeInteger` after a `/^[1-9]\d*$/` check. `toSignalPage` slices to `pageSize`; `nextCursor` is the last shown item's `seq` when the input has more than `pageSize` rows.

`listSignalPage` uses the signed-in client, orders by `seq` descending, applies `.lt('seq', cursor)` only when the cursor is not `null`, and requests `pageSize + 1` rows. It passes the rows through `toSignalPage`.

`signals/page.tsx` is a Server Component. `searchParams` is a Promise in Next.js 16: read `const { cursor: rawCursor } = await searchParams`. Set `invalidCursor` when `rawCursor` is present and `parseCursor` returns `null`. Load the page with `parseCursor(rawCursor)`. Call `requireUser()`, then load delivery views for the returned signal IDs. Render the page heading, intro, `SignalTable` with `emptyMessage="No signals yet. The first one will appear here after a 1-hour bar closes through the channel."`, and `SignalPageNav`. Add `metadata = { title: 'Signals' }` and `export const dynamic = 'force-dynamic'` so cursor pages are not cached.

- [ ] **Step 4: Run tests and build**

Run: `npm test -- tests/unit/pagination.test.ts tests/unit/signal-page.test.tsx`
Expected: PASS.

Run: `npm run typecheck && npm run build`
Expected: both pass.

- [ ] **Step 5: Commit**

```bash
git add src/features/signals src/components/signal-page-nav.tsx src/app tests/unit/pagination.test.ts tests/unit/signal-page.test.tsx
git commit -m "add cursor-paginated signal history"
```

---

### Task 10: Telegram Link Flow, Bot Client, and Webhook

**Files:**

- Create: `src/features/alerts/action-types.ts`
- Create: `src/features/alerts/telegram.ts`, `src/features/alerts/providers.ts`
- Modify: `src/features/alerts/actions.ts` (create with only `createTelegramLink`; later tasks add actions)
- Create: `src/app/api/webhooks/telegram/route.ts`
- Test: `tests/unit/telegram.test.ts`, `tests/unit/providers.test.ts`, `tests/routes/telegram-webhook.test.ts`

**Interfaces:**

- Consumes: `getWebEnv`, `createAdminSupabaseClient`, `requireUser`, `generateToken`, `hashToken`, `buildTelegramStartLink` inputs.
- Produces:
  - `ActionResult<T> = { ok: true; data: T } | { ok: false; error: { code: string; message: string } }` in `action-types.ts`.
  - `TELEGRAM_LINK_TTL_MS = 10 * 60_000`.
  - `buildTelegramStartLink(botUsername: string, token: string): string`.
  - `parseStartToken(text: string | undefined): string | null`.
  - `processTelegramUpdate(update: TelegramUpdate, deps: TelegramUpdateDeps, now: Date): Promise<'linked' | 'expired' | 'chat_in_use' | 'ignored'>`.
  - `TelegramUpdateDeps = { claimUpdate(updateId: number): Promise<boolean>; redeem(input: { tokenHash: string; chatId: string; username: string | null; now: Date }): Promise<'linked' | 'invalid' | 'chat_in_use'> }`.
  - `AlertSendError extends Error` with `code: string` and `retryable: boolean`.
  - `sendTelegramMessage(chatId: string, text: string, options?: { token?: string; fetchImpl?: typeof fetch }): Promise<{ messageId: string }>`.
  - `createTelegramLink(): Promise<ActionResult<{ url: string }>>`.

- [ ] **Step 1: Write the failing Telegram unit tests**

`tests/unit/telegram.test.ts`:

- `buildTelegramStartLink('BellwetherBot', 'abc_DEF-123')` returns `https://t.me/BellwetherBot?start=abc_DEF-123`.
- `parseStartToken('/start abc_DEF-123')` returns `abc_DEF-123`; `/start@BellwetherBot abc_DEF-123` also works; `/start`, `hello`, and an oversized payload return `null`.
- `processTelegramUpdate` with a new update and a valid token calls `redeem` once and returns `linked`.
- A duplicate update (`claimUpdate` returns false) does not call `redeem` and returns `ignored`.
- A valid message whose token is invalid returns `expired`; a redeem result of `chat_in_use` returns `chat_in_use`.
- A non-start message is claimed and returns `ignored` without calling `redeem`.

`tests/unit/providers.test.ts` with fake `fetchImpl` and `{ token: 'test-bot-token', fetchImpl }`:

- A `200 { ok: true, result: { message_id: 77 } }` response returns `{ messageId: '77' }` and the request URL ends with `/sendMessage` and contains no `parse_mode` in the JSON body.
- A `429` and a `502` throw `AlertSendError` with `retryable: true`; a `400` throws with `retryable: false`.
- A fetch rejection throws `AlertSendError` with `retryable: true` and a message that does not include the bot token.
- A missing token (no option and no `TELEGRAM_BOT_TOKEN`) throws `AlertSendError` with code `telegram_not_configured` and does not call fetch.

- [ ] **Step 2: Write the failing webhook route tests**

`tests/routes/telegram-webhook.test.ts` mocks `processTelegramUpdate` and `sendTelegramMessage` at module boundaries. Build a `NextRequest` with JSON `{ update_id: 1, message: { chat: { id: 99 }, from: { username: 'trader' }, text: '/start token123' } }`.

- Missing or wrong `X-Telegram-Bot-Api-Secret-Token` returns `401` and never calls `processTelegramUpdate`.
- A correct secret and `linked` outcome returns `200` and sends `Connected. Bellwether alerts will arrive in this chat.` to chat `99`.
- `expired` sends the expired-link reply; `chat_in_use` sends the chat-in-use reply; `ignored` sends nothing.
- A send failure after a successful link still returns `200`.

Use the test environment's Telegram secret and bot token; never call the real Bot API.

- [ ] **Step 3: Run the tests and see them fail**

Run: `npm test -- tests/unit/telegram.test.ts tests/unit/providers.test.ts tests/routes/telegram-webhook.test.ts`
Expected: FAIL because the modules do not exist.

- [ ] **Step 4: Implement the Telegram client and update logic**

`sendTelegramMessage` takes the bot token from `options?.token`, falling back to `process.env.TELEGRAM_BOT_TOKEN`. Both web and worker env schemas require that variable (Task 7), so each caller passes its parsed `telegramBotToken` value. When neither is present it throws `AlertSendError('telegram_not_configured', false)` before calling fetch. Build the URL with `https://api.telegram.org/bot${token}/sendMessage`, send JSON `{ chat_id, text, disable_web_page_preview: true }` with a 10-second timeout, and never log the URL. Map 429 and 5xx to retryable errors; map other non-2xx and invalid response bodies to non-retryable errors except thrown fetch/abort errors, which are retryable.

`processTelegramUpdate` validates the payload shape before calling deps. Claim the update first, parse `/start` with `parseStartToken`, and only then hash and redeem. `claimUpdate` uses `.upsert({ provider: 'telegram', event_id: String(update_id) }, { onConflict: 'provider,event_id', ignoreDuplicates: true }).select('event_id')`; a returned row means the update is new, and an empty result means it is a duplicate. `redeem` calls the `redeem_telegram_link` RPC with `p_token_hash`, `p_chat_id`, `p_username`, and `p_now`.

`createTelegramLink` is in `src/features/alerts/actions.ts` with `'use server'` at the top. It calls `requireUser()`, deletes the user's previous unconsumed link tokens, inserts a new token row with `expires_at = new Date(Date.now() + TELEGRAM_LINK_TTL_MS)`, and returns `{ ok: true, data: { url: buildTelegramStartLink(getWebEnv().telegramBotUsername, token) } }`. It stores only `hashToken(token)`. The action file may export only async functions; types and constants live in `action-types.ts`.

- [ ] **Step 5: Implement the webhook route**

The route compares the secret header in constant time and returns `401` on a mismatch. Parse JSON; invalid JSON returns `400`. Build admin-backed deps and call `processTelegramUpdate`. Send the matching reply when the outcome is not `ignored`. Wrap the reply send in `try/catch` and log only a safe event and chat ID or generic error code; the route always returns `200` after a verified, parsed update unless the request was a duplicate with no work. Keep `/api/webhooks/telegram` excluded from the session proxy matcher.

- [ ] **Step 6: Run tests and typecheck**

Run: `npm test -- tests/unit/telegram.test.ts tests/unit/providers.test.ts tests/routes/telegram-webhook.test.ts`
Expected: PASS.

Run: `npm run typecheck`
Expected: no errors.

- [ ] **Step 7: Commit**

```bash
git add src/features/alerts src/app/api tests/unit/telegram.test.ts tests/unit/providers.test.ts tests/routes/telegram-webhook.test.ts
git commit -m "add Telegram bot client, linking flow, and verified webhook"
```

---

### Task 11: SMS Verification and Twilio Status Callbacks

**Files:**

- Create: `src/features/alerts/sms.ts`, `src/features/alerts/twilio-status.ts`
- Modify: `src/features/alerts/action-types.ts`, `src/features/alerts/providers.ts`, `src/features/alerts/actions.ts`
- Create: `src/app/api/webhooks/twilio/status/route.ts`
- Test: `tests/unit/sms.test.ts`, `tests/unit/providers.test.ts` (extend), `tests/routes/twilio-status.test.ts`

**Interfaces:**

- Consumes: `getWebEnv`, `createAdminSupabaseClient`, `requireUser`, `generateSmsCode` inputs, `generateToken` patterns, `encryptPii`, `hashOtp`, `safeEqualHex`, reply templates from Task 5.
- Produces:
  - Constants: `SMS_CODE_TTL_MS = 10 * 60_000`, `SMS_CODE_MAX_ATTEMPTS = 5`, `SMS_RATE_WINDOW_MS = 15 * 60_000`, `SMS_RATE_LIMIT = 3`.
  - `generateSmsCode(): string` returns six digits, left-padded with zeros.
  - `canRequestSmsCode(recentCount: number): boolean` is true when `recentCount < SMS_RATE_LIMIT`.
  - `TwilioCreateMessage = (input: { to: string; body: string; messagingServiceSid: string; statusCallback: string }) => Promise<{ sid: string }>`.
  - `createTwilioSender(config: TwilioConfig, statusCallbackUrl: string, createMessage?: TwilioCreateMessage): (to: string, body: string) => Promise<{ messageId: string }>`.
  - `mapTwilioStatus(status: string): 'sent' | 'delivered' | 'failed' | 'ignore'`.
  - `allowedCurrentStatuses(target: 'sent' | 'delivered' | 'failed'): Array<'sent' | 'delivered'>`.
  - Zod schemas in `action-types.ts`: `smsCodeRequestSchema = z.object({ phone: e164PhoneSchema }).strict()` and `smsCodeVerifySchema = z.object({ code: smsCodeSchema }).strict()`.
  - Server actions: `sendSmsCode(input: { phone: string }): Promise<ActionResult<{ last4: string }>>`; `verifySmsCode(input: { code: string }): Promise<ActionResult<{ last4: string }>>`.

- [ ] **Step 1: Write the failing SMS unit tests**

`tests/unit/sms.test.ts`:

- `generateSmsCode()` always matches `/^\d{6}$/`. Generate 100 codes and assert at least one starts with `0` or mock `randomInt` to prove the padding branch; a deterministic test with mocked `randomInt` returning `42` must yield `'000042'`.
- `canRequestSmsCode(2)` is true; `canRequestSmsCode(3)` and `canRequestSmsCode(10)` are false.
- `mapTwilioStatus` maps `sent` to `sent`, `delivered` to `delivered`, `failed` and `undelivered` to `failed`, and `accepted`, `queued`, `sending`, `read`, and `unknown` to `ignore`.
- `allowedCurrentStatuses('sent')` equals `['sent']`; `allowedCurrentStatuses('delivered')` equals `['sent', 'delivered']`; `allowedCurrentStatuses('failed')` equals `['sent']`. This is the out-of-order guard: a late `sent` callback cannot touch a `delivered` or `failed` row, and a late `failed` cannot overwrite `delivered`.

Extend `tests/unit/providers.test.ts`:

- `createTwilioSender` passes `to`, `body`, `messagingServiceSid`, and the status callback URL to the injected `createMessage`, and returns `{ messageId: 'SM123' }` for `{ sid: 'SM123' }`.
- A thrown error with `status: 503` or `status: 429` becomes `AlertSendError` with `retryable: true`; `status: 400` becomes `retryable: false`; an error without a status becomes retryable. Assert the error message does not contain the auth token.

- [ ] **Step 2: Write the failing Twilio status webhook tests**

`tests/routes/twilio-status.test.ts` mocks `twilio.validateRequest` and the admin client's RPC/update boundary. Build form requests with `Content-Type: application/x-www-form-urlencoded` containing `MessageSid=SM123&MessageStatus=delivered`.

- Invalid signature: `403`, no database work.
- Missing `MessageSid` or `MessageStatus`: `400`.
- Valid `delivered` event for a new event ID: `204`, and the update targets `delivered` with allowed current statuses `['sent', 'delivered']` for provider message ID `SM123`.
- The same event ID sent twice: the second request returns `204` and performs no second update.
- Valid `queued` event: `204`, event recorded, no status update.

- [ ] **Step 3: Run the tests and see them fail**

Run: `npm test -- tests/unit/sms.test.ts tests/unit/providers.test.ts tests/routes/twilio-status.test.ts`
Expected: FAIL because the SMS modules, sender, and route parts do not exist.

- [ ] **Step 4: Implement SMS helpers, the Twilio sender, and the two actions**

`src/features/alerts/sms.ts` uses `randomInt(0, 1_000_000)` and `String(value).padStart(6, '0')` in `generateSmsCode`. Keep the pure functions here; database and Twilio work belongs in actions.

`createTwilioSender` in `providers.ts` defaults `createMessage` to a function that lazily creates `twilio(config.accountSid, config.authToken)` and calls `.messages.create({ to, body, messagingServiceSid, statusCallback: statusCallbackUrl })`. It maps every thrown error through a shared `toAlertSendError` helper using the status rules in Task 10. Keep the Twilio SDK out of every client bundle: this file is imported only by server actions and the worker.

`sendSmsCode` in `actions.ts` (inside the existing `'use server'` file):

1. Parse `{ phone }` with `smsCodeRequestSchema`; return `invalid_phone` with `That phone number does not look right. Check it and try again.` on failure.
2. Call `requireUser()`. Return `sms_unavailable` with `SMS is not set up yet. Use Telegram for now.` when `getWebEnv().twilio` is `null`.
3. Count the user's `sms_verification_codes` rows with `created_at >= now - SMS_RATE_WINDOW_MS` using `select('id', { count: 'exact', head: true })` filtered by `user_id`. If `canRequestSmsCode(count ?? 0)` is false, return `rate_limited` with `You requested too many codes. Wait 15 minutes and try again.`
4. Encrypt the phone with the PII key, generate a code, hash it with `hashOtp(user.id, code)`, insert the pending code row with `expires_at = now + SMS_CODE_TTL_MS`, and send the exact code message through the Twilio sender. Use `new URL('/api/webhooks/twilio/status', env.appUrl).toString()` as the callback URL.
5. On send failure, set `consumed_at` on the code row and return `send_failed` with `We could not send the text. Try again in a moment.` Do not return the provider error.
6. On success return `{ ok: true, data: { last4 } }`.

`verifySmsCode`:

1. Parse `{ code }` with `smsCodeVerifySchema`; return `invalid_code` with `Enter the 6-digit code from the text message.` on failure.
2. Call `requireUser()`. Return `sms_unavailable` as above when Twilio is not configured.
3. Load the newest unconsumed code for the user, ordered by `created_at` descending. No row: `invalid_code` with `Request a new code.` Expired: `expired_code` with `That code has expired. Send a new code.` At 5 or more attempts: `too_many_attempts` with `Too many tries. Send a new code.`
4. Compare `hashOtp(user.id, code)` with the stored hash using `safeEqualHex`. On a mismatch, increment `attempts` only when the stored value still matches the read value. If the new count is 5 or more, return `too_many_attempts`; otherwise return `invalid_code` with `That code does not match. Check it and try again.`
5. On a match, call `activate_sms_destination` with the code row's ID, the session user ID, and the stored ciphertext and last four digits. If it returns false, return `expired_code` with `That code is no longer valid. Request a new code.` On true, return `{ ok: true, data: { last4 } }`.

Never update `sms_destinations` before the code matches. Never accept a phone number or user ID from the verify form.

- [ ] **Step 5: Implement the Twilio status webhook**

Read the raw form data with `await request.formData()` and convert to a plain `Record<string, string>` of string values. Verify the signature using `twilio.validateRequest(env.twilio.authToken, signature, callbackUrl, params)`, where `callbackUrl` is built from `APP_URL` exactly as in Step 4. Return `403` on failure and `400` when the required fields are missing.

Use `.upsert({ provider: 'twilio', event_id: `${messageSid}:${status}` }, { onConflict: 'provider,event_id', ignoreDuplicates: true }).select('event_id')` on `webhook_events`. If no row comes back, return `204` without updating. Map the status with `mapTwilioStatus`. For `ignore`, return `204`. For a target, update `deliveries` where `provider_message_id = messageSid` and `status` is in `allowedCurrentStatuses(target)`. Set `status = target`, `updated_at = now`, and for `failed` set `last_error = `twilio:${errorCode ?? 'unknown'}``. Never set a raw Twilio error message or phone number. Return `204` after the update.

If `APP_URL` or the Twilio config is missing, return `503` with no details. Exclude `/api/webhooks/twilio/status` from the session proxy matcher, as already set in Task 7.

- [ ] **Step 6: Run tests and typecheck**

Run: `npm test -- tests/unit/sms.test.ts tests/unit/providers.test.ts tests/routes/twilio-status.test.ts`
Expected: PASS.

Run: `npm run typecheck`
Expected: no errors.

- [ ] **Step 7: Commit**

```bash
git add src/features/alerts src/app/api tests/unit/sms.test.ts tests/unit/providers.test.ts tests/routes/twilio-status.test.ts
git commit -m "add SMS verification and signed Twilio delivery callbacks"
```

---

### Task 12: Scan and Dispatch Worker

**Files:**

- Create: `src/lib/log.ts`
- Create: `src/features/worker/scan.ts`, `src/features/worker/dispatch.ts`, `src/features/worker/loop.ts`, `src/features/worker/supabase-store.ts`, `src/features/worker/main.ts`
- Modify: `package.json` (confirm scripts `worker` = `tsx src/features/worker/main.ts`, `worker:once` = `tsx src/features/worker/main.ts --once`)
- Test: `tests/unit/worker-scan.test.ts`, `tests/unit/worker-dispatch.test.ts`, `tests/unit/worker-loop.test.ts`

**Interfaces:**

- Consumes: `StrategyDefinition`, `MarketDataProvider`, `ACTIVE_STRATEGY`, `createDerivProvider`, `Signal`, `StrategyCandidate`, `AlertMessageSignal`, `renderTelegramMessage`, `renderSmsMessage`, `sendTelegramMessage`, `createTwilioSender`, `getWorkerEnv`, `createAdminSupabaseClient`, `decryptPii`, `isScanDue`.
- Produces:
  - `SignalStore = { saveSignal(candidate: StrategyCandidate): Promise<Signal>; enqueueDeliveries(signalId: string): Promise<number>; recordScanRun(input: ScanRunInput): Promise<void> }`.
  - `ScanRunInput = { startedAt: Date; finishedAt: Date; status: 'succeeded' | 'failed'; barOpenTime: Date | null; signalId: string | null; message: string | null }`.
  - `ScanDeps = { strategy: StrategyDefinition; market: MarketDataProvider; store: SignalStore }`.
  - `runScan(deps: ScanDeps, now: Date): Promise<{ status: 'succeeded' | 'failed'; signalId: string | null; barOpenTime: Date | null }>`.
  - `ClaimedDelivery = { id: string; signalId: string; userId: string; channel: 'telegram' | 'sms'; attemptCount: number }`.
  - `DeliveryContext = { delivery: ClaimedDelivery; signal: AlertMessageSignal; destination: { kind: 'telegram'; chatId: string } | { kind: 'sms'; phoneE164: string } | null }`.
  - `DeliveryStore = { recoverStale(now: Date): Promise<void>; claimDue(now: Date, limit: number): Promise<ClaimedDelivery[]>; loadContext(delivery: ClaimedDelivery): Promise<DeliveryContext>; markSent(id: string, providerMessageId: string, now: Date): Promise<void>; markPending(id: string, error: string, nextAttemptAt: Date, now: Date): Promise<void>; markFailed(id: string, error: string, now: Date): Promise<void> }`.
  - `DispatchDeps = { store: DeliveryStore; sendTelegram(chatId: string, text: string): Promise<{ messageId: string }>; sendSms(phoneE164: string, text: string): Promise<{ messageId: string }>; now: () => Date }`.
  - `retryDelayMs(attemptCount: number): number | null` returns 60,000 / 300,000 / 900,000 / 3,600,000 for attempts 1 to 4 and `null` otherwise.
  - `dispatchDue(deps: DispatchDeps, now: Date, limit?: number): Promise<{ sent: number; retried: number; failed: number }>`.
  - `nextTickDelay(now: Date): number` returns milliseconds until the next minute plus 5 seconds.
  - `logEvent(level: 'info' | 'error', event: string, fields: Record<string, string | number | boolean | null>): void` writes one JSON line to `console`.

- [ ] **Step 1: Write the failing scan tests**

Use a fake `SignalStore`, a fake `MarketDataProvider` whose `fetchClosedBars` is a `vi.fn()`, `ACTIVE_STRATEGY`, and real strategy fixtures from Task 2.

- A valid breakout fixture: the market is called with `ACTIVE_STRATEGY.instrument`, `ACTIVE_STRATEGY.timeframe`, and `now`; `saveSignal` is called once with a candidate whose `strategyVersion` is `ACTIVE_STRATEGY.version`; `enqueueDeliveries` is called once with the saved ID; `recordScanRun` receives `status: 'succeeded'`, `signalId`, and the bar open time; the return matches.
- No setup: `saveSignal` and `enqueueDeliveries` are not called; `recordScanRun` receives `succeeded`, `signalId: null`, `barOpenTime: null`.
- An existing signal (fake `saveSignal` resolves to an existing signal): `enqueueDeliveries` is still called once, covering the crash-between-insert-and-enqueue case.
- `fetchClosedBars` throws `new Error('provider down with secret-looking text')`: `recordScanRun` receives `failed` with `message: 'market_data_unavailable'`, the function resolves to `failed` and does not throw, and the raw error text and API key do not appear in the recorded message.
- `enqueueDeliveries` throws after a successful save: record a failed run with `message: 'enqueue_failed'`; the signal insert itself is not rolled back.

- [ ] **Step 2: Write the failing dispatch tests**

- `retryDelayMs(1)` is 60,000; `(2)` 300,000; `(3)` 900,000; `(4)` 3,600,000; `(5)` and `(0)` are `null`.
- Telegram success: `loadContext` returns an enabled Telegram destination; `sendTelegram` receives the chat ID and exact Telegram template; `markSent` receives the provider message ID.
- SMS success: same with `sendSms`, the phone in E.164, and the exact SMS template.
- Disabled or missing destination (`destination: null`): no sender is called; `markFailed` receives `'channel_unavailable'`. This pins Review Focus 4.
- `loadContext` throws: no sender is called; `markFailed` receives `'destination_unavailable'`; the next claimed delivery is still processed. This covers an unreadable ciphertext or a missing row without stopping the batch.
- Retryable `AlertSendError` at attempt count 1: `markPending` is called with the safe error code and `now + 60_000`; at attempt count 5: `markFailed` is called and no retry is scheduled.
- Non-retryable `AlertSendError` at attempt count 1: `markFailed` is called immediately.
- Unexpected non-`AlertSendError` throw: treated as retryable with code `'unexpected_send_error'`, so a transient bug does not permanently drop an alert.
- `dispatchDue` with an empty queue returns zero counts and still calls `recoverStale(now)` first.

- [ ] **Step 3: Write the failing loop tests**

`tests/unit/worker-loop.test.ts`:

- `nextTickDelay(new Date('2026-12-29T14:16:10.000Z'))` is 55,000.
- `nextTickDelay(new Date('2026-12-29T14:16:55.000Z'))` is 10,000.
- `nextTickDelay(new Date('2026-12-29T14:16:05.000Z'))` is 60,000.
- `logEvent('info', 'scan_finished', { scanStatus: 'succeeded', count: 0 })` writes one valid JSON line containing the event, level, and fields, and the output has no undefined keys.

- [ ] **Step 4: Run the tests and see them fail**

Run: `npm test -- tests/unit/worker-scan.test.ts tests/unit/worker-dispatch.test.ts tests/unit/worker-loop.test.ts`
Expected: FAIL because the worker modules do not exist.

- [ ] **Step 5: Implement scan and dispatch orchestration**

`runScan`:

1. Capture `startedAt` from the injected `now`.
2. Call `deps.market.fetchClosedBars(deps.strategy.instrument, deps.strategy.timeframe, now)` and then `deps.strategy.evaluate(bars)`.
3. When a candidate exists, call `saveSignal(candidate)` and then `enqueueDeliveries(signal.id)` unconditionally. Do not check whether the signal was newly inserted.
4. Record a succeeded run with the bar open time and signal ID.
5. In a `try/catch`, record a failed run and return `failed`. Map market-data errors to `'market_data_unavailable'`; map enqueue errors after a save to `'enqueue_failed'`; map other errors to `'scan_failed'`. Never store `error.message` in `scan_runs.message`. Return `failed` rather than throwing, unless recording the run itself fails.

`dispatchDue`:

1. Call `deps.store.recoverStale(now)`.
2. Claim up to `limit ?? 50` deliveries with `claimDue(now, limit)`.
3. For each claimed delivery, call `loadContext` inside `try/catch`. If it throws, call `markFailed(delivery.id, 'destination_unavailable', deps.now())` and continue. If `destination` is `null` or its kind does not match the delivery channel, call `markFailed(delivery.id, 'channel_unavailable', deps.now())` and continue.
4. Pick the renderer and sender by channel. Send outside the database transaction.
5. On success, call `markSent(delivery.id, result.messageId, deps.now())`. On `AlertSendError`, use `delay = retryDelayMs(delivery.attemptCount)`. If `error.retryable` and `delay !== null`, call `markPending(delivery.id, error.code, new Date(deps.now().getTime() + delay), deps.now())`; otherwise call `markFailed(delivery.id, error.code, deps.now())`. Any other thrown value follows the retryable path with code `'unexpected_send_error'`.
6. Continue through the batch even if one mark call throws? No: let a database failure reject the tick so the loop logs it, but process each claimed item inside its own `try/catch` for database marking so one bad row does not skip the rest of the batch. Log each result with IDs and safe codes only.

`logEvent` writes `JSON.stringify({ time: new Date().toISOString(), level, event, ...fields })` with `console.info` for info and `console.error` for error. Callers pass only safe fields.

- [ ] **Step 6: Implement the Supabase store, loop, and entrypoint**

`supabase-store.ts` exports `createSupabaseSignalStore(client, nowFn)` and `createSupabaseDeliveryStore(client, env)` (or equivalent factories) that implement the interfaces above with `createAdminSupabaseClient()`.

- `saveSignal`: insert the mapped row and `.select().single()`. On error code `23505`, select the existing row by the four unique columns and return it. Any other error throws.
- `enqueueDeliveries`: call `rpc('enqueue_signal_deliveries', { p_signal_id })` and return the numeric result.
- `recordScanRun`: insert into `scan_runs`.
- `recoverStale`: cutoff is `now - 5 minutes`. First update `sending` rows with `attempt_count >= 5` and `updated_at < cutoff` to `failed` with `last_error = 'worker_interrupted'`. Then update `sending` rows with `attempt_count < 5` and `updated_at < cutoff` to `pending` with `next_attempt_at = now`. Use `.select('id')` and log only counts.
- `claimDue`: call `rpc('claim_deliveries', { p_limit: limit })` and map rows to `ClaimedDelivery`.
- `loadContext`: load the signal, then the current preference row, then the current destination. For Telegram, return `null` when the preference is off or no link exists. For SMS, return `null` when the preference is off or no verified destination exists. Decrypt the phone only for an enabled SMS delivery; catch decryption errors and throw a safe error that `dispatchDue` maps to `destination_unavailable`. Never return an old destination stored on the delivery; there is none.
- `markSent`, `markPending`, `markFailed`: update one row by `id` with the fields described in section 5.3 and `updated_at = now`. `markPending` sets `status = 'pending'`, `next_attempt_at`, and `last_error`. `markFailed` sets `status = 'failed'` and `last_error`. `markSent` sets `status = 'sent'`, `provider_message_id`, and clears `last_error`.

`loop.ts` exports `nextTickDelay` and `runTick({ scan, dispatch, now })`, where `scan` and `dispatch` are async functions. `runTick` runs scan only when `isScanDue(now)`, then always runs dispatch, catching and logging each failure separately so one failure does not skip the other. `main.ts` parses `--once`, builds env once with `getWorkerEnv()`, exits with a non-zero code and a safe message when env is invalid, wires the admin client, `ACTIVE_STRATEGY`, a market provider (`createDerivProvider()`), Telegram sender, and Twilio sender (only when configured), then runs one tick or loops with `setTimeout` using `nextTickDelay`. Build the scan dependency as `runScan({ strategy: ACTIVE_STRATEGY, market, store }, now)`. Changing the active strategy or provider is a wiring change in `main.ts`, not a change in `scan.ts`. Handle `SIGTERM` and `SIGINT` by setting a stop flag; do not start another tick after the flag is set. Build the Telegram sender as `(chatId, text) => sendTelegramMessage(chatId, text, { token: env.telegramBotToken })`. When Twilio is configured, build the SMS sender with `createTwilioSender(env.twilio, callbackUrl)`. If Twilio is not configured, the SMS sender still exists but throws `AlertSendError('sms_unavailable', false)`; enabled SMS deliveries can only exist when Twilio was configured, so the dispatcher marks them failed safely instead of crashing.

- [ ] **Step 7: Run tests and typecheck**

Run: `npm test -- tests/unit/worker-scan.test.ts tests/unit/worker-dispatch.test.ts tests/unit/worker-loop.test.ts`
Expected: PASS.

Run: `npm run typecheck`
Expected: no errors.

When local Supabase and real test credentials are available, run `npm run worker:once` with the worker env and confirm one JSON log line for dispatch and, on a scan minute, one for the scan. `scan_runs` should show the result and the process should exit 0. If credentials are absent, state that this live check was not run.

- [ ] **Step 8: Commit**

```bash
git add package.json src/lib/log.ts src/features/worker tests/unit/worker-scan.test.ts tests/unit/worker-dispatch.test.ts tests/unit/worker-loop.test.ts
git commit -m "add signal scan and alert dispatch worker"
```

---

### Task 13: Alerts Page and Channel Controls

**Files:**

- Create: `src/components/telegram-panel.tsx`, `src/components/sms-panel.tsx`, `src/components/channel-controls.tsx`
- Modify: `src/features/alerts/action-types.ts`, `src/features/alerts/actions.ts`, `src/app/(app)/alerts/page.tsx`
- Test: `tests/unit/alerts-ui.test.tsx`

**Interfaces:**

- Consumes: `getAlertSettings`, `requireUser`, `createTelegramLink`, `sendSmsCode`, `verifySmsCode`, `ActionResult`, `SMS_CODE_TTL_MS`.
- Produces:
  - Server actions added to `actions.ts`: `disconnectTelegram(): Promise<ActionResult<{ disconnected: true }>>`; `setChannelEnabled(input: { channel: 'telegram' | 'sms'; enabled: boolean }): Promise<ActionResult<{ channel: 'telegram' | 'sms'; enabled: boolean }>>`.
  - `SetChannelEnabledInput = { channel: 'telegram' | 'sms'; enabled: boolean }`; `setChannelEnabledSchema = z.object({ channel: z.enum(['telegram', 'sms']), enabled: z.boolean() }).strict()` in `action-types.ts`.
  - Client-safe action prop types in `action-types.ts`, so client components never import the `'use server'` module for types:
    - `TelegramPanelActions = { createLink: () => Promise<ActionResult<{ url: string }>>; disconnect: () => Promise<ActionResult<{ disconnected: true }>>; setEnabled: (input: SetChannelEnabledInput) => Promise<ActionResult<SetChannelEnabledInput>> }`.
    - `SmsPanelActions = { sendCode: (input: { phone: string }) => Promise<ActionResult<{ last4: string }>>; verifyCode: (input: { code: string }) => Promise<ActionResult<{ last4: string }>>; setEnabled: (input: SetChannelEnabledInput) => Promise<ActionResult<SetChannelEnabledInput>> }`.
  - `TelegramPanel` props: `{ settings: AlertSettings['telegram']; botUsername: string; actions: TelegramPanelActions; navigate?: (url: string) => void }`.
  - `SmsPanel` props: `{ settings: AlertSettings['sms']; available: boolean; actions: SmsPanelActions }`.

- [ ] **Step 1: Write the failing Alerts UI tests**

`tests/unit/alerts-ui.test.tsx` passes fake async action functions that resolve to scripted `ActionResult` values. It must assert:

- Telegram not connected: shows `Not Connected`, a `Connect Telegram` button, and no Turn Off or Disconnect button. Clicking Connect with a resolved `{ ok: true, data: { url: 'https://t.me/BellwetherBot?start=t' } }` shows the instruction to press Start in Telegram and return to refresh. Do not navigate jsdom to the external URL; inject a `navigate` prop defaulting to `window.location.assign` so the test can assert the URL.
- Telegram connected and enabled: shows `Connected`, the bot username, `Turn Telegram Alerts Off`, and `Disconnect Telegram`. Clicking Disconnect shows the inline confirmation `Disconnect Telegram? Alerts stop until you connect again.`; clicking Cancel restores the buttons without calling the action; clicking Disconnect in the confirmation calls the action once.
- A failed `setEnabled` (for example `channel_not_ready`) keeps the old status and shows the returned error message in a live region.
- SMS unavailable: shows `Not Available` and `SMS is not set up yet. Use Telegram for now.` and renders no phone or code input.
- SMS available and unverified: shows the phone input with label `Phone Number`, the `Send Code` button, and after a code-send result the message `Code sent to the number ending in 0123. It expires in 10 minutes.` plus a six-digit code input with label `6-Digit Code` and a `Verify Phone` button.
- SMS verified: shows `Phone ending in 0123`, `Turn SMS Alerts Off`, and `Change Number`. Clicking Change Number reveals the phone and code forms.
- A failed verify shows the returned message in a live region and keeps focus on, or returns focus to, the code input.

- [ ] **Step 2: Run the tests and see them fail**

Run: `npm test -- tests/unit/alerts-ui.test.tsx`
Expected: FAIL because the components and remaining actions do not exist.

- [ ] **Step 3: Implement the remaining server actions**

Add `disconnectTelegram` and `setChannelEnabled` to the existing `'use server'` actions file. Parse `setChannelEnabled` with `setChannelEnabledSchema` from `action-types.ts`. Always call `requireUser()`. Never accept a user ID.

`disconnectTelegram`: delete the caller's row from `telegram_links` filtered by `user_id`, then update the caller's `alert_preferences` row to `telegram_enabled = false`. Return `{ ok: true, data: { disconnected: true } }`. If either write fails, return an `action_failed` error with `We could not disconnect Telegram. Try again.`

`setChannelEnabled`: when enabling Telegram, first confirm a `telegram_links` row exists for the caller; if not, return `channel_not_ready` with `Connect Telegram first, then turn alerts on.` When enabling SMS, confirm a `sms_destinations` row exists; if not, return `channel_not_ready` with `Verify your phone first, then turn SMS alerts on.` Turning a channel off always succeeds for a signed-in user. Update the caller's preference row filtered by `user_id` and return the new state. Use the admin client only after `requireUser()`, with the user ID taken from the session.

- [ ] **Step 4: Implement the Alerts components and page**

Follow the visual spec sections 4.4 and 5. Both panels are client components. They receive actions as props so component tests can inject fakes and so the server page can pass server actions directly.

`TelegramPanel` uses a pending state only while a request is in flight. Connect calls `actions.createLink()`, shows an error in a live region on failure, and on success shows the note and calls the injected `navigate(url)`. `ChannelControls` is a small shared client component for the Turn On/Off button and is used by both panels. The disconnect confirmation is inline, moves focus to its prompt, and calls `actions.disconnect()` only on the second click. After a successful toggle or disconnect, call `router.refresh()` so the Server Component re-renders `settings`.

`SmsPanel` uses two forms with labels, `type="tel"` and `inputMode="numeric"`, `autoComplete="tel"` and `"one-time-code"`, and `useActionState` or an equivalent pending pattern. Do not use `autoFocus`. The submit button stays enabled until submission starts and shows `Sending Code…` or `Verifying…` while pending. On success, call `router.refresh()` and show the success state immediately so the section does not flash back to the old state. `Change Number` toggles a local editing state that reveals the forms while keeping the verified number visible until a new code succeeds. Render returned error messages in an `aria-live="polite"` region with `aria-describedby` on the relevant input, and move focus to the first invalid field after an error.

`alerts/page.tsx` stays a Server Component. Call `requireUser()`, `getAlertSettings(user.id)`, and `getWebEnv().telegramBotUsername`. Pass `{ createLink: createTelegramLink, disconnect: disconnectTelegram, setEnabled: setChannelEnabled }` to `TelegramPanel` and `{ sendCode: sendSmsCode, verifyCode: verifySmsCode, setEnabled: setChannelEnabled }` to `SmsPanel`. Add `metadata = { title: 'Alerts' }` and `export const dynamic = 'force-dynamic'`. Use the exact section headings, introductions, statuses, empty copy, and button labels from the visual spec.

- [ ] **Step 5: Run tests, typecheck, and build**

Run: `npm test -- tests/unit/alerts-ui.test.tsx`
Expected: PASS.

Run: `npm run typecheck && npm run build`
Expected: both pass.

- [ ] **Step 6: Commit**

```bash
git add src/components src/features/alerts src/app tests/unit/alerts-ui.test.tsx
git commit -m "add Alerts page with Telegram and SMS channel controls"
```

---

### Task 14: Interface Review, Setup Guide, and Final Gate

**Files:**

- Create: `README.md`
- Modify: `.env.example` (final variable list)
- Modify: any UI file with a finding from the guidelines review

**Interfaces:**

- Consumes: every earlier task.
- Produces: an operator setup guide and a UI that passes the bundled web guidelines review.

- [ ] **Step 1: Review the UI against the bundled web guidelines**

Read the bundled `references/command.md` from the `web-design-guidelines` skill. Review every file matching `src/app/**/*.tsx` and `src/components/*.tsx` against its rules and against the visual spec section 6. Record findings as `file:line` and fix each one. Pay special attention to icon-only controls, labels, live regions, focus-visible styles, link versus button semantics, `transition: all`, `outline-none`, missing `aria-hidden` on decorative marks, and hardcoded date or number formatting. Re-run the affected component tests after fixes.

- [ ] **Step 2: Check the pages in a browser**

Start the web app with the preview controls and check `/login`, `/watch`, `/signals`, and `/alerts` at 320px, 768px, and 1440px widths. Use keyboard only for one full flow on Alerts: connect button, disconnect confirmation, phone form, code form, toggles. Turn on reduced motion in the browser emulation and confirm the ticket does not move. Zoom to 200% and confirm prices are not clipped. If a realistic signed-in state is not available, use local Supabase and seeded rows, not production credentials. Record what was checked. If the browser check cannot run, say so in the final report and list the checks for the user.

- [ ] **Step 3: Write the README**

The README must cover, in this order:

1. What Bellwether does, the strategy in one short table, the no-broker/no-advice statement, and how to add or switch a strategy version safely (new definition plus registry entry; never edit a live version).
2. Prerequisites: Node 24, npm, Docker for local Supabase, a Telegram bot, and optional Twilio credentials. The Deriv public market-data feed needs no key or account.
3. Install and env setup with `cp .env.example .env` and a table matching section 11.1 of the spec. Explain how to generate `PII_ENCRYPTION_KEY` and `TELEGRAM_WEBHOOK_SECRET` with `openssl rand -base64 32` and `openssl rand -hex 32`. Never show a real key.
4. Supabase setup: `npx supabase start`, `npm run db:reset`, `npm run db:types`; for a hosted project, link it, push migrations, add the local and production `/auth/callback` redirect URLs, set the Site URL to `APP_URL`, and configure custom SMTP for production. Explain that the login email must land on `/auth/callback` with a `code`.
5. Telegram setup: create a bot with BotFather, set the username and token, expose the app over public HTTPS, and set the webhook with `setWebhook` using `url = APP_URL + '/api/webhooks/telegram'`, `secret_token = TELEGRAM_WEBHOOK_SECRET`, and `allowed_updates = ['message']`. Show a command that uses environment variables, not a pasted token.
6. Twilio setup: create a Messaging Service with an SMS-capable sender, set the three variables, and set the sender's geo permissions for the countries you support. Explain that the status callback URL is set automatically by the app and must match `APP_URL`.
7. Running locally: `npm run dev` for the web app and `npm run worker` in a second terminal; `npm run worker:once` for one tick. Explain that the worker must run continuously for alerts and retries.
8. Production shape: build once, run the web process with `npm run start`, and run the worker as a second long-running Node service with the same Supabase, PII, Telegram, and Twilio values. The worker needs outbound WebSocket access to `wss://api.derivws.com`. Do not use Vercel Cron for this schedule. `APP_URL` must be the public HTTPS origin.
9. Operations: what `scan_runs` and delivery states mean; how to recover a stuck delivery (the worker does it after 5 minutes); how to rotate the Telegram webhook secret (set a new webhook with the new secret and update the env); how to rotate Twilio credentials; and that changing `PII_ENCRYPTION_KEY` makes stored phone numbers unreadable, so users must verify again after a key change.
10. Manual release checklist: magic link, Telegram link and live alert, Twilio test SMS and `delivered` callback, one forced test signal in a non-production environment, repeated webhook delivery, and the final gate commands.

- [ ] **Step 4: Run the full gate**

Run each command and keep its exit status:

```bash
npm run typecheck
npm run lint
npm test
npm run build
```

Expected: all four exit 0. If Docker is available, also run `npm run db:test` and expect all pgTAP assertions to pass. Do not hide a failure by relaxing a test, skipping an assertion, or disabling a lint rule without documenting why.

- [ ] **Step 5: Check the plan against the spec one last time**

Confirm that every route in spec section 9.1 exists, every action in section 10 exists with the same error codes, every environment variable in section 11.1 is parsed and documented, and both Review Focus tests and UI checklist items are covered. Fix any gap before committing.

- [ ] **Step 6: Commit**

```bash
git add README.md .env.example src
```

Commit with a message such as `docs: add setup guide and finish interface review`, using the repository's commit footer rules.

---

## Plan Self-Check

- **Spec coverage:** Scope, strategy, architecture, worker schedule, delivery states, data model, functions, auth, RLS, webhook security, abuse limits, headers, templates, routes, actions, env, tests, and definition of done each map to at least one task.
- **Type consistency:** `Signal`, `StrategyDefinition`, `MarketDataProvider`, `StrategyCandidate`, `AlertMessageSignal`, `AlertSettings`, `ActionResult`, `DeliveryState`, store interfaces, and RPC names are defined once and reused with the same spelling. Numeric values stay strings until the UI formats them.
- **Review Focus:** The six listed risks have tests in Tasks 2, 3, 6, 10, 11, and 12, plus UI coverage in Task 8 and Task 13.
- **Proportion:** The plan lists decisions, signatures, invariants, and assertions. Function bodies appear only where the algorithm or guard is not obvious from the name and tests (time helpers, retry delays, and error mapping).
