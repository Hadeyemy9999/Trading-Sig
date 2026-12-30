# Bellwether Visual and Interface Design

Date: 2026-12-29

Status: Draft for review. This document directs the UI tasks in the implementation plan.

## 1. Brief

**Product:** Bellwether, a private signal alert service for one trader or a small group of traders.

**Audience:** A retail trader who follows a fixed process and does not want to watch charts all day. They may check the app on a phone after an alert, or on a laptop once in the evening.

**Job of the interface:** Make it obvious what was watched, what fired, and whether it reached the user. Make setup short. Do not imitate a broker terminal or urge a trade.

**Working name:** Bellwether. The word means a leading signal, and it sounds calm rather than loud.

**Point of view:** A signal is a dispatch, not a ticker. The interface borrows from a desk dispatch slip: one slip carries one event, a stamp gives its direction, and a ruled ledger holds the history. This gives the product a specific visual world without candlesticks, glowing charts, or neon on black.

The one memorable element is the **dispatch ticket** on Watch: a paper slip on an ink panel, with a large direction stamp and three levels set like typed entries. Everything around it stays quiet.

## 2. Design tokens

### 2.1 Color

| Token | Value | Role |
| --- | --- | --- |
| `ink` | `#14213D` | Primary text, left rail, dispatch panel. |
| `paper` | `#F2F5F4` | App canvas. A cool, faintly green paper, not cream. |
| `surface` | `#FFFFFF` | Ledger sheets, forms, ticket body. |
| `cobalt` | `#1F4FD8` | Primary actions, links, focus rings, active navigation. |
| `amber` | `#F4B740` | The single signal highlight: latest-ticket edge, live status dot, current nav marker. |
| `long` | `#0B7A5A` | Long direction stamp and figures. Always paired with the word Long. |
| `short` | `#C43D32` | Short direction stamp and figures. Always paired with the word Short. |
| `muted` | `#5B6675` | Secondary text and metadata. |
| `line` | `#D4DDE2` | Rules, table dividers, input borders. |
| `ink-soft` | `#263655` | Raised areas inside the ink panel. |

Use the semantic colors only for meaning. Amber never carries a label alone on a light background; pair it with ink text or use it as a dot, rule, or fill behind ink text. Do not use long/short color to show delivery state.

### 2.2 Type

Two self-hosted Google fonts through `next/font/google`:

- **Bricolage Grotesque** for page titles, the wordmark, the direction stamp, and the large level figures. Weight 600, tighter tracking on large sizes (`-0.03em` on display sizes).
- **Instrument Sans** for body text, navigation, labels, forms, tables, and buttons. Weights 400, 500, 600. Numbers use `font-variant-numeric: tabular-nums`.

No monospace face. Data labels are small Instrument Sans text with normal case, not tracked-out capitals. The direction stamp is the only all-caps display text; it is a stamp by design, not an eyebrow.

Type scale:

| Role | Size / line-height | Face |
| --- | --- | --- |
| Page title | 34px / 1.1 desktop, 28px / 1.15 mobile | Bricolage 600 |
| Section title | 20px / 1.25 | Bricolage 600 |
| Direction stamp | 72px / 0.9 desktop, 56px / 0.9 mobile | Bricolage 600, uppercase |
| Level value | 28px / 1.1 desktop, 22px / 1.15 mobile | Bricolage 600 |
| Body | 16px / 1.55 | Instrument 400 |
| Small / label | 14px / 1.4 | Instrument 500 |
| Meta | 12px / 1.4 | Instrument 500 |

Body copy is left aligned and capped at 65 characters. Headings use `text-wrap: balance`; paragraphs use `text-wrap: pretty`.

### 2.3 Space, shape, and depth

- Spacing base is 4px. Use 8, 12, 16, 24, 32, 48, and 64.
- Radius: 2px for inputs and buttons, 4px for panels and the ticket. Do not round every box the same way. Stamps and tags have a 2px radius.
- Elevation: none by default. The dispatch ticket gets one hard offset edge (`6px 6px 0` in a darker shade) so it reads as a slip on a desk. No soft grey drop shadows and no gradient washes.
- Rules are 1px `line`. Use a dotted rule only inside the ticket between the levels and the footnote.

