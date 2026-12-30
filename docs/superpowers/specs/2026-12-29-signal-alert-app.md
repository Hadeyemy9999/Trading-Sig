# Bellwether Signal Alert App: Product and Technical Spec

Date: 2026-12-29

Status: Draft for review. No application code exists yet. Strategy rules are modular. The selected market-data provider is Deriv's public WebSocket. See [the market-data options review](2026-12-29-market-data-options.md).

Working name: **Bellwether**. Rename it before launch if needed.

## 1. Purpose

Bellwether watches one market for a fixed trading setup. When the setup closes, it records the signal and sends it to the user on Telegram or by SMS. The user then opens their broker app and decides whether to take the trade.

Bellwether is an alert service, not a broker and not a financial adviser.

- It never connects to a broker.
- It never places, changes, or closes a trade.
- It never asks for broker credentials.
- It makes no profit claim and gives no recommendation to trade.

The product exists so a user does not need to watch charts all day.

## 2. Scope

### 2.1 In scope for the first release

- One instrument: XAU/USD (gold against the US dollar).
- One timeframe: closed 1-hour bars.
- One active, versioned, rule-based breakout strategy.
- Email magic-link sign-in.
- A private web app with three pages: Watch, Signals, and Alerts.
- Telegram alerts through a Telegram bot.
- SMS alerts through Twilio, when Twilio is configured.
- A signal log shared by all signed-in users.
- Per-user delivery status and channel settings.
- A background worker that scans the market and dispatches alerts.

### 2.2 Out of scope for the first release

- Broker connections, order placement, copy trading, and portfolio tracking.
- More instruments, more timeframes, and a strategy builder.
- Strategy backtesting, win-rate tracking, and profit-loss reporting.
- Billing, plans, teams, admin roles, and an admin console.
- Email, push, WhatsApp, or browser notifications.
- Two-factor authentication and social login.
- A public REST API.
- Native mobile apps.
- Market news, economic calendars, and chat.

## 3. Users and core flow

The first user is a retail trader who follows a fixed process and has a broker account. They want a quiet assistant, not another screen to watch.

1. The user opens the app and signs in with an email magic link.
2. The user lands on Watch. If no signal exists yet, the page says when the next check is due.
3. On Alerts, the user connects Telegram and can also verify a phone number for SMS.
4. The worker checks the market on schedule. A new setup creates one signal and one delivery per enabled channel.
5. Telegram or SMS delivers the alert. The user opens their broker app and makes their own decision.
6. The app shows the signal and whether each channel sent, delivered, or failed it.

A user does not need to keep the web app open to receive alerts.

## 4. Strategy contract

This section is the source of truth for the signal engine. Any change to a rule, period, or threshold requires a new `strategyVersion` and new tests.

| Item | Value |
| --- | --- |
| Strategy version | `xauusd-1h-donchian-20-ema50-atr14-v1` |
| Instrument | `XAU/USD` |
| Timeframe | `1h` |
| Bars per provider request | 120 |
| Minimum closed bars to evaluate | 51 |
| Trend filter | EMA(50) on close |
| Breakout channel | Highest high and lowest low of the 20 bars before the current bar |
| Stop distance | 1.5 x ATR(14), Wilder smoothing |
| Target | 2 x the stop distance (2R) |
| Maximum signals per bar | 1 |
| State carried between bars | None |

### 4.1 Bar input

A bar has an open time, high, low, and close. Prices are decimal strings or `Decimal` values, never binary floats. All bar times are UTC.

Only closed bars are eligible. A 1-hour bar that opens at 13:00 UTC closes at 14:00 UTC. The engine uses the newest closed bar at the time of the scan. It does not backfill a signal for an older bar that the worker missed.

The market-data adapter must:

1. Reject malformed or incomplete provider data.
2. Remove duplicate open times, keeping the last value for that time.
3. Sort bars by open time, oldest first.
4. Remove bars whose close time is after the current time.
5. Return the clean bars. The strategy module returns `null` when there are fewer than its `minBars` (51 for the active strategy).

### 4.2 Indicators

For bars `b[0]` through `b[n-1]`, with `t = n - 1` as the current closed bar:

