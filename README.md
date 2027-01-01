# Bellwether

Bellwether is a private web app that watches XAU/USD 1-hour bars, records breakout signals from one fixed strategy, and sends the signal to Telegram or SMS. It does not connect to a broker, place trades, or give advice. You place every trade.

## 1. What Bellwether does

The active strategy is version `xauusd-1h-donchian-20-ema50-atr14-v1`.

| Rule | Setting |
| --- | --- |
| Market and timeframe | XAU/USD, 1-hour bars, UTC |
| Channel | Fresh close beyond the 20-bar Donchian high or low |
| Trend filter | EMA(50): long only above it, short only below it |
| Volatility | Wilder ATR(14) |
| Stop | 1.5 × ATR from entry |
| Target | 2R from entry |
| Scan schedule | Worker checks at minute 1, 16, 31, and 46 of every hour |

The worker reads closed bars from the Deriv public WebSocket feed (`wss://api.derivws.com/trading/v1/options/ws/public`, symbol `frxXAUUSD`). It needs no market-data key, account, or token. No brokerage or execution endpoint is called. Prices are signal levels, not fills, and the app makes no profit claim. A failed scan is shown as failed and sends no alert. The recorded signal is saved once per bar and delivered to each eligible user and channel once per retry cycle; provider failures can retry with backoff.

### Strategy versioning

The strategy is modular: indicators, rule factory, and registry are separate from the worker, database, and alert code.

- Rule code lives in `src/features/signals/strategies/donchian-ema-breakout.ts` as a factory that takes periods, stop multiple, reward/risk, instrument, and version.
- `src/features/signals/registry.ts` lists known versions and exports `ACTIVE_STRATEGY`.
- To tune the strategy, add a **new** version: add a factory config in the rule module (or a new rule module implementing `StrategyDefinition`), add tests for the new version, register it, and point `ACTIVE_STRATEGY` at it.
- Never edit the rules of a released version in place. Stored signals keep the `strategy_version` that produced them. Only one strategy is active at a time in this release.
- Changing the market-data provider is a worker wiring change (an adapter implementing `MarketDataProvider`), not a strategy, schema, or UI change. Twelve Data REST is documented as a paid fallback in `docs/superpowers/specs/2026-12-29-market-data-options.md`.

## 2. Prerequisites

- Node.js 24 and npm.
- Docker Desktop or Docker Engine for local Supabase (`supabase start`).
- A Telegram bot created with BotFather.
- Optional Twilio account with a Messaging Service and SMS-capable sender.
- No Deriv account, key, or token.

## 3. Install and environment

```bash
npm install
cp .env.example .env
```

Fill `.env`; never commit it. `.env` is git-ignored, and `.env.example` holds names only.

| Variable | Used by | Rule |
| --- | --- | --- |
| `APP_URL` | Web, worker | Absolute URL with no trailing slash. Must use `https` when `NODE_ENV=production`. |
| `SUPABASE_URL` | Web, worker | Supabase project URL. |
| `SUPABASE_ANON_KEY` | Web | Supabase anon key. Server-side use only in this app. |
| `SUPABASE_SERVICE_ROLE_KEY` | Web actions/queries, worker | Server and worker only. Never expose it in a client bundle. |
| `PII_ENCRYPTION_KEY` | Web, worker | Base64 of exactly 32 random bytes. Encrypts phone numbers and keys SMS code hashes. |
| `TELEGRAM_BOT_TOKEN` | Web webhook, worker | Token from BotFather. |
| `TELEGRAM_BOT_USERNAME` | Web | Bot username without `@`. |
| `TELEGRAM_WEBHOOK_SECRET` | Web, webhook setup | Random secret of at least 32 characters. |
| `TWILIO_ACCOUNT_SID` | Web, worker | Optional group. Set all three Twilio values or none. |
| `TWILIO_AUTH_TOKEN` | Web, worker | Optional group. |
| `TWILIO_MESSAGING_SERVICE_SID` | Web, worker | Optional group. |

