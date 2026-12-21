# SPEC — Generator Bill Tracker (AmpWatch)

## Problem

In Lebanon most families pay a private generator owner a monthly subscription
based on the number of amps. They track the bill in their heads, on paper or in
chat messages, forget which months they paid, and do not know what the generator
costs them per year.

## User

A family member or tenant in Lebanon who pays one generator subscription and
uses a phone or a laptop.

## Core feature

Track one generator subscription and its monthly payments.

## Constraints

- Static web page (HTML, CSS, plain JavaScript). No server, no login, no framework.
- All data is saved only in the user's own browser (`localStorage`).
- The app collects no names, phone numbers or payment card details. The
  provider field is a free nickname (for example "Building generator").
- Works on a phone (360 px wide) and on a laptop.

## Requirements and acceptance criteria

### R1 — Set up the subscription

The user enters: provider nickname, amps, price per amp, currency (USD or LBP)
and billing day (the day of the month the bill is due).

- **A1** Given an empty app, when the user submits a valid form, then the
  subscription is saved and shown on the page.
- **A2** Given the form, when the provider is empty, amps are 0 or less, the
  price is 0 or less or not a number, or the billing day is not a whole number
  from 1 to 31, then nothing is saved and an error message names the field.
- **A3** Given a saved subscription, when the page is reloaded, then the
  subscription and its payments are still there.
- **A4** Given a saved subscription, when the user edits it, then the new values
  are used for bills from now on, and payments already recorded keep their amount.

### R2 — Monthly bill

- **A5** The monthly bill is `amps × price per amp`.
  Example: 5 amps × 12 USD = 60 USD.
- **A6** USD amounts are rounded to 2 decimals (`2.5 × 3.33 = 8.33`), LBP amounts
  to whole pounds.

### R3 — Next due date

- **A7** If today is before or on this month's billing day, the next due date is
  this month's billing day; otherwise it is next month's billing day.
- **A8** If the billing day does not exist in a month (29, 30 or 31), the due
  date is the last day of that month (billing day 31 → 30 April, 28 or 29 February).
- **A9** The page shows the number of days until the next due date
  (0 = "due today").
- **A10** If the month of the next due date is already paid, the next due date
  moves to the following month.
- **A11** If the most recent due date has passed and that month is not paid
  (and the subscription existed in that month), the page shows an overdue warning.

### R4 — Mark a month as paid

- **A12** The user chooses a month (default: the overdue month if there is one,
  otherwise the month of the next bill; choices go from 12 months back to 2
  months ahead, without months already paid) and an
  amount (default: the monthly bill) and marks it as paid. The payment date is
  today.
- **A13** A month cannot be marked as paid twice.
- **A14** The amount must be greater than 0.
- **A15** The user can delete a payment (for a mistake).

### R5 — Payment history

- **A16** The history lists each paid month with its amount and payment date,
  newest month first.
- **A17** The page shows the total paid for this calendar year's bills (by bill
  month) and the total paid overall, per currency.

### R6 — Privacy and reset

- **A18** The user can delete all data after confirming.
- **A19** No data is sent over the network. Nothing but the page's own files is
  loaded.

### R7 — Yearly cost

The Problem above says the user does not know what the generator costs per
year. R1-R6 only show what was already paid, so the app adds a forward-looking
estimate.

- **A20** Given a saved subscription, the page shows an estimated yearly cost
  of `monthly bill x 12`, in the subscription's currency, rounded by the same
  rule as the bill (USD 2 decimals, LBP whole pounds).
- **A21** Given a saved subscription, when the user edits amps, price or
  currency, then the estimated yearly cost uses the new values at once.
- **A22** The estimate is labelled as an estimate at today's price, so it is
  not mistaken for money already paid.

### R8 — Backup and restore

All data lives in one browser, so clearing the browser or changing phone loses
everything. The user can take a copy with them. The file is made and read in
the browser; it is never uploaded (A19 still holds).

- **A23** Given a saved subscription, when the user chooses "Download my data",
  then a JSON file of the subscription and all payments is saved to the device.
- **A24** Given a backup file, when the user restores it and confirms, then it
  replaces the data in the browser and the page shows the restored values.
- **A25** Given a file that is not a valid backup (wrong format, corrupt, or
  not matching the stored shape), when the user restores it, then an error
  message is shown and the data already in the browser is left unchanged.

### R9 — Works without a connection

The user pays for a generator because the power is unreliable, and the internet
usually goes with it. The app must open with no connection.

- **A26** Given the page was opened once, when the device is offline and the
  user opens it again, then the app loads and all saved data is there.
- **A27** The app can be added to a phone's home screen and opens with its own
  name and icon.
- **A28** Only the app's own files are cached. No outside file is fetched or
  stored (A19 still holds).