- **EMA(50):** Seed with the simple average of the first 50 closes at index 49. For each later index `i`, `EMA[i] = (close[i] - EMA[i-1]) * 2 / 51 + EMA[i-1]`. The current value is `EMA[t]`.
- **Donchian channel:** `upper = max(high[t-20 .. t-1])` and `lower = min(low[t-20 .. t-1])`. The current bar is excluded.
- **Previous channel:** `prevUpper = max(high[t-21 .. t-2])` and `prevLower = min(low[t-21 .. t-2])`.
- **True range:** For index 0, `TR = high - low`. For later bars, `TR = max(high - low, |high - prevClose|, |low - prevClose|)`.
- **ATR(14):** Seed at index 13 with the mean of `TR[0..13]`. For each later index `i`, `ATR[i] = (ATR[i-1] * 13 + TR[i]) / 14`. The current value is `ATR[t]`.

### 4.3 Entry rules

A **long** signal fires only when all of these are true:

- `close[t-1] <= prevUpper`
- `close[t] > upper`
- `close[t] > EMA[t]`

A **short** signal fires only when all of these are true:

- `close[t-1] >= prevLower`
- `close[t] < lower`
- `close[t] < EMA[t]`

The previous-close test makes the signal a fresh breakout. A bar that stays above the channel does not fire again.

Levels for a long signal:

- `entry = close[t]`
- `stop = entry - 1.5 * ATR[t]`
- `target = entry + 2 * (entry - stop)`

Levels for a short signal:

- `entry = close[t]`
- `stop = entry + 1.5 * ATR[t]`
- `target = entry - 2 * (stop - entry)`

The engine returns `null` when no rule fires, when ATR is zero or negative, or when the resulting stop and target are not on the correct side of entry. Calculations use full decimal precision. Stored and displayed prices are rounded half-up to 5 decimal places.

### 4.4 What the signal is not

The signal is a record of a market condition at a bar close. It is not an order, a guarantee, or a promise of profit. The provider price can differ from the broker price. Spread, slippage, gaps, and news can change the result. The alert text says this in plain words.

### 4.5 Modular strategy boundary

Strategy code sits behind a small interface. The worker, database, UI, and alert code depend on that interface, not on the Donchian rules.

- **Indicators (`indicators.ts`):** pure, reusable functions for EMA, Donchian channels, and Wilder ATR. They accept periods and return `Decimal` values or `null`.
- **Rule module (`strategies/donchian-ema-breakout.ts`):** a factory that accepts periods, stop multiple, reward/risk ratio, instrument, and version. It returns a `StrategyDefinition` with `version`, `instrument`, `timeframe`, `minBars`, and `evaluate(bars)`.
- **Registry (`registry.ts`):** lists the known strategy definitions and exports `ACTIVE_STRATEGY`. The worker calls the active definition and never imports a concrete rule function.
- **Output:** a `StrategyCandidate` carries the instrument, timeframe, version, bar time, direction, entry, stop, target, and ATR. Later layers read only these fields.

To tune the strategy, add a new version to the rule module or add a new rule module, register it, and point `ACTIVE_STRATEGY` at it. Add tests for the new version. Never edit the rules of a released version in place. Stored signals keep the version that produced them. The first release still scans one active strategy at a time and has no strategy builder; running several strategies at once is out of scope.

## 5. Architecture

```
Browser
  |
  v
Next.js 16 App Router (web)
  |-- Supabase Auth (magic link, cookie session)
  |-- Supabase Postgres (RLS for reads; service role for writes)
  |
  +<---- Telegram Bot API (link confirmation, alert messages)
  +<---- Twilio Messaging (SMS codes, alerts, status callbacks)

Worker (separate long-running Node process, same repo)
  |-- Deriv public WebSocket (closed 1-hour XAU/USD bars)
  |-- Supabase Postgres (service role)
  |-- Telegram Bot API and Twilio Messaging
```

### 5.1 Why a separate worker

The scan must run every 15 minutes and retries must run every minute. Serverless cron on low-cost plans cannot promise that schedule. The worker is a small Node process that starts with the web app's codebase and runs for as long as the host allows.

- The web app and worker share code, types, and environment names.
- The web app never scans or sends alerts during a page request.
- One worker instance is the first deployment target. Database constraints and a claim function keep a second instance from creating duplicate deliveries.
- The worker uses only the Supabase service role. That key never reaches the browser.

### 5.2 Worker schedule

The worker ticks once per minute, at about 5 seconds past each minute.