If only one or two Twilio values are set, environment parsing fails; SMS is fully on or fully off. No market-data variable is needed.

Generate the two random secrets locally, for example:

```bash
openssl rand -base64 32   # PII_ENCRYPTION_KEY
openssl rand -hex 32      # TELEGRAM_WEBHOOK_SECRET
```

Keep the generated values out of chat, commits, screenshots, and logs. Changing `PII_ENCRYPTION_KEY` later makes stored phone numbers unreadable; see Operations.

## 4. Supabase setup

For local development with Docker:

```bash
npx supabase start
npm run db:reset
npm run db:types
```

`npm run db:reset` applies `supabase/migrations/` and runs `supabase/seed.sql`. `npm run db:types` regenerates `src/lib/database.types.ts` from the local database.

For a hosted Supabase project:

1. Link the project and push migrations. For example: `npx supabase link --project-ref <project-ref>` then `npx supabase db push`.
2. In Authentication → URL Configuration, set **Site URL** to `APP_URL`.
3. Add redirect URLs for local development (`http://localhost:3000/auth/callback`) and production (`https://your-domain.example/auth/callback`).
4. Configure custom SMTP for production; Supabase's built-in email sender is for development only.
5. Regenerate types against the project if its schema changes (or run `npm run db:types` against a linked project with the Supabase CLI).

The login page signs in with a Supabase email and password, and `/signup` creates a new Supabase user with an email and password. If **Confirm Email** is on in Supabase, the new user must open the confirmation email before signing in. The confirmation link lands on `/auth/callback`. You can also add or edit users in the Supabase dashboard under Authentication → Users. Sign Out ends the session and returns to `/login`.

If Supabase sends an email link, it must land on `/auth/callback` with a `code` query parameter. The callback exchanges that code for a cookie session and redirects only to a safe internal path. Do not point an email link directly at `/watch` or another app page.

## 5. Telegram setup

1. Open BotFather in Telegram and create a bot. Copy its token into `TELEGRAM_BOT_TOKEN` and its username (without `@`) into `TELEGRAM_BOT_USERNAME`.
2. Set a strong `TELEGRAM_WEBHOOK_SECRET` and expose the web app over public HTTPS.
3. Register the webhook once per environment. The command below reads values from your environment and never pastes the token into a file:

```bash
curl -sS "https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/setWebhook" \
  -H "Content-Type: application/json" \
  -d "{\"url\":\"${APP_URL}/api/webhooks/telegram\",\"secret_token\":\"${TELEGRAM_WEBHOOK_SECRET}\",\"allowed_updates\":[\"message\"]}"
```

The webhook URL is `APP_URL + '/api/webhooks/telegram'`. Bellwether checks the `X-Telegram-Bot-Api-Secret-Token` header, deduplicates updates by `update_id`, and only acts on `/start <token>` messages. Users select **Connect Telegram** on `/alerts`, press Start in the bot chat, then return and refresh the page. A link token expires after 10 minutes and works once; creating a new link replaces the older unused token.

## 6. Twilio setup

Twilio is optional. To turn SMS on:

1. Create a Messaging Service in Twilio and attach an SMS-capable sender (a phone number or Messaging Service sender).
2. Set `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, and `TWILIO_MESSAGING_SERVICE_SID` together.
3. Enable the sender's geo permissions for the countries you support. Trial accounts add restrictions and a trial notice.
4. Keep `APP_URL` set to the exact public origin. The app sets the Twilio status callback automatically to `APP_URL + '/api/webhooks/twilio/status'` when sending codes and alerts, and verifies callbacks with the Twilio signature against that URL.

Users verify a phone number on `/alerts` by requesting a 6-digit code and entering it. Codes expire after 10 minutes, allow 5 attempts, and are limited to 3 requests per rolling 15 minutes. Without all three Twilio values, the page shows "SMS is not set up yet. Use Telegram for now." and renders no phone inputs.

## 7. Running locally

In one terminal, start the web app:

```bash
npm run dev
```

In a second terminal, start the worker:

```bash
npm run worker
```

For one tick only (a local check or operations helper):

```bash
npm run worker:once
```

The worker must run continuously for scans, alerts, and retries. `--once` does not keep retrying; it runs one tick (scan when the minute is 1, 16, 31, or 46, and dispatch every tick) and exits. Both processes need the same Supabase, PII, Telegram, and optional Twilio values; the worker does not need `SUPABASE_ANON_KEY`, `TELEGRAM_BOT_USERNAME`, or `TELEGRAM_WEBHOOK_SECRET`. Valid worker configuration is checked at startup; invalid configuration exits non-zero with a safe message.

## 8. Production shape

- Build once with `npm run build`.
- Run the web process with `npm run start` (or your Node host's equivalent) behind HTTPS. `APP_URL` must be the public HTTPS origin, without a trailing slash.
- Run the worker as a second long-running Node service from the same repository and build, for example `npm run worker` under a process supervisor. It needs outbound WebSocket access to `wss://api.derivws.com`, plus outbound HTTPS to Supabase, Telegram, and (when configured) Twilio.
- Give the worker the same Supabase URL, service-role key, PII key, Telegram bot token, `APP_URL`, and Twilio values as the web process.
- Do not use Vercel Cron (or another low-frequency cron) for this schedule. The worker owns the minute ticks, retries, and stale-delivery recovery. One worker instance is the first deployment target; the database claim function and unique delivery key protect against duplicate sends.
- The browser never calls Telegram, Twilio, Deriv, or the Supabase service-role key. The web app never scans or sends alerts during a page request.

### Deploying the web app to Vercel

Vercel can host the web app only. It does not run the long-lived worker; keep the worker on a separate always-on Node host as described above.

1. Push the repository to GitHub, then import it in Vercel. Use the default build command (`npm run build`).
2. In Vercel, open Project Settings → Environment Variables and add every value from the section 3 table for Production and Preview. Vercel does not read `.env` from GitHub. Never commit a real `.env`; `.env.example` lists the names only and is safe to push.
3. Set `APP_URL` to your Vercel URL or custom domain. Use `https` and no trailing slash.
4. Update Supabase Authentication → URL Configuration with the Vercel `APP_URL` and its `/auth/callback` redirect URL. Register the Telegram webhook again with the Vercel URL (section 5).
5. Redeploy after you add or change environment variables, so the web app reads the new values.
6. Start the worker on its own host with the same Supabase, PII, Telegram, and optional Twilio values. The worker does not need `SUPABASE_ANON_KEY`, `TELEGRAM_BOT_USERNAME`, or `TELEGRAM_WEBHOOK_SECRET`. Do not use Vercel Cron for scans or alerts.

For local development with Vercel CLI, `npx vercel env pull .env.local` writes the project values to `.env.local`, which Next.js loads and `.gitignore` ignores.

## 9. Operations

### Scan runs and delivery states

- `scan_runs` records each scan with `status` (`succeeded` or `failed`), timestamps, bar open time, signal ID, and a short safe `message` (for example `market_data_unavailable`, `enqueue_failed`, or `scan_failed`). It never stores provider error text. The Watch page shows the latest run and makes a failure visible.
- Delivery states: `pending` (waiting for first attempt or retry), `sending` (claimed by a worker), `sent` (provider accepted; final for Telegram), `delivered` (Twilio confirmed to the handset; final), and `failed` (no more automatic attempts).
- Retryable failures are retried after failed attempts 1, 2, 3, and 4 with delays of 1, 5, 15, and 60 minutes. A fifth failed attempt marks the delivery `failed`. Network errors, timeouts, HTTP 408/425/429, and 5xx responses are retryable; other permanent provider errors fail immediately.
- The dispatcher rechecks the user's current channel preference and destination before every send. Turning a channel off stops new sends immediately; already queued rows are marked `channel_unavailable` at send time. A Telegram row is eligible only when the link exists and Telegram is enabled; SMS requires a verified destination and SMS enabled.
- The worker logs one JSON line per scan and per dispatch attempt with event name, timestamp, IDs, counts, and safe codes. It never logs message bodies, destinations, credentials, tokens, or provider payloads.

