# AmpWatch — project report

Team AmpWatch (CCE 395 / MTE 395, Project 2): Kerel Martin Fahim, Cynthia Ziadeh.

**Live app:** https://kerel-martin.github.io/Project2-AmpWatch/\
**Repository:** https://github.com/Kerel-Martin/Project2-AmpWatch

Contents: 1 Problem · 2 Design · 3 Users and what they said · 4 Results
against `SPEC.md` · 5 Limitations · Appendix A AI Use Disclosure ·
Appendix B Agents

## 1. Problem

In Lebanon most households pay a private generator owner a monthly
subscription priced by the number of amps they draw. People track that bill in
their heads, on paper, or in a chat thread with the owner. Three things go
wrong: they forget which months they paid, they are surprised by the due date,
and they have no idea what the generator costs them over a year.

**Who has it:** a family member or tenant who pays one generator subscription
and has a phone, often an old one, and often no connection when the power is
out.

**The one core feature:** track one generator subscription — what this
month's bill is, when it is due, and which months are paid.

## 2. Design

A static web page: plain HTML, CSS and JavaScript. No server, no login, no
framework, no build step. All data is saved in the user's own browser under one
`localStorage` key, `ampwatch.v1`, so nothing about the user ever leaves the
device. Hosted on GitHub Pages.

| File | Job |
|---|---|
| `index.html` | The page: setup, subscription, pay, payments and data cards |
| `js/logic.js` | Every calculation and check, no DOM, so Node can test it |
| `js/app.js` | DOM and events only; calls `logic.js` |
| `css/style.css` | Mobile first; works at 320 px with no sideways scrolling |
| `sw.js`, `manifest.json` | Offline use and "add to home screen" |

What the app does:

1. Stores one subscription: provider nickname, amps, price per amp, currency
   (USD or LBP), billing day (R1).
2. Shows the monthly bill (`amps × price per amp`) and the days until the next
   due date, with an overdue warning (R2, R3).
3. Marks a month as paid, once only, and lets a mistake be deleted (R4).
4. Lists the payment history, this year's total and the overall total, per
   currency (R5). A "Delete all data" button, and no outside requests (R6).
5. Estimates the yearly cost at today's price (R7).
6. Downloads a backup file and restores it, entirely inside the browser (R8).
7. Opens with no connection and installs on a phone's home screen (R9).
8. Shows one combined total, only at an exchange rate the user types (R10).
9. Explains its setup fields and its Download / Restore buttons (R11, R12).

R1–R6 were the original scope. R7 closed a gap between our own Problem
statement and the app (it promised the yearly cost and never showed it). R8
exists because one cleared browser loses everything, R9 because the internet
fails when the electricity does, and R10 because households pay some months in
USD and some in LBP. R11 and R12 came from the persona walkthroughs (section 3.2). Each was
written into `SPEC.md` with acceptance criteria *before* any code.

## 3. Users and what they said

### 3.1 Real users

> **To fill in before submitting.** Milestone 3 needs at least 10 people
> outside the class. The method, the feedback form and the evidence checklist
> are in `USER_TESTING.md`, Part 1. Replace this box with the table below,
> filled from the form results.

| Evidence | Result |
|---|---|
| People who used the live app (outside the class) | _n_ |
| Feedback form responses | _n_ (screenshot of the summary in the appendix) |
| Would use it next month (Q9) | _n of N_ |
| Most common problem | _…_ |
| What we changed because of it | _…_ |

### 3.2 Earlier walkthroughs, and what we changed

Before the real sessions we ran ten persona walkthroughs of the live app against
five fixed tasks (`USER_TESTING.md`, Part 2). They are **not** real users and
are not counted as such; they were how we found the first problems.

| Finding | Of 10 | What we did |
|---|---|---|
| Worried about losing everything when the phone changes | 5 | Nothing new: R8 already does it |
| Setup fields unclear: price **per amp**, not the whole bill; "amps" | 2 | **Built R11:** a hint under each field |
| "Restore from a file" sounds like it erases your data | 2 | **Built R12:** the data card says what both buttons do |
| Large figures hard to read | 1 | Withdrawn: digits were always grouped |
| Wants a reminder | 1 | Refused: a static page cannot push without a server |
| Wants more than one subscription | 1 | Out of scope until more users ask |
| Wants last year's total | 1 | Logged |
| Would remove the exchange-rate box | 1 | Refused: already optional |

The most useful result was not a feature request: five worried about losing
their history, and two would not press the button that protects it because
"Restore" sounded destructive. A feature nobody dares press is not a feature —
that is why R11 and R12 exist.

## 4. Results against SPEC.md

`SPEC.md` holds 12 requirements and 36 acceptance criteria (A1–A36).