- **Scan tick:** when the UTC minute is 1, 16, 31, or 46. `isScanDue(now)` returns true for these minutes.
- **Dispatch tick:** every minute, including scan ticks.

A scan tick:

1. Fetches the newest bars through the market-data provider, which cleans them.
2. Runs the active strategy on the clean bars.
3. If a setup exists, saves the signal once and ensures deliveries exist for every eligible user and channel.
4. Records the scan result in `scan_runs`.
5. Continues to dispatch even if the scan failed.

A dispatch tick:

1. Recovers deliveries left in `sending` by a crashed worker.
2. Claims due pending deliveries with `FOR UPDATE SKIP LOCKED`.
3. Rechecks the user's current channel setting and destination before sending.
4. Sends each alert and records the result.
5. Schedules retries with backoff, or marks the delivery failed.

`npm run worker:once` runs one tick and exits. It is for local checks and operations.

### 5.3 Delivery states

| State | Meaning | Leaves state by |
| --- | --- | --- |
| `pending` | Waiting for its first attempt or a retry. | Claimed by a worker, or rejected as unavailable. |
| `sending` | Claimed by a worker. | Provider result, or recovery after 5 minutes. |
| `sent` | Provider accepted the alert. Final for Telegram. | Twilio can move it to `delivered` or `failed`. |
| `delivered` | Twilio confirmed delivery to the handset. Final. | Nothing. |
| `failed` | Not delivered. No more automatic attempts. | Nothing. |

Retry delays after failed attempts 1, 2, 3, and 4 are 1, 5, 15, and 60 minutes. A fifth failed attempt marks the delivery `failed`.

An error is retryable when it is a network error, a timeout, HTTP 408, 425, 429, or any 5xx response. Other provider 4xx responses are permanent failures, for example a blocked Telegram bot or an invalid phone number.

If a worker crashes after a provider accepts a message but before the database marks it `sent`, the next worker can send that message again. We accept this small at-least-once window because neither provider offers an idempotency key for these calls. Normal retries, repeated callbacks, and repeated scans must not create duplicates or send to a disabled channel.

### 5.4 Market-data boundary

The worker depends on a small provider port, not on a vendor SDK:

```ts
type MarketDataProvider = {
  name: string
  fetchClosedBars(instrument: string, timeframe: '1h', now: Date): Promise<Bar[]>
}
```

The adapter owns symbol mapping, request format, timeouts, reconnects when needed, and bar cleanup. It returns sorted, unique, closed bars. Strategy, database, UI, and alert code never import provider code.

The selected adapter is Deriv's public WebSocket. Each scan opens one public connection, sends one `ticks_history` request, maps `XAU/USD` to `frxXAUUSD`, closes the connection after the response, and cleans the candles. It needs no account, key, or app ID and calls no trading endpoint. The [market-data options review](2026-12-29-market-data-options.md) keeps Twelve Data REST as a documented paid fallback. Switching providers changes the adapter and worker wiring, not the strategy contract, database schema, UI, or alert flow.

## 6. Data model

All tables live in the `public` schema. Migrations are versioned in `supabase/migrations`. IDs are UUIDs from `gen_random_uuid()`. Times are `timestamptz`.

### 6.1 Enums

- `signal_direction`: `long`, `short`
- `delivery_channel`: `telegram`, `sms`
- `delivery_status`: `pending`, `sending`, `sent`, `delivered`, `failed`
- `scan_status`: `succeeded`, `failed`

### 6.2 Tables

**`profiles`**

- `id uuid` primary key, references `auth.users(id)` on delete cascade.
- `created_at timestamptz` not null, default `now()`.

A trigger on `auth.users` creates one profile for each new user. The migration backfills existing users.

**`signals`**

- `id uuid` primary key.
- `seq bigint` generated always as identity, unique. Used as the history cursor.
- `instrument text` not null.
- `timeframe text` not null.
- `bar_open_time timestamptz` not null.
- `direction signal_direction` not null.
- `entry_price numeric(18,5)` not null.
- `stop_price numeric(18,5)` not null.
- `target_price numeric(18,5)` not null.
- `atr numeric(18,5)` not null.
- `strategy_version text` not null.
- `created_at timestamptz` not null, default `now()`.
- Unique: `(instrument, timeframe, bar_open_time, strategy_version)`.
- Index: `(seq desc)` is provided by the unique constraint.
- Read rule: signed-in users may select all rows. Nobody may insert, update, or delete from the browser.

