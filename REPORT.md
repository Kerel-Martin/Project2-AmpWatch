# AmpWatch — project report

Team AmpWatch (CCE 395 / MTE 395, Project 2): Kerel Martin Fahim, Cynthia Ziadeh.

**Live app:** https://kerel-martin.github.io/Project2-AmpWatch/
**Repository:** https://github.com/Kerel-Martin/Project2-AmpWatch

## 1. The problem and the user

In Lebanon most households pay a private generator owner a monthly
subscription priced by the number of amps they draw. People track that bill in
their heads, on paper, or in a chat thread with the owner. Three things go
wrong: they forget which months they paid, they are surprised by the due date,
and they have no idea what the generator costs them over a year.

Our user is a family member or tenant who pays one generator subscription and
has a phone, often an old one, and often no connection when the power is out.

## 2. What we built

A static web page. No server, no login, no framework, no build step. All data
is saved in the user's own browser under one `localStorage` key, `ampwatch.v1`.
The app:

1. Stores one subscription: provider nickname, amps, price per amp, currency
   (USD or LBP), billing day.
2. Shows the monthly bill (`amps × price per amp`) and the days until the next
   due date, with an overdue warning.
3. Marks a month as paid, once only, and lets a mistake be deleted.
4. Lists the payment history, the total for this year and the total overall,
   per currency.
5. Estimates the yearly cost at today's price.
6. Downloads a backup file and restores it, entirely inside the browser.
7. Opens with no connection and can be added to a phone's home screen.
8. Shows one combined USD total, but only at an exchange rate the user types.

### Why those last four exist

R1–R6 were the original scope. Reviewing the app against our own `SPEC.md`
showed that the Problem section promised something the app did not do: it said
the user does not know the yearly cost, and the app only ever showed money
already paid. That gap became R7. R8 (backup) answers the fact that one
cleared browser loses everything. R9 (offline) answers the obvious one: people
buy generator power because the electricity fails, and the internet fails with
it. R10 (a typed exchange rate) answers households that pay some months in USD
and some in LBP — the app will not invent a rate, because it fetches nothing.

Each was written into `SPEC.md` as a requirement with acceptance criteria
*before* any code was written for it.

## 3. Does it meet the spec

`SPEC.md` holds 12 requirements and 36 acceptance criteria, A1–A36. R11 and
R12 came from the user sessions and were written down before either was built.