### R10 — One combined total, at a rate the user types

A household can pay some months in USD and some in LBP. The app never adds two
currencies on its own, because no rate can be fetched (A19). The user may type
today's rate instead.

- **A29** The user can enter an exchange rate in LBP per 1 USD, and clear it
  again. It is saved with the rest of the data.
- **A30** Given a rate is set, the payment totals also show one combined figure
  in USD, labelled with the rate used.
- **A31** Given no rate is set, no combined figure is shown and the totals stay
  exactly as in A17 (one line per currency).
- **A32** The rate must be a number greater than 0; anything else is refused
  with an error naming the field, and no combined figure is shown.

### R11 — Fields that explain themselves

Two of ten users could not fill the setup fields with confidence: one knew she
pays "for five" but not whether the number in her head was amps or thousands
of pounds, and one entered the whole bill where the form wants the price for
a single amp. The label and a placeholder were not enough.

- **A33** The amps field and the price-per-amp field each show a short hint
  explaining what to enter, visible before anything is typed, and the hint is
  tied to its input for screen readers.
- **A34** The hint never replaces an error: when a field is refused under A2,
  the error message is shown as well, and names the field.

### R12 — Say what Download and Restore do before they are pressed

Two of ten users would not press the restore button, then labelled
"Restore from a file", because they thought
it would erase what they had. Five others had just said they were afraid of
losing everything when they change phone, which is the worry that button
answers. The confirmation already explains the replacement in full, but they
never reached it: nothing on the page says what the button does until it is
pressed, and a user who is afraid of a button does not press it to find out.

- **A35** The data section explains, in text visible before any button is
  pressed, that Download saves a copy of the data to the device and that
  Restore replaces what is in this browser with a copy saved earlier.
- **A36** The existing confirmation (A24) is unchanged, and cancelling still
  leaves the data exactly as it was.

### R13 — The rate converts what the user sees

Under R10 a saved rate did nothing visible until a payment existed (the
combined figure lived inside the payment totals, hidden with no payments),
and nothing was ever shown in LBP. A user who typed a rate saw no change and
reported "the conversion to LBP isn't working". R10's A29-A32 still hold.

- **A37** Given a saved subscription and a rate, the monthly bill also shows
  its value in the other currency, labelled as being at the user's rate
  (a USD bill in LBP, whole pounds; an LBP bill in USD, 2 decimals). With no
  rate, nothing extra is shown.
- **A38** Given a rate and at least one payment, the combined total of A30 is
  shown in USD and in LBP.
- **A39** The rate box is part of the subscription card, so it is there as
  soon as a subscription exists, with or without payments.

### R14 — A page that does not contradict itself

- **A40** While a bill is overdue (A11), the next-due label uses the warning
  style, not the "on track" style.
- **A41** The month of the next bill (A10) is always a choice in the pay form,
  even when it is more than 2 months ahead because later months were paid
  early, so the default of A12 is never an older month the user did not pick.
- **A42** The buttons in one row of the data section have the same height and
  text size, and the section's explanation is one paragraph.

### R15 — UI restyle ("Night Grid")

A new look: a dark finance-dashboard style with big numbers, rounded cards,
one lime accent and one gradient "hero" card. This is a restyle, not a new
feature. **Every criterion A1-A42 still holds unchanged.** No calculation,
validation rule, `localStorage` key or data format changes. New code only
*displays* data the app already has. Any figure it needs is worked out in
`js/logic.js` and tested, like every other figure. The constraints above
still hold: no framework, no library, and nothing loaded from another site (A19).

**Look**

- **A43** Colours are CSS variables in `:root`:
  - `--bg` #0B0C10, `--card` #14161C, `--card-2` #1B1E25
  - `--line` rgba(255,255,255,0.06), `--text` #F2F3F5, `--muted` #A3A9B4
  - `--accent` #C8F169 (lime), `--accent-2` #8FE3E0 (teal), `--danger` #FF8A7A
  - `--hero`: a 130° gradient from #E3FB9A through #B6F0A8 to #8FE3E0

  Text on the hero card and on lime buttons is #0B0C10. All text meets
  4.5:1 contrast on its background.
- **A44** Fonts:
  - Headings and every money or number value use "Space Grotesk" (600–700,
    tabular numbers). Body text uses "Inter" (14px base).
  - Both are served as woff2 files from this repo and cached by the service
    worker, so they work offline. Never Google Fonts at runtime (A19, A28).
  - Fallback is `system-ui`.
- **A45** Shapes:
  - Cards: radius 24–28px, padding 24px, gap 24px (16px on a phone).
  - Buttons: radius 14px, at least 44px tall, weight 600.
    - Primary is lime, or dark on the hero card.
    - Secondary is #252932.
    - Danger is transparent with a `--danger` border.
  - Pills: radius 999px, 12px bold.
  - Icons are inline stroke SVGs. No emoji.