**`alert_preferences`**

- `user_id uuid` primary key, references `profiles(id)` on delete cascade.
- `telegram_enabled boolean` not null, default `false`.
- `sms_enabled boolean` not null, default `false`.
- `updated_at timestamptz` not null, default `now()`.

Read and update rule: a user sees and updates only their own row. A user may change only `telegram_enabled`, `sms_enabled`, and `updated_at`. A trigger creates the row with the profile.

**`telegram_links`**

- `user_id uuid` primary key, references `profiles(id)` on delete cascade.
- `chat_id text` not null, unique.
- `telegram_username text` null.
- `connected_at timestamptz` not null, default `now()`.

No browser access. Service role only.

**`telegram_link_tokens`**

- `token_hash text` primary key.
- `user_id uuid` not null, references `profiles(id)` on delete cascade.
- `expires_at timestamptz` not null.
- `consumed_at timestamptz` null.

No browser access. Service role only. Tokens expire after 10 minutes and are stored only as a SHA-256 hash.

**`sms_destinations`**

- `user_id uuid` primary key, references `profiles(id)` on delete cascade.
- `phone_ciphertext text` not null.
- `phone_last4 text` not null.
- `verified_at timestamptz` not null.
- `created_at timestamptz` not null, default `now()`.

No browser access. Service role only. The whole phone number is encrypted with AES-256-GCM. Only the last four digits are stored in clear text.

**`sms_verification_codes`**

- `id uuid` primary key.
- `user_id uuid` not null, references `profiles(id)` on delete cascade.
- `phone_ciphertext text` not null.
- `phone_last4 text` not null.
- `code_hash text` not null.
- `expires_at timestamptz` not null.
- `attempts integer` not null, default 0.
- `consumed_at timestamptz` null.
- `created_at timestamptz` not null, default `now()`.

No browser access. Service role only. Index on `(user_id, created_at desc)`.

**`deliveries`**

- `id uuid` primary key.
- `signal_id uuid` not null, references `signals(id)` on delete cascade.
- `user_id uuid` not null, references `profiles(id)` on delete cascade.
- `channel delivery_channel` not null.
- `status delivery_status` not null, default `pending`.
- `attempt_count integer` not null, default 0.
- `next_attempt_at timestamptz` not null, default `now()`.
- `provider_message_id text` null.
- `last_error text` null. This is a short internal code, never a phone number, token, or message body.
- `created_at timestamptz` not null, default `now()`.
- `updated_at timestamptz` not null, default `now()`.
- Unique: `(signal_id, user_id, channel)`.
- Index: `(status, next_attempt_at)` and `(provider_message_id)`.

Read rule: a user selects only their own rows. No browser inserts, updates, or deletes. Service role writes.

**`scan_runs`**

- `id uuid` primary key.
- `started_at timestamptz` not null.
- `finished_at timestamptz` not null.
- `status scan_status` not null.
- `bar_open_time timestamptz` null.
- `signal_id uuid` null, references `signals(id)` on delete set null.
- `message text` null. A short safe code or reason. No provider payloads.

Read rule: signed-in users may select all rows. Nobody may write from the browser.

**`webhook_events`**

- `provider text` not null.
- `event_id text` not null.
- `received_at timestamptz` not null, default `now()`.
- Primary key: `(provider, event_id)`.

No browser access. Service role only.

### 6.3 Database functions

All four functions are `security definer`, set an empty `search_path`, revoke execute from `public`, `anon`, and `authenticated`, and grant execute to `service_role` only.

**`enqueue_signal_deliveries(p_signal_id uuid) returns integer`**

Creates one pending delivery for each eligible destination and returns the number of rows inserted. A Telegram row is eligible when `telegram_enabled` is true and a link exists. An SMS row is eligible when `sms_enabled` is true and a verified destination exists. The insert uses `ON CONFLICT (signal_id, user_id, channel) DO NOTHING`, so calling it again is safe.

**`claim_deliveries(p_limit integer default 50) returns setof deliveries`**

Selects up to `p_limit` pending rows whose `next_attempt_at` is due and whose `attempt_count` is below 5, using `FOR UPDATE SKIP LOCKED`. It sets `status = 'sending'`, increments `attempt_count`, updates `updated_at`, and returns the claimed rows.