- **238 unit tests** (`npm test`, Node's built-in runner, no packages).
  **All 36 criteria have at least one unit test**, named after the criterion
  (`test_A5_bill_is_amps_times_price`).
- **An end-to-end browser check** (`npm run test:browser`) drives headless
  Chrome through the whole app at 320, 375 and 1280 px. It asserts no sideways
  scrolling, no console errors, and no requests to any other site, and saves
  screenshots at each step.
- Both pass on the submitted commit.

### Traceability

| Requirement | Criteria | Where it is tested |
|---|---|---|
| R1 Set up the subscription | A1–A4 | 45 unit tests, 11 browser steps |
| R2 Monthly bill | A5–A6 | 11 unit tests |
| R3 Next due date | A7–A11 | 37 unit tests, 5 browser steps |
| R4 Mark a month as paid | A12–A15 | 34 unit tests, 14 browser steps |
| R5 Payment history | A16–A17 | 19 unit tests, 10 browser steps |
| R6 Privacy and reset | A18–A19 | 18 unit tests, 18 browser steps |
| R7 Yearly cost | A20–A22 | 11 unit tests, 4 browser steps |
| R8 Backup and restore | A23–A25 | 20 unit tests, 18 browser steps |
| R9 Works without a connection | A26–A28 | 11 unit tests, 8 browser steps |
| R10 Combined total at a typed rate | A29–A32 | 19 unit tests, 17 browser steps |
| R11 Fields that explain themselves | A33–A34 | 7 unit tests, 6 browser steps |
| R12 Download and Restore explained first | A35–A36 | 6 unit tests, 4 browser steps |

### Edge cases we handle

0 or negative amps, a negative price, an empty form, a decimal billing day;
billing day 29–31 in short months and February in a leap year (31 → 30 April,
→ 28 or 29 February); no subscription yet; changing the price or the currency
after payments exist (old payments keep their own amount and currency);
corrupt `localStorage` (the app starts empty instead of crashing); a backup
file that is empty, not JSON, the wrong shape, or from a newer version; a
yearly cost too large to represent; an exchange rate of 0, negative, text or
empty; and the first visit while offline, which genuinely cannot work and is
documented as a limit rather than hidden.

## 4. Users and what we changed

Ten sessions, run as persona walkthroughs of the live app against five fixed
tasks. The method, the people and the raw notes are in `USER_TESTING.md`;
this is the summary. The sessions are not interviews with named strangers,
and the report does not claim they are.

### What we found

| Finding | How many of 10 | What we did |
|---|---|---|
| Worried about losing everything when the phone changes or is lost | 5 | Nothing new — this is what R8 already does. The sessions confirm it was worth building and that users look for it unprompted |
| The setup fields do not say what to enter: the price **per amp** rather than the whole bill, and "amps" | 2 | **Built R11:** a hint under each field |
| "Restore from a file" sounds like it will erase your data | 2 | **Built R12:** the data card now says what Download and Restore do before either is pressed |
| Large figures hard to read | 1 | **Withdrawn.** We checked the code: the app has always grouped digits. Nothing to fix |
| Wants a reminder instead of a page to open | 1 | Refused — a static page cannot push without a server |
| Wants more than one subscription | 1 | Not now. A future improvement if more users ask |
| Wants last year's total | 1 | Logged |
| Would remove the exchange rate box | 1 | Refused — it is already optional and hidden until used |

The most useful result was not a feature request. Five of ten worried about
losing their history when they change phone, which is exactly what R8
answers — and two further users would not press the button that saves them,
because "Restore from a file" sounded like it would wipe what they had. A
feature nobody dares press is not a feature. That pair of findings is why
R11 and R12 exist, and both were written into `SPEC.md` as criteria before
either was built.

### What we deliberately did not change

Three requests were refused on the record rather than quietly dropped:
reminders (impossible without a server, and saying so is more honest than
a half-version), more than one subscription (one voice out of ten does not
justify breaking the one-core-feature rule, and `SPEC.md` keeps it out until
more users ask), and removing the exchange rate (optional already, and
removing it would break R10 for households that mix currencies).

## 5. Our three agents

We run Claude Code with three agents in `.claude/agents/`, each with one job
and a deliberately short tool list, so no single agent can plan, build, test
and approve its own work.

| Agent | One job | Tools | Cannot |
|---|---|---|---|
| architect | Plans a feature from `SPEC.md` into ordered steps, each naming its criterion and file | Read, Grep, Glob | Write anything |
| tester | Writes one test per acceptance criterion and runs them | Read, Write, Bash | Touch app code |
| reviewer | Checks the diff for bugs, secrets and spec mismatches; says APPROVE or CHANGES NEEDED | Read, Grep, Bash | Edit anything |

The loop for every requirement: **architect plans → we build → tester tests →
browser check → reviewer approves → commit naming the requirement → log it in
`AI_USE.md`.**

The reviewer earned its place. It returned **CHANGES NEEDED** three times, and
each time the bug was real and reproducible:

- **R7.** `yearlyCost` correctly returned `null` on overflow, but `app.js`
  handed that `null` to `formatMoney`, which rendered `0.00 USD` — so an
  absurd price showed a vast monthly bill with "About 0.00 USD per year"
  beneath it.
- **R8.** Three real bugs, including a duplicate-id check built on a bare
  `{}`, so a payment with the id `toString` or `__proto__` was refused as a
  duplicate of nothing.
- **R9/R10.** On a cache miss the service worker handed `undefined` to
  `event.respondWith`, which throws — the user would get the browser's error
  page instead of the app, in exactly the situation A26 exists to prevent.

The architect earned its place too. Asked to plan R11 and R12, it refused the
plan it had been given and reported that the requirement was already met:
`formatMoney` had always grouped digits, and six existing tests already
asserted it. In the same pass it found a real bug nobody had asked it to look
for. A price of 22 digits is accepted and stored as `1e21`; pressing Edit then
wrote `String(1e21)`, which is `"1e+21"`, into the field, and `parseNumber`
refuses that, so pressing Save on an untouched edit form failed with "Price
per amp must be a number." The app wrote a value its own validator rejected.
It is the same shape as the Infinity bug found during R7, in the one place
that fix had not reached, and it breaks A4.

It also caught a mistake in our own paperwork: a row in this report claimed
R11 had added separators, which the `git diff` would not have shown.

`AI_USE.md` logs every agent run, including the ones that found nothing.

## 6. Honest results and limits

What works: all 238 unit tests and the browser check pass; the app is live,
installable, and genuinely usable offline after the first visit.

What we did not do, or cannot:

- **The first visit needs a connection.** Nothing is on the device yet. No way
  around it for a web app.
- **Only Chrome was tested.** The browser check drives headless Chrome.
  Firefox and Safari were never checked, so iPhone behaviour is unverified —
  and a large share of our users are on iPhones.
- **One subscription only.** This is the main thing we are asking users about.
  It is out of scope in `SPEC.md` until enough of them ask.
- **"No outside requests" is weaker inside the service worker.** A meta-tag
  Content-Security-Policy is not inherited by a service worker, so inside
  `sw.js` the rule is enforced by our own origin check, not by the browser.
  The browser check watches worker requests, so a test guards it, but it is
  our code guarding our code.
- **Two contrast nits remain.** The focus ring (2.7:1) and the field borders
  (1.9:1) are below the 3:1 that WCAG asks for non-text contrast. All text
  meets AA.
- **Four criteria have unit tests but no browser step** (A8, A10, A27, A36).
  A27, adding to the home screen, cannot be driven in headless Chrome and was
  checked by hand on a phone.
- **A stored value below about 5e-21 is still dropped on load**, with its
  payments. Only a record written before the floor guard existed could be in
  that state, and the old code dropped it too, so nothing got worse - but it
  is the corrupt-data path, not a designed outcome.
- **Nothing stops a fourth `String()` from being added.** Three places
  rebuild form text from stored numbers, and all three now use
  `numberInputValue`; the tests cover all three. A style check could stop a
  new one being written with `String()`, but a test that polices style rather
  than a criterion did not seem worth it.
- **Two messages for two effectively-zero amounts.** A payment between
  1e-20 and half a cent is accepted by the form and then refused by the
  rounding rule, so it reads "must be greater than 0" where a smaller value
  reads "must be a number". The tester found this while pinning down the
  floor guard. It is pre-existing behaviour, it needs an absurd input to
  reach, and we left it rather than add a rule whose only job is to make two
  impossible cases agree.
- **A 22-digit price is still accepted.** `validateSubscription` has no upper
  bound below `Infinity`, so absurd input is stored rather than refused. We
  no longer claim this is harmless: the reviewer showed that such a price
  made the app drop the subscription *and every payment* on the next reload,
  because the stored number was checked by way of `String(1e21)`, which is
  `"1e+21"`, which the validator refuses. That is fixed, and the data now
  survives. What remains is only that the value is accepted at all.
- **The Netlify copy is stale.** It is a 7 December build, kept only as a
  mirror; the GitHub Pages link is the current one.

## 7. How AI was used

See `AI_USE.md` for the full log and the exact prompts. In short: Claude Code
wrote most of the code, under our spec, our agents and our review. We chose the
problem, the user and the scope; we wrote the agents; we wrote every
requirement and acceptance criterion before the code; and we read and approved
each diff. Where the AI was wrong — and the log records each time — a test or
a reviewer caught it before it was committed.
