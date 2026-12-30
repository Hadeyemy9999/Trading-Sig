# Bellwether Market Data Options

Date: 2026-12-29

Status: Decision note. The Deriv public feed was selected for the first release on 2026-12-30.

## 1. What Bellwether needs

- Closed XAU/USD 1-hour OHLC bars for each signal scan.
- At least 51 closed bars per scan. The adapter asks for 120 to leave room for the EMA, channel, and ATR.
- No charting page in the first release. The same candle data can feed a chart later.
- A provider price for reference only. It can differ from the user's broker price.
- No broker login, account token, or trading call. The app only reads market data.

Both providers below can supply candles for a future chart. The first release only needs the newest closed bar and enough history to calculate the indicators.

## 2. Summary

| Provider | XAU/USD 1-hour candles | Access and cost | Main trade-off |
| --- | --- | --- | --- |
| Twelve Data | Documented. Symbol and interval are confirmed; a live bar request needs a paid key. | Basic is free but not for production. Personal paid plans start at $29 per month. A business plan is required when data is shown to app users. | Clean market-data vendor. Needs a key and a paid plan for real alerts. |
| Deriv | Confirmed by a live public WebSocket request. The server returned 100 hourly candles. | Public market data needs no account, key, or token. API fees and uptime terms were not found in the docs. | Works now at no known data cost. Uses a persistent WebSocket and a broker-specific price feed. |
| "FreeMarket" | Not verified. | Unknown. | I could not identify this as a market-data API. |
| "Open Market" | Not verified. | Unknown. | I could not identify this as a market-data API. |

## 3. Twelve Data

### 3.1 Verified facts

- Twelve Data's public symbol search returned `XAU/USD`, name "Gold Spot / US Dollar", exchange `COMMODITY`, and type "Precious Metal". The commodities page also shows a `time_series` example for `XAU/USD`.
- The [`/time_series` docs](https://twelvedata.com/docs/llms/market-data/time-series.md) list `1h` as an interval and say the endpoint is for historical OHLC data for analysis or visualization. It returns 1 to 5000 data points, costs 1 API credit per symbol, and is available on Basic and above.
- The [WebSocket price docs](https://twelvedata.com/docs/llms/websocket/ws-real-time-price.md) describe a live price stream with 1 WebSocket credit per symbol. Their example response includes `XAU/USD`. This stream sends prices, not finished OHLC candles.
- The [pricing page](https://twelvedata.com/pricing) lists Basic at 8 API credits per minute and 800 per day. Its feature list says Basic data cannot be displayed to users, shared externally, or used in production systems.
- The same pricing page lists paid personal plans from $29 per month and says they are licensed for personal or internal use only. It says a business plan is needed when data is shown to users of an app or website.

### 3.2 Not verified

- A live `time_series` response for `XAU/USD` on a paid plan. The public `demo` key returned a 401 message that told the caller to get a personal key. The manual gate in plan Task 3 covers this.
- Exact XAU/USD historical depth, bar timestamp rules, and whether the chosen plan serves every hourly candle without gaps.

### 3.3 Fit

Twelve Data is the cleaner fit if you want a market-data vendor that is separate from any broker. It has documented REST OHLC candles and a clear plan structure. For real use, budget for at least the $29 personal plan. If other people will use the app, confirm the business-plan requirement with Twelve Data before launch.

## 4. Deriv

### 4.1 Verified facts

- The [API overview](https://developers.deriv.com/llms/api-overview.md) lists a public WebSocket at `wss://api.derivws.com/trading/v1/options/ws/public`. It needs no authentication and no app ID. Trading uses a separate authenticated surface, which Bellwether will not call.
- The [`active_symbols` docs](https://developers.deriv.com/llms/active-symbols.md) and [`ticks_history` docs](https://developers.deriv.com/llms/ticks-history.md) say both calls work on the public WebSocket. `ticks_history` supports `style: "candles"` and `granularity: 3600` for 1-hour candles.
- A live check on the public WebSocket returned 95 active symbols. One was `frxXAUUSD`, name "Gold/USD", market `commodities`, submarket `metals`, with pip size 0.01.
- A live `ticks_history` call for `frxXAUUSD` with `granularity: 3600`, `style: "candles"`, `count: 180`, and `end: "latest"` returned 100 candles. The docs warn that the server can cap the count, and it did here. 100 is above the 51-bar minimum.
- The candles were in ascending order. Five gaps were longer than one hour, which fits market closures. The last candle was still forming when it was read, so the adapter must drop it.
- The API overview lists a rate limit of 220 requests per minute in the general WebSocket bucket, counted per IP when unauthenticated. `ticks_history` calls whose date range is more than 60 days old share a stricter 30-per-minute bucket. Four scans per hour are far below both limits.

### 4.2 Not verified

- Fees, commercial-use terms, or uptime guarantees for the public feed. The public API docs do not state these.
- Long-run stability of the new public WebSocket path. A production adapter needs reconnect and timeout handling.

### 4.3 Fit

Deriv is the lowest-friction option. The feed worked now, needed no key, and returned enough closed hourly candles for the strategy. It uses one persistent WebSocket and permits only four short requests per hour. The cost is a dependency on a broker's own price feed. Bellwether still does not connect to a broker account or place trades. Its prices can differ from the user's broker, just as any single feed can.

## 5. "FreeMarket" and "Open Market"

I could not match these names to a specific market-data API with official documentation for XAU/USD hourly bars. They may be other products or names from a list. Do not treat them as options until someone provides the exact product links and terms.

## 6. Decision

On 2026-12-30, the project selected **Deriv's public feed** for the first release. It is live-tested, needs no account or key, and returns enough hourly candles for the strategy. The adapter uses only the public market-data gateway and opens one connection per scan.

Twelve Data stays as the documented fallback. Use it if the Deriv feed becomes unsuitable, if a dedicated market-data vendor is needed, or before showing charts and data to other users. That route needs at least the personal paid plan and the real-key check.

## 7. Sources

- [Twelve Data API documentation](https://twelvedata.com/docs)
- [Twelve Data time series](https://twelvedata.com/docs/llms/market-data/time-series.md)
- [Twelve Data WebSocket price stream](https://twelvedata.com/docs/llms/websocket/ws-real-time-price.md)
- [Twelve Data commodities](https://twelvedata.com/commodities)
- [Twelve Data pricing](https://twelvedata.com/pricing)
- [Deriv API docs](https://developers.deriv.com/docs/)
- [Deriv API overview and rate limits](https://developers.deriv.com/llms/api-overview.md)
- [Deriv active symbols](https://developers.deriv.com/llms/active-symbols.md)
- [Deriv ticks history](https://developers.deriv.com/llms/ticks-history.md)