**`redeem_telegram_link(p_token_hash text, p_chat_id text, p_username text, p_now timestamptz) returns text`**

Returns one of `linked`, `invalid`, or `chat_in_use`.

- Locks the matching token row. It is invalid when missing, consumed, or expired.
- If another user already owns `p_chat_id`, returns `chat_in_use` and changes nothing.
- Otherwise inserts the link, marks the token consumed, sets `telegram_enabled` to true, and returns `linked`.

**`activate_sms_destination(p_code_id uuid, p_user_id uuid, p_phone_ciphertext text, p_phone_last4 text, p_now timestamptz) returns boolean`**

Consumes the code row only when it belongs to the user and is not already consumed. It then upserts the verified SMS destination and sets `sms_enabled` to true. It returns false when the code cannot be consumed and changes nothing.

## 7. Access and security

### 7.1 Authentication

- Supabase Auth email magic links using the PKCE flow through `@supabase/ssr`.
- The login action calls `signInWithOtp` with `emailRedirectTo` pointing to `/auth/callback`.
- The callback exchanges the code for a cookie session and redirects only to a safe internal path. A path is safe when it starts with one `/`, does not start with `//`, and has no scheme or host.
- Cookies are `HttpOnly`, `Secure` in production, and `SameSite=Lax`.
- Sign-out is a POST server action.
- Supabase's built-in email sender is for development only. Production needs custom SMTP in the Supabase project.
- The login page always gives the same "check your inbox" message when Supabase accepts the address. It does not reveal whether an account exists.

### 7.2 Authorisation

- Every page under `(app)` and every server action calls `requireUser()`.
- Server actions take the user ID only from the session. They never accept a user ID, role, or delivery status from the browser.
- User-owned reads use the signed-in Supabase client and row-level security. Queries also filter by `user_id` as a second guard.
- Writes to signals, deliveries, links, SMS data, scan runs, and webhook events use the service-role client on the server only.
- The service-role client lives in `src/lib/supabase/admin.ts`, imports `server-only`, and is never imported by a client component.
- RLS is enabled on every public table. Tables without a browser policy have no grants for `anon` or `authenticated`.

### 7.3 Secrets and keys

- All application secrets are server environment variables. No secret uses a `NEXT_PUBLIC_` prefix.
- `.env` files are ignored. `.env.example` holds placeholders only.
- `PII_ENCRYPTION_KEY` is 32 random bytes encoded as base64. It encrypts phone numbers with AES-256-GCM and keys the HMAC used for SMS code hashes.
- Ciphertext format: `v1.<iv>.<tag>.<ciphertext>`, each part base64url, with a random 12-byte IV per encryption.
- Logs contain event names, IDs, counts, durations, and safe error codes. They never contain phone numbers, phone ciphertext, OTP codes, link tokens, bot tokens, API keys, or message bodies.
- The Telegram bot token appears in the Bot API URL. Never log that URL.
- Market data uses Deriv's public feed with no credential. Never log provider payloads, raw frames, or URLs that contain credentials. Telegram and Twilio secrets stay in server environment variables.

### 7.4 Webhook security

**Telegram** at `POST /api/webhooks/telegram`

- Compare `X-Telegram-Bot-Api-Secret-Token` with `TELEGRAM_WEBHOOK_SECRET` in constant time. Return `401` on a mismatch.
- Deduplicate by `update_id` in `webhook_events` before doing work. A duplicate returns `200` with no changes.
- Act only on `/start <token>` messages. Ignore all other updates with `200`.
- Hash the token and call `redeem_telegram_link`. Send a short confirmation or a plain-text help message through the bot. Return `200` even when the bot reply fails, so Telegram does not retry a completed link.

**Twilio** at `POST /api/webhooks/twilio/status`

- Validate `X-Twilio-Signature` with the Twilio SDK against `APP_URL` plus `/api/webhooks/twilio/status` and all form parameters. Return `403` on failure.
- Deduplicate by `MessageSid:MessageStatus` in `webhook_events`.
- Map `sent` to `sent`, `delivered` to `delivered`, and `failed` or `undelivered` to `failed`. Ignore `accepted`, `queued`, `sending`, and unknown states.
- Never move a `delivered` or `failed` delivery back to `sent`. A late out-of-order callback must not undo a final state.
- Return `204` after processing or ignoring a valid callback. Return `400` for a missing `MessageSid` or `MessageStatus`.