- **238 unit tests** (`npm test`, Node's built-in runner, no packages), all
  passing. **Every criterion has at least one test**, named after it
  (`test_A5_bill_is_amps_times_price`).
- **An end-to-end browser check** (`npm run test:browser`) drives headless
  Chrome through the whole app at 320, 375 and 1280 px. It asserts no sideways
  scrolling, no console errors and no requests to any other site.
- The app works at phone (320, 375 px) and laptop (1280 px) widths in
  the browser check; adding it to a phone's home screen (A27) was checked by
  hand on one phone.

| Requirement | Criteria | Unit tests | Browser steps | Met |
|---|---|---|---|---|
| R1 Set up the subscription | A1–A4 | 45 | 11 | Yes |
| R2 Monthly bill | A5–A6 | 11 | — | Yes |
| R3 Next due date | A7–A11 | 37 | 5 | Yes |
| R4 Mark a month as paid | A12–A15 | 34 | 14 | Yes |
| R5 Payment history | A16–A17 | 19 | 10 | Yes |
| R6 Privacy and reset | A18–A19 | 18 | 18 | Yes |
| R7 Yearly cost | A20–A22 | 11 | 4 | Yes |
| R8 Backup and restore | A23–A25 | 20 | 18 | Yes |
| R9 Works without a connection | A26–A28 | 11 | 8 | Yes |
| R10 Combined total at a typed rate | A29–A32 | 19 | 17 | Yes |
| R11 Fields that explain themselves | A33–A34 | 7 | 6 | Yes |
| R12 Download and Restore explained | A35–A36 | 6 | 4 | Yes |

**Edge cases handled:** 0 or negative amps, negative price, empty form, decimal
billing day; billing day 29–31 in short months and leap-year February; no
subscription yet; changing price or currency after payments exist (old
payments keep their own amount and currency); corrupt `localStorage` (the app
starts empty instead of crashing); a backup file that is empty, not JSON, the
wrong shape or from a newer version; an exchange rate of 0, negative or text.

## 5. Limitations

- **One device, one browser.** Data does not follow the user to another phone
  except through a downloaded backup file, and clearing the browser erases it.
- **One subscription only.** Out of scope in `SPEC.md` until users ask.
- **No reminders.** The overdue warning shows only when the app is opened; a
  static page cannot push without a server.
- **The first visit needs a connection.** Offline works only after it.
- **Only Chrome was tested automatically.** Firefox and Safari were not, so
  iPhone behaviour is unverified.
- **The no-outside-requests rule is weaker inside the service worker,** which
  does not inherit the page's Content-Security-Policy; our own origin check and
  the browser check guard it instead.
- **Two contrast nits:** the focus ring (2.7:1) and field borders (1.9:1) are
  below WCAG's 3:1 for non-text contrast. All text meets AA.
- **Absurd numbers** (a 22-digit price) are still accepted, though they no
  longer corrupt saved data; four criteria (A8, A10, A27, A36) have unit tests
  but no browser step.
- **The Netlify copy is stale** (7 December build); the GitHub Pages link is
  the current one.

## Appendix A — AI Use Disclosure

**Tool:** Claude Code (Anthropic, model Claude Opus 5.5), in the terminal.
The full log, with the exact prompts and one line per agent run, is
`AI_USE.md` in the repository.

**What the AI did:** wrote most of the code, the tests and drafts of the
documents, under our spec and through our three agents (Appendix B).

**What we did:** chose the problem, the user and the one core feature; wrote
the pitch and the three agents; wrote or approved every requirement and
acceptance criterion before its code; read and approved each diff; ran the
persona walkthroughs (add "and the real-user sessions" once section 3.1 is
filled in).

**How we kept it honest:**

- Every change traces to a requirement in `SPEC.md`; anything else is refused.
- A failing test means a bug or a spec change, never "edit the test".
- No real personal data in prompts, code, tests or commits.
- On 7 December the AI first built a whole version alone without our agents;
  we deleted it (commits `4731d6d`, `4e4e009`) and rebuilt through the loop.
- In some sessions Claude Code was started outside the repo, so the agent
  files did not load by name; the roles were then run as subagents given the
  exact text of our agent files. `AI_USE.md` says which sessions.
- Where the AI was wrong, a test or the reviewer caught it before commit.

## Appendix B — Agents

Three agents in `.claude/agents/`, each with one job and a short tool list, so
no single agent can plan, build, test and approve its own work.

| Agent | One job | Tools | Cannot |
|---|---|---|---|
| architect | Plans a feature from `SPEC.md` into ordered steps, each naming its file and criterion | Read, Grep, Glob | Write anything |
| tester | Writes one test per acceptance criterion and runs them | Read, Write, Bash | Touch app code |
| reviewer | Checks the diff for bugs, secrets and spec mismatches; says APPROVE or CHANGES NEEDED | Read, Grep, Bash | Edit anything |

**The loop for every requirement:** architect plans → we build → tester tests →
browser check → reviewer approves → commit naming the requirement → log it in
`AI_USE.md`.

**What they caught.** The reviewer returned CHANGES NEEDED three times, each a
real, reproducible bug:

- **R7:** an overflowing yearly cost (`null`) was rendered as "0.00 USD".
- **R8:** a duplicate-id check built on a bare `{}` refused a payment with the
  id `toString` as a duplicate of nothing; a deep backup file could crash
  restore.
- **R9/R10:** on a cache miss the service worker passed `undefined` to
  `event.respondWith`, showing the browser's error page offline — the exact
  case A26 exists to prevent.

The architect, asked to plan R11/R12, reported that one requested change was
already met (digits were always grouped) and found a bug nobody asked about:
a 22-digit price was stored as `1e21`, written back into the edit form as
`"1e+21"`, and then refused by our own validator, breaking A4.