### 2.4 Motion

- One page-load moment on Watch: the dispatch ticket fades in and moves up 12px over 280ms with `cubic-bezier(0.2, 0.7, 0.2, 1)`. It runs once and does not loop.
- Form and navigation feedback transitions color, border-color, and opacity only, over 150ms.
- Never use `transition: all`.
- Under `prefers-reduced-motion: reduce`, remove the ticket movement and all transitions; show everything in its final state.
- No live ticking clock, ticker, pulse loop, chart animation, or count-up.

## 3. Layout

### 3.1 Desktop

A fixed 232px ink rail on the left. A single main column to its right, maximum content width 1120px, with 48px side padding and a 48px top margin. The content is left aligned. There is no centered hero.

```
+----------------------+-----------------------------------------------------+
| BELLWETHER           | Watch                                  [sign out]    |
|                      | Last check 14:01 UTC, succeeded. Next about 14:16. |
| > Watch       (amber)|                                                     |
|   Signals            | +--- ink dispatch panel -------------------------+  |
|   Alerts             | |  +-- paper ticket --------+  Delivery          |  |
|                      | |  | XAU/USD  1-hour        |  Telegram  Sent   |  |
|                      | |  | LONG                   |  SMS  Delivered   |  |
|                      | |  | Entry  Stop   Target   |                   |  |
|                      | |  | 2,341  2,326  2,370    |  "You place the   |  |
|                      | |  | Bar closed 14:00 UTC   |   trade."         |  |
|                      | |  +------------------------+                   |  |
|                      | +-------------------------------------------------+  |
|                      |                                                     |
| You place every      | Recent Signals                                      |
| trade.               | Bar closed    Direction   Entry    Stop    Target   |
|                      | 29 Dec 14:00  Long        2,341.20 ...            |
+----------------------+-----------------------------------------------------+
```

- The rail has the wordmark at the top, three navigation items, and one small sentence at the bottom: "You place every trade." It does not contain ads, counts, badges, or a market ticker.
- The active rail item has an amber 3px left bar and white text. Inactive items are a pale ink tint with a hover lift in contrast.
- Desktop navigation is vertical. On screens below 900px it becomes a top bar with the wordmark on the first row and a horizontal tab row underneath. The sentence at the bottom of the rail is removed there because the ticket already carries the disclaimer.

### 3.2 Mobile

A single column, 16px side padding. The nav bar is not sticky over form controls or table content. The ticket fills the width. Levels remain side by side in three columns; they must not truncate. If 320px cannot hold three figures at 22px, reduce the level value to 20px and stack Entry above a two-column Stop/Target row.

```
+----------------------------------+
| BELLWETHER              Sign Out |
| [Watch]  Signals   Alerts        |
+----------------------------------+
| Watch                            |
| Last check ... Next check ...    |
| +------------------------------+ |
| | XAU/USD, 1-hour bars         | |
| | LONG                         | |
| | Entry     Stop     Target    | |
| | 2,341.20  2,326.80 2,370.00  | |
| | ---------------------------- | |
| | Telegram  Sent               | |
| | SMS       Delivered          | |
| +------------------------------+ |
| Recent Signals                   |
| (horizontally scrollable table)  |
+----------------------------------+
```

## 4. Page compositions

### 4.1 Login

Two regions fill the viewport. Left, 44% width: ink panel with the wordmark, a single Bricolage headline, and one short paragraph. Right: paper canvas with a narrow form, left aligned.

Headline: "The setup reaches you."

Paragraph: "Bellwether watches XAU/USD for one fixed setup and sends the signal to Telegram or SMS. You decide what to do next."

Form: email label, email input with `autocomplete="email"`, primary button "Send Sign-In Link", and a one-line note: "No password. The link opens Bellwether once and expires after one hour."