### 7.5 Abuse limits

- A user can request at most 3 SMS codes in a rolling 15-minute window.
- A code expires after 10 minutes, allows 5 attempts, and only the newest unconsumed code is checked.
- A Telegram link token expires after 10 minutes, works once, and replaces any older unused token for that user.
- Login rate limiting and email sending limits come from Supabase Auth.
- Health endpoints do not expose environment values, database errors, or version details.

### 7.6 Web security headers

- Content-Security-Policy with a per-request nonce for scripts. Production does not allow `unsafe-inline` or `unsafe-eval` for scripts. Development may allow `unsafe-eval` for hot reload.
- `frame-ancestors 'none'`, `base-uri 'self'`, `form-action 'self'`, `object-src 'none'`.
- `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, and a `Permissions-Policy` that disables camera, microphone, and geolocation.
- Private app routes use `noindex` robots metadata and `robots.txt` disallows all crawling.

## 8. Alert messages

Messages are plain text. Do not use Telegram `parse_mode` or HTML. Do not include user names or account details.

Telegram template:

```
Bellwether signal
XAU/USD, 1-hour bars
LONG breakout at 2,341.20
Stop: 2,326.80
Target: 2,370.00
Reward/risk: 2 to 1
Bar closed: 29 Dec 2026, 14:00 UTC

Signal only. Check your broker before you trade.
```

Use `SHORT breakout` for a short signal. The "Bar closed" time is the bar open time plus one hour, formatted in UTC with `en-GB` short month. Prices use `en-US` grouping and 2 decimals.

SMS template:

```
Bellwether LONG XAU/USD 1h at 2,341.20. Stop 2,326.80. Target 2,370.00. Reward/risk 2 to 1. Bar closed 14:00 UTC. Signal only. Check your broker before you trade.
```

An SMS alert must stay under 320 characters. The first release sends one message, not a multi-part long SMS.

Telegram link confirmation: `Connected. Bellwether alerts will arrive in this chat.`

Telegram help replies:

- Invalid or expired token: `This link has expired. Open Bellwether and select Connect Telegram again.`
- Chat already linked to another account: `This Telegram account is connected to another Bellwether account. Disconnect it there first.`

SMS verification message: `Bellwether code: 123456. It expires in 10 minutes.`

## 9. Interface

The visual system, layout, copy deck, and review checklist are in [the visual design spec](2026-12-29-signal-alert-app-visual-design.md). This section fixes routes and behaviour.

### 9.1 Routes

| Route | Access | Job |
| --- | --- | --- |
| `/` | Public redirect | Send signed-in users to `/watch`; everyone else to `/login`. |
| `/login` | Public | Email magic-link form and "check your inbox" state. |
| `/auth/callback` | Public route handler | Exchange the auth code and redirect to a safe path. |
| `/watch` | Signed in | Current watch status, latest signal ticket, delivery states, and recent signals. |
| `/signals` | Signed in | Signal history, newest first, 20 per page with an older-signals link. |
| `/alerts` | Signed in | Telegram connection, SMS verification, channel toggles, disconnect. |
| `/api/health` | Public | Liveness: `{ "status": "ok" }`. |
| `/api/ready` | Public | Database readiness: `200` or `503`. No internal details. |
| `/api/webhooks/telegram` | Telegram secret | Bot updates. |
| `/api/webhooks/twilio/status` | Twilio signature | SMS delivery callbacks. |

### 9.2 Page behaviour

**Watch**

- Heading: "Watch".
- Status line uses the latest `scan_runs` row: last check time, whether it succeeded, and the next scan time in UTC.
- A failed latest scan is shown as a visible warning, not hidden. It says the check failed and that no alert was sent from that check.
- The latest signal is a dispatch ticket with instrument, bar close time, direction, entry, stop, target, and reward/risk.
- Each channel has a plain-text delivery state for that signal: Sent, Delivered, Waiting, Sending, Failed, Not Sent, Off, or Not Set Up.
- A delivery row exists only when the channel was configured and on when the signal fired. A configured channel with no row for that signal shows Not Sent. A configured channel that the user turned off shows Off. A channel with no destination shows Not Set Up.
- If there is no signal, the ticket area becomes an empty state with the next check time. It must not look like a signal.
- The recent table shows up to 8 signals with bar close, direction, entry, stop, target, and the user's channel states. A link opens Signals.

**Signals**

- Newest first by `seq`.
- `?cursor=<seq>` requests the next page. An invalid cursor falls back to the first page.
- Fetch 21 rows, show 20, and use the 21st as proof that an older page exists. The next cursor is the last shown row's `seq`.
- The older-signals link uses a real link with the cursor in the URL. When no older rows exist, say so in text.

**Alerts**

- Telegram section shows Connected or Not Connected, the bot username, and a button that creates a one-time link and opens `https://t.me/<bot_username>?start=<token>`. If connected, it also has Turn Off/On and Disconnect. Disconnect asks for confirmation inline before it runs.
- The page tells the user to press Start in Telegram, then return and refresh. It does not claim automatic detection without a refresh.
- SMS section is enabled only when all three Twilio variables are set. Otherwise it shows: "SMS is not set up yet. Use Telegram for now."
- An unverified user enters a phone number in E.164 form, receives a code, and verifies it. A verified user sees "Phone ending in 1234" and can replace it with a new verification.
- Turning a channel on when it has no destination returns an error and leaves it off.
- Turning a channel off stops new sends immediately. Deliveries already queued are rejected at send time because the dispatcher rechecks the setting.