**Layout**

- **A46** From 900px wide:
  - A 240px left sidebar holds the logo (a lime square with a bolt and
    "AmpWatch").
  - Under the logo, links to Dashboard, Payments, Exchange rate, Subscription
    and Backup & data. The current link has a lime tint.
  - At the bottom of the sidebar, a note: "Works offline: your data stays in
    this browser."
  - The main area opens with today's date and a greeting.
  - Below that are the hero and Next due cards, then a year chart and the
    Subscription card, then the payment history, the year's totals, and
    the data card.
- **A47** Under 900px:
  - One column, and a fixed bottom navigation bar with 4 links: Home,
    History, Setup, Data.
  - The content has enough bottom padding that the bar never covers it.
  - The page still works at 320px with no sideways scrolling. A wide table
    scrolls inside its own card.

**Cards**

- **A48** The hero card shows:
  - the "This month's bill" label with the provider nickname
  - the monthly bill (A5) as the largest number on the page
  - the converted bill (A37) when a rate is set
  - chips with the amps × price per amp, and the rate when there is one
  - the pay form (A12–A14), with its button reading "Mark <month> paid" for
    the month chosen
  - a "✓ <Month> paid" badge when the month of the current bill is already paid
- **A49** The Next due card:
  - shows the next due date (A7–A10) and the days left (A9) as a big number
  - has a ring showing how much of the billing cycle is left: the days until
    the next due date over the length of the month leading up to it,
    capped at full
  - uses the warning colour while a bill is overdue (A40)
- **A50** The overdue warning (A11):
  - is a full-width banner above the hero card, with a warning icon and
    `role="alert"`
  - reads "<Month> bill is N days overdue", still saying when it was due and
    that it is not marked as paid
- **A51** The year chart ("<Year> at a glance"):
  - has one bar for each month of this year
  - shows the amount paid for a paid month: lime if paid in USD, teal if
    paid in LBP
  - shows an unpaid month as an outlined bar at the height of the current bill
  - compares bar heights only within one currency
  - shows the yearly estimate (A20–A22) next to the chart
- **A52** The payment history (A16) is a table with these columns:
  - Month
  - Paid on
  - a status pill
  - Amount, right-aligned and in teal for LBP
  - a Delete button (A15)

  The year's totals (A17, A30, A38) are in their own card.
- **A53** The setup form:
  - Inputs are dark, 48px tall, radius 12px, each with a visible label.
  - While the user types amps and price per amp, a live line under the form
    shows `amps × price = monthly bill` using the A5/A6 rules.
  - The line is empty while either value is not valid. It is never an error,
    and it saves nothing: only Save does (A1, A2).

**Behaviour that must not change**

- **A54** Every control is a real `<button>`, `<a>`, `<input>`, `<select>` or
  `<label>`. Every touch target is at least 44px. Focus shows a 2px lime ring.
  With `prefers-reduced-motion` there are no animations.
- **A55** All ids used by A1–A42 remain, so the existing tests keep passing
  unchanged. The exception is a test that checks a wording or position R15
  itself changes; that test is updated and says so.
- The rate box stays in the subscription section (A39).
- The data section still explains itself before any button (A35).
- There is no USD/LBP display switch: it would be a new feature, which is
  out of scope until users ask for it.

## Edge cases

- 0 or negative amps, negative price, empty form, decimal billing day.
- Billing day 29, 30, 31 in short months, February in a leap year.
- No subscription yet (only the setup form is shown).
- Changing the price after payments were recorded.
- Changing the currency after payments were recorded (old payments keep their
  own currency).
- Corrupted or missing `localStorage` data (the app starts empty instead of crashing).
- A backup file that is empty, not JSON, JSON of the wrong shape, or from a
  newer version of the app (R8).
- Restoring a backup while the setup form is open in edit mode (R8).
- A very large yearly cost, and a yearly cost before any payment exists (R7).
- An exchange rate of 0, negative, text, or left empty (R10).
- A field hint must not hide or replace that field's error message (R11).
- The data section's explanation must be there before any data exists, since
  someone restoring onto a new phone sees it first (R12).
- Offline on the very first visit, before anything is cached (R9).
- A rate saved before any payment exists; an LBP subscription with a rate; a
  conversion so large it would overflow (shown as nothing, not as 0) (R13).
- Every month for the next year paid early, then the pay form opens (R14).

## Out of scope (until real users ask)

SMS or push reminders, more than one subscription (tracking other bills such
as internet or streaming), accounts, sharing with the generator owner,
kWh-based (meter) billing.

More than one subscription is the main thing we are asking real users about. If
they ask for it, it becomes a requirement here first, like R7-R10 did.