Submitted state replaces the form with a bordered status block: "Check your inbox." Then "If that address can receive mail, a sign-in link is on its way. It works once and expires after one hour." A text link returns to change the email.

On screens below 760px the ink panel becomes a short header above the form. Do not hide the product description entirely.

### 4.2 Watch

The first screen after sign-in. Order:

1. Page title and the status line. The line is plain text with a small status dot. Example: "Last check 14:01 UTC. Succeeded. Next check about 14:16 UTC." A failed check swaps the dot to short red and uses a sentence: "The 14:01 UTC check failed, so it sent no alert. The next check is about 14:16 UTC."
2. Dispatch panel. Ink background, 4px radius, padding 24px desktop and 16px mobile. It holds a two-column layout: ticket on the left (about 62%) and delivery list on the right. On mobile the delivery list sits under the ticket inside the same panel.
3. Recent Signals: section title, "All Signals" link to `/signals`, then the table.

**The dispatch ticket**

- Surface white, 4px radius, a 6px direction-colored strip on the left edge, and a 6px hard dark offset edge.
- Top row: "XAU/USD" in 600 Instrument Sans and "1-hour bars" in muted text. Do not join them with a middle dot. Put them as two separate labels or use a comma.
- The direction stamp sits under the top row, slightly rotated `-2deg`: "LONG" in long green or "SHORT" in short red, with a 2px outline border in the same color and transparent fill. The stamp includes the word; color is not the only cue.
- Under the stamp, the line "Breakout at 2,341.20" in 16px body text.
- Three level columns: Entry, Stop, Target. Labels on top in 14px muted text, values in 28px Bricolage with tabular numbers. The target column can carry a small "2R" tag in ink on amber.
- A dotted rule, then "Bar closed 29 Dec 2026, 14:00 UTC" and the footnote "Signal only. Check your broker before you trade."
- The timestamp is UTC. Do not add a local-time toggle in the first release.

**Delivery list**

On the ink panel, to the right of the ticket:

- A small heading "Delivery" in white, then one line per configured channel: "Telegram" and its state, "SMS" and its state.
- State words are plain text: Sent, Delivered, Waiting, Sending, Failed, Not Sent, Off, or Not Set Up. A small mark goes before the word: a check for sent/delivered, an open circle for waiting/sending, a hollow ring for not sent, a cross for failed, and a dash for off/not set up. Do not use a colored pill for every state.
- A delivery row exists only when the channel was configured and on when the signal fired. Show "Not Sent" for a channel that is on and configured but has no row for this signal, "Off" for a configured channel that is turned off, and "Not Set Up" for a channel with no destination. The Alerts link sits under the list: "Manage Alerts".
- A short line under the list, in pale ink text: "You place every trade."

**Empty state**

When no signal exists, the dispatch panel still appears but holds no ticket or stamp. A white sheet inside says:

- Heading: "No signal yet."
- Body: "Bellwether checks again about 14:16 UTC. A signal appears here when a 1-hour bar closes through the channel."
- A secondary link: "Set Up Alerts".

It must not show zeros, a fake direction, or a greyed-out entry price. The empty state is an invitation, not a broken ticket.

**Recent Signals table**

A white sheet with a top rule, no box around each row. Columns: Bar closed, Direction, Entry, Stop, Target, Telegram, SMS. Header cells are 14px muted text, left aligned except Telegram and SMS which align left too. Rows use 1px line dividers and 12px vertical padding. Direction is a small bordered stamp with the word "Long" or "Short". Numbers are right aligned? No: keep price columns left aligned so the eye follows the label, with tabular numbers. Delivery cells use the same text states as the panel, not only an icon.

If the user has no signals at all, show the table section with one sentence: "Signals will collect here, newest first." Do not render an empty table header with no rows.

On screens below 720px, wrap the table in a focusable horizontal scroll region with `aria-label="Recent signals"`. Do not remove columns. Do not turn rows into cards.

### 4.3 Signals