## 10. API and server action contracts

Server actions are internal Next.js endpoints. They still validate every input with Zod, reject unknown fields, and return one result shape:

```ts
type ActionResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: { code: string; message: string } }
```

| Action | Input | Success data | Main error codes |
| --- | --- | --- | --- |
| `sendMagicLink` | `{ email }` | `{ sent: true }` | `invalid_email`, `rate_limited`, `auth_unavailable` |
| `createTelegramLink` | none | `{ url }` | `unauthorized` |
| `disconnectTelegram` | none | `{ disconnected: true }` | `unauthorized` |
| `sendSmsCode` | `{ phone }` | `{ last4 }` | `invalid_phone`, `sms_unavailable`, `rate_limited`, `send_failed` |
| `verifySmsCode` | `{ code }` | `{ last4 }` | `invalid_code`, `expired_code`, `too_many_attempts`, `sms_unavailable` |
| `setChannelEnabled` | `{ channel, enabled }` | `{ channel, enabled }` | `invalid_input`, `channel_not_ready` |
| `signOut` | none | redirects to `/login` | none |

All actions except `sendMagicLink` and `signOut` require a session. None accept a user ID.

Health responses:

- `GET /api/health` returns `200 {"status":"ok"}` and no other fields.
- `GET /api/ready` runs a lightweight database check. It returns `200 {"status":"ready"}` or `503 {"status":"unavailable"}`. It never returns a database error.

JSON error shape for API routes that return JSON:

```json
{ "error": { "code": "machine_code", "message": "A short safe message." } }
```

## 11. Reliability and operations

- The worker logs one JSON line per scan and per dispatch attempt, with event name, timestamp, counts, and safe codes. It never logs message bodies, destinations, or credentials.
- `scan_runs` gives the Watch page its last-check and last-failure data.
- A failed scan does not stop dispatch. A failed delivery does not stop other deliveries.
- The worker handles `SIGTERM` and `SIGINT` by finishing the current tick and exiting.
- A worker tick that throws is logged and the loop continues to the next minute.
- Deliveries stuck in `sending` for more than 5 minutes are recovered. At attempt count 5 or more they become `failed` with `last_error = 'worker_interrupted'`. Below 5 they become `pending` and are claimed again.
- A user with no linked Telegram and no verified phone can still browse the app. No error is shown; the Alerts page invites them to connect a channel.
- There is no backfill of alerts for signals created before a channel was connected. A delivery row is created only when the signal is saved or re-enqueued after it fires.

### 11.1 Environment variables

