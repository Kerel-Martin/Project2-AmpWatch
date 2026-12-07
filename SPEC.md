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

## Edge cases

- 0 or negative amps, negative price, empty form, decimal billing day.
- Billing day 29, 30, 31 in short months, February in a leap year.
- No subscription yet (only the setup form is shown).
- Changing the price after payments were recorded.
- Changing the currency after payments were recorded (old payments keep their
  own currency).
- Corrupted or missing `localStorage` data (the app starts empty instead of crashing).

## Out of scope (until real users ask)

SMS or push reminders, more than one subscription, accounts, sharing with the
generator owner, kWh-based (meter) billing.