- Page title "Signals" and one line: "Every recorded signal, newest first. All times UTC."
- The same ruled table as Watch, with all columns. 20 rows per page.
- Below the table: a secondary outlined link "Older Signals" when an older page exists. When it does not, a plain line: "That is the first signal."
- An invalid cursor shows the first page and a small note: "That page link was not valid, so this is the newest page."
- Empty state: "No signals yet." and "The first one will appear here after a 1-hour bar closes through the channel." with a link to Watch.

### 4.4 Alerts

A single white control sheet on paper, split into two sections by a 1px rule. No two identical floating cards.

Section structure on desktop: a 220px left column with the channel name and a one-line explanation; a right column with status, destination, and actions. On mobile the sections stack and the channel name sits above the controls.

**Telegram section**

- Left: "Telegram", then "Alerts arrive in a chat with our bot. Free, and usually faster than SMS."
- Right, not connected: status line "Not Connected" with a dash mark. Button "Connect Telegram" in cobalt. After the click, the browser opens the Telegram link. Show a paper note: "Press Start in Telegram, then return and refresh this page."
- Right, connected: status line "Connected" with a check mark and "@botname" as the bot. If a Telegram username is known, show it as "Linked chat: @username". Buttons: "Turn Telegram Alerts Off" or "Turn Telegram Alerts On", and a quieter danger-text button "Disconnect Telegram".
- Disconnect opens an inline confirmation row, not a browser `confirm()` and not a modal for this small action: "Disconnect Telegram? Alerts stop until you connect again." with buttons "Disconnect" and "Cancel". Focus moves to the confirmation text.
- If a link expired before the user pressed Start, the page does not know until they refresh. The note about creating a new link is enough: "If nothing happened in Telegram, the link may have expired. Select Connect Telegram again."

**SMS section**

- Left: "SMS", then "A text message to your phone. Message and data rates may apply. Availability depends on your country and carrier."
- Right, Twilio not configured: status line "Not Available" with a dash mark and the sentence "SMS is not set up yet. Use Telegram for now." No inputs are rendered.
- Right, not verified: a form with a phone label, `type="tel"`, `autocomplete="tel"`, placeholder "+1 415 555 0123", helper "Use the country code. Example: +44 7700 900123." Primary button "Send Code". After sending, show "Code sent to the number ending in 0123. It expires in 10 minutes." and a second form: "6-digit code" input with `inputmode="numeric"` and `autocomplete="one-time-code"`, primary button "Verify Phone".
- On a wrong code, show the message above the code input and move focus there. On too many tries or an expired code, hide the code input and show the "Send Code" form again with the message.
- Right, verified: status line "Phone ending in 0123" with a check mark, the on/off button, and a secondary "Change Number" button that opens the phone and code forms again.
- Turning SMS off keeps the verified number so the user can turn it back on without another code.

**Feedback and pending states**

- Every submit button stays enabled until the request starts, then shows a spinner and a present-tense label: "Sending Code…", "Verifying…", "Connecting…". It is disabled only while that request is in flight.
- Results appear in an `aria-live="polite"` region next to the form. Errors sit beside the field they belong to and are linked with `aria-describedby`.
- On success, the section updates in place without a full page reload. On a session expiry, redirect to Login.

## 5. Copy rules

- Buttons and headings use Title Case and active verbs: "Send Sign-In Link", "Connect Telegram", "Send Code", "Verify Phone", "Turn SMS Alerts Off", "Disconnect Telegram".
- Keep the same name through a flow. "Connect Telegram" leads to "Connected". "Send Code" leads to "Code sent". "Verify Phone" leads to "Phone verified".
- Body text is sentence case, second person, and short. Do not use "unlock", "never miss a trade", "stay ahead of the market", "AI-powered", or "signal to riches".
- Errors say what happened and what to do next. Examples:
  - "That email address does not look right. Check it and try again."
  - "That code does not match. Check it and try again."
  - "That code has expired. Send a new code."
  - "Too many tries. Send a new code."
  - "We could not send the text. Try again in a moment."
  - "Connect Telegram first, then turn alerts on."
  - "Verify your phone first, then turn SMS alerts on."