### Recovering stuck deliveries

A worker that crashes mid-send can leave a row in `sending`. On every dispatch tick, the worker recovers rows older than 5 minutes: rows with `attempt_count >= 5` become `failed` with `last_error = 'worker_interrupted'`; rows below 5 become `pending` with `next_attempt_at = now` and are claimed again. No manual SQL is normally needed. If a row is still stuck, check the worker logs and database connectivity before changing it by hand.

### Rotating secrets and credentials

- **Telegram webhook secret:** generate a new secret, call `setWebhook` again with the new `secret_token`, then update `TELEGRAM_WEBHOOK_SECRET` in the web environment and restart/redeploy the web process. Telegram retries use the new secret; requests with the old secret return `401`.
- **Telegram bot token:** revoke/reissue it with BotFather, update `TELEGRAM_BOT_TOKEN` in both web and worker environments, restart both, and re-register the webhook with the new token if needed.
- **Twilio credentials:** rotate the Auth Token or other credentials in Twilio and the environment of both web and worker, then restart both. The Twilio status callback signature check uses the current `TWILIO_AUTH_TOKEN`; status callback URLs stay `APP_URL + '/api/webhooks/twilio/status'`.
- **`PII_ENCRYPTION_KEY`:** this key encrypts stored phone numbers and keys SMS code HMACs. Changing it makes existing `sms_destinations.phone_ciphertext` values unreadable and invalidates outstanding codes. After a rotation, users must verify their phone number again; the UI falls back safely and workers mark undeliverable SMS rows failed instead of crashing. Rotate only with a planned re-verification.

## 10. Manual release checklist

Run these checks in a non-production environment with seeded data where noted; do not use production credentials for test signals.

1. **Password sign-in:** sign in with an account created in Supabase, confirm a wrong password shows a safe error, and confirm Sign Out returns to `/login` and ends the session. Confirm signed-out app routes redirect to `/login`. If email links are enabled, confirm `/auth/callback` with an invalid or expired code shows a safe error.
2. **Telegram link and live alert:** open `/alerts`, select **Connect Telegram**, press Start in Telegram, refresh `/alerts`, turn Telegram alerts on, then run a forced test signal (for example a non-production strategy scan or seeded enqueue) and confirm the exact Telegram template arrives once. Confirm a repeated Telegram webhook update produces no duplicate action, and Disconnect stops further sends.
3. **Twilio test SMS and callback:** verify a phone with a code, confirm the exact SMS code message and alert template, and confirm the status callback moves the delivery from `sent` to `delivered` (and a failed callback to `failed`). Confirm an out-of-order callback cannot move a final state backward, and a duplicate callback has no effect.
4. **Forced test signal:** in a non-production environment, make one scan produce a test signal and confirm one `scan_runs` row (status, bar open time, signal ID), one signal per bar, and one delivery per eligible channel. Confirm a re-scan or re-enqueue does not create duplicate delivery rows.
5. **Repeated webhooks:** resend a Telegram update (`update_id`) and a Twilio status callback (`MessageSid:MessageStatus`); both must return success without changing data or sending again.
6. **Browser and keyboard checks:** view `/login`, `/watch`, `/signals`, and `/alerts` at 320px, 768px, and 1440px widths; complete one keyboard-only flow on Alerts (Connect, disconnect confirmation, phone form and code form, toggles); test reduced motion and 200% zoom; confirm prices and controls are not clipped.
7. **Final gate:** run and confirm exit 0 for each:

```bash
npm run typecheck
npm run lint
npm test
npm run build
```

If Docker is available, also run `npm run db:test` and confirm all pgTAP assertions pass. Do not hide a failure by relaxing a test, skipping an assertion, or disabling a lint rule without documenting why.