| Variable | Used by | Rule |
| --- | --- | --- |
| `APP_URL` | Web, worker | Absolute URL. Must be `https` when `NODE_ENV=production`. No trailing slash. |
| `SUPABASE_URL` | Web, worker | Supabase project URL. |
| `SUPABASE_ANON_KEY` | Web | Supabase anon key. Server-side use only. |
| `SUPABASE_SERVICE_ROLE_KEY` | Web actions and queries, worker | Server and worker only. Never in a client bundle. |
| `PII_ENCRYPTION_KEY` | Web, worker | Base64 of exactly 32 random bytes. |
| `TELEGRAM_BOT_TOKEN` | Web webhook, worker | Bot token from BotFather. |
| `TELEGRAM_BOT_USERNAME` | Web | Bot username without `@`. |
| `TELEGRAM_WEBHOOK_SECRET` | Web, webhook setup | Random secret of at least 32 characters. |
| `TWILIO_ACCOUNT_SID` | Web, worker | Optional group. Set all three Twilio variables or none. |
| `TWILIO_AUTH_TOKEN` | Web, worker | Optional group. |
| `TWILIO_MESSAGING_SERVICE_SID` | Web, worker | Optional group. |

If only one or two Twilio variables are set, environment parsing fails with a clear error. SMS is then either fully on or fully off.

The Deriv public market-data feed needs no key or account. No market-data variable appears in `.env`.

## 12. Testing strategy

- **Unit tests (Vitest):** formatting, UTC time helpers, strategy rules and edges, market-data cleanup, crypto, validation, message templates, pagination, Telegram parsing, SMS code rules, retry backoff, scan and dispatch orchestration with in-memory stores.
- **Route tests:** auth callback, Telegram webhook, Twilio status webhook, health and readiness. Mock Supabase and providers at module boundaries.
- **Component tests (Testing Library):** signal ticket, empty state, status line, delivery states, signal table, Alerts panels for connected, disconnected, and SMS-unavailable states.
- **Database tests (pgTAP through `supabase test db`):** RLS for preferences, deliveries, signals and scan runs; no browser access to service-only tables; service-only function grants; unique delivery key; enqueue idempotency and eligibility; claim locking behaviour; Telegram token expiry, single use, and chat conflict; SMS code activation and double-use rejection.
- **Build gates:** `npm run typecheck`, `npm run lint`, `npm test`, and `npm run build` must pass.
- **Manual checks before release:** real magic link, real Telegram link and alert, Twilio test SMS and status callback, a forced scan in a test environment, mobile width, keyboard-only use, and reduced motion.

Tests never call real Telegram, Twilio, or a market-data provider, except the manual release checklist. Provider and market adapters take injected fetch, WebSocket, or SDK boundaries so tests can return scripted responses.

## 13. Constraints and known limits

- Market data comes from Deriv's public WebSocket. It returned ordered hourly OHLC candles for `frxXAUUSD` during planning, capped at 100 bars in that check, which is enough for the 51-bar minimum. Market closures leave gaps between candles, and Deriv prices can differ from other brokers. See the market-data options review.
- The adapter uses only the public market-data gateway. It must not call account, OTP, or trading endpoints. No Deriv account or token exists in this product.
- Deriv's public docs state no fee or uptime guarantee for the public feed. If the feed changes or blocks access, switch to the Twelve Data adapter (paid plan, real-key check) without changing the strategy, database, UI, or alert flow.
- Twilio trial accounts have restrictions and add a trial notice. Production SMS needs a paid account and a sender that is allowed in the user's country. SMS cost and availability vary by country.
- Telegram is free but requires each user to start the bot and keep the chat open. A user who blocks the bot makes Telegram return a permanent error.
- The app does not know whether the user took a trade. It cannot show open positions or profit.
- Market data may be delayed, revised, or briefly unavailable. A failed scan is shown, not hidden.
- The first release has no backtesting evidence for the strategy. Do not present it as profitable.
- The first release has no admin console. Linking, migrations, and webhook setup happen through the Supabase and provider dashboards and documented commands.

## 14. Definition of done

- A new user can sign in, connect Telegram or verify SMS, and see accurate channel states.
- The active strategy module produces the exact tested long and short signals; non-setups produce none. A new version can be added without editing an existing version.
- The worker saves one signal per bar, creates one delivery per eligible user and channel, and sends the exact templates.
- Repeated scans, repeated webhook deliveries, and retries do not duplicate a delivery row or regress a final state.
- A user cannot read or change another user's settings or deliveries.
- The Watch, Signals, and Alerts pages work at 320px and desktop widths, with keyboard-only use, visible focus, and reduced motion.
- `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`, and `supabase test db` pass.
- The README explains local setup, provider setup, environment variables, worker operation, and the manual release checklist.