- Empty states say what will happen next and when. They do not apologize.
- Numbers, dates, and prices come from `Intl` formatters. Copy never hardcodes a month name, comma style, or time zone.
- Use the ellipsis character in loading labels and the curly apostrophe in prose. Use non-breaking spaces in "10&nbsp;minutes" only where a line break would split the quantity from its unit awkwardly.
- Never say an alert was delivered when the state is only Sent. Telegram "Sent" is final because Telegram offers no delivery callback. Twilio "Delivered" appears only after its callback confirms it.

## 6. Accessibility and web guidelines

The UI must satisfy these checks before release:

- All pages have one `h1`, a logical heading order, a skip link to main content, and landmark elements (`nav`, `main`).
- Links navigate; buttons act. No clickable `div` or `span`.
- Every input has a visible label. Errors are inline and connected with `aria-describedby`; focus moves to the first error after submit.
- Keyboard focus is always visible with a 2px cobalt ring and 2px offset. Do not remove outlines without a focus-visible replacement.
- The table has a `<caption>` (which may be visually hidden), `<th scope="col">` headers, and a labelled scroll region when it overflows.
- Status never relies on color alone. Each state has a word and a mark.
- Touch targets are at least 44px high. Buttons and links have `touch-action: manipulation`.
- The page works at 320px width and at 200% zoom without covering controls or clipping prices.
- Under `prefers-reduced-motion: reduce`, no transform animation runs and transitions are disabled.
- All dates use UTC and `Intl.DateTimeFormat`. All prices use `Intl.NumberFormat`. No server/client hydration mismatch: formatting runs identically on both sides with fixed locale and time zone.
- Decorative marks and the ticket's CSS details are hidden from assistive technology. Meaning lives in text.
- `autoFocus` is not used. `autoComplete` is set correctly: `email`, `tel`, `one-time-code`.
- The ticket's visual edge, rotation, and colors are decorative; reading the DOM in order gives instrument, timeframe, direction, entry, stop, target, bar close, and disclaimer.
- Metadata: each page has a unique title. Private pages are `noindex`.

## 7. Self-review against the brief

This plan was reviewed for the common generated-design defaults before coding:

- **Cream, high-contrast serif, terracotta:** Rejected. The canvas is cool paper `#F2F5F4`, type is a grotesque, and the accent is cobalt with amber used only as a signal mark.
- **Near-black with one neon accent:** Rejected. The dark area is a limited ink panel; most of the app is light and quiet. Amber is never neon.
- **Broadsheet rules with dense columns:** Rejected. Rules appear only in ledgers, a form sheet, and the ticket footnote. The layout is not a newspaper page.
- **Identical rounded cards with soft shadows:** Rejected. The ticket, ledger, and control sheet have separate roles and shapes. There is one offset hard edge, on the ticket only.
- **Numbered 01 / 02 / 03 markers:** Rejected. The content is not a sequence.
- **Uppercase eyebrows and monospace data labels:** Rejected. The only uppercase display text is the direction stamp, where uppercase is the object's identity.
- **Gradient wash decoration:** Rejected. No gradients are used anywhere.

The one deliberate risk is the rotated, outlined direction stamp. It is specific to a dispatch slip and carries the most important word on the page. If user testing shows the rotation hurts scanning, remove the rotation before removing the stamp.

## 8. Review checklist for the UI task

- [ ] Colors come only from the tokens; no ad hoc hex values in components.
- [ ] Bricolage Grotesque and Instrument Sans load through `next/font`, with no layout shift.
- [ ] Watch has one clear first read: status line, then ticket, then delivery list.
- [ ] Empty and failed states do not resemble a real signal or a successful scan.
- [ ] Signals uses a real table and cursor links that work with keyboard and middle click.
- [ ] Alerts works with keyboard only and announces errors and success.
- [ ] No text is clipped at 320px; prices never wrap mid-number.
- [ ] Focus, hover, active, pending, and disabled states are visibly different.
- [ ] Reduced motion removes the ticket entrance and transitions.
- [ ] Copy follows the rules in section 5 and makes no profit claim.
