# AI_USE.md — how we used AI

We build AmpWatch with **Claude Code** (Anthropic, model Claude Opus 5.5) in
the terminal. This file is our honest log of what the AI did and what we did.
We keep adding to it as the project goes on.

## What the team did

- Chose the problem (generator bills in Lebanon) and the user, and wrote the
  pitch (Milestone 1).
- Wrote the three agents in `.claude/agents/` (architect, tester, reviewer),
  each with one job and limited tools.
- Decided the scope: one subscription, no login, no server, data only in the
  browser, USD or LBP.
- Review the spec, the app and the tests, and approve each commit.

## How Milestone 2 is built

Every requirement in `SPEC.md` (R1–R6) goes through the same loop, set in
`CLAUDE.md`:

1. **architect** subagent plans the steps and edge cases from `SPEC.md` (read-only).
2. Claude Code builds the plan (phone and laptop layouts).
3. **tester** subagent writes one test per acceptance criterion in `tests/` and runs them.
4. **reviewer** subagent checks the diff and gives APPROVE or CHANGES NEEDED.
5. Only after APPROVE: commit naming the requirement, then push.

### An earlier attempt we threw away

On 7 Dec 2026 Claude Code first built a whole version on its own in one
session, without running our agents. We removed it (commits `4731d6d` and
`4e4e009`) and kept only `SPEC.md`, `CLAUDE.md` and `README.md` from it, so
that the app itself is built through the agent loop below.

## Rules we follow

- No real personal data in prompts, code, tests or commits.
- We do not accept code we do not understand.
- A failing test means a bug or a spec change, never "edit the test until it passes".

## Subagent log

One line per subagent run.

| Date | Requirement | Agent | Result |
|---|---|---|---|
| 2026-12-07 | R1 | architect | Planned R1 (A1–A4) plus the foundation: `package.json`, `.gitignore` with `.env`, the `ampwatch.v1` data shape (each payment keeps its own amount and currency; `createdOn` kept for A11), and `logic.js` API (`validateSubscription`, `saveSubscription`, `parseState`). Claude Code built it as planned. |
| 2026-12-07 | R1 | tester | Wrote 26 tests for A1–A4 in `tests/logic.test.js` (empty form, 0/negative amps and price, decimal billing day, corrupted storage, currency change keeps old payments): 26/26 pass. Found that `node --test tests/` fails on Node 24; Claude Code fixed the `npm test` script to `tests/*.test.js`. |
| 2026-12-07 | R1 | reviewer | **APPROVE.** Reran 26/26 unit tests and the browser check. Follow-ups: a stored provider that is not text passed `parseState`; the summary rounded the price per amp; Node 22+ (not 18+) is needed for the browser check. Fixed in R2 and in the final docs update. |
| 2026-12-07 | R2 | architect | Planned R2 (A5–A6): one pure `monthlyBill(subscription)` using `roundMoney`, a full-width "Monthly bill" line on the summary, tests for 5 × 12 = 60 USD, 2.5 × 3.33 = 8.33 USD and LBP whole-pound rounding. |
| 2026-12-07 | R2 | tester | Added 10 tests (A5, A6, `formatPrice`, and the R1 fix for a stored provider that is not text): 36/36 pass, including 2.5 × 3.33 = 8.33 USD and LBP half-up to whole pounds. |
| 2026-12-07 | R2 | reviewer | **APPROVE.** 36/36 pass. Small notes: `formatPrice` comment overstated "never rounded" (it shows up to 6 decimals); `monthlyBill` could return Infinity for absurd input; showing LBP price-per-amp decimals needs a team decision on CLAUDE.md rule 7. First two fixed in R3. |
| 2026-12-07 | R3 | architect | Planned R3 (A7–A11): `dueDateFor`, `nextDue` (skips paid months), `overdue`, UTC-only `daysBetween`. Interpretations: "passed" = strictly before today; only the single most recent due date counts for A11; "existed in that month" = that month's due date is on or after `createdOn`. |
| 2026-12-07 | R3 | tester | Added 38 tests (A7–A11 plus the R2 Infinity follow-up): 74/74 pass. Covers billing day 31 in April, February 2026/2028/2100, December→January, due today, repeated skipping of paid months, and the `createdOn` rule for the overdue warning. |
| 2026-12-07 | R3 | reviewer | **APPROVE.** 74/74 pass; no time-zone risk found (`{y,m,d}` compares, UTC-only day counts). Note for the team: past due dates use the current billing day, so changing it can make an overdue warning appear at once. |
| 2026-12-07 | R4 | architect | Planned R4 (A12–A15): month choices 12 back to 2 ahead without paid months, default month with a fallback when later months are prepaid, `validatePayment` (amount > 0 after rounding), duplicate month refused in logic, delete by id. Builds the payments list once here so R5 only adds ordering tests and totals. |
| 2026-12-07 | R5 | architect | Planned R5 (A16–A17): `paymentTotals(payments, year)` per currency by bill month with running `roundMoney`, `totalLines` (USD then LBP, only currencies with payments), totals above the list, one column at 320 px. |
| 2026-12-07 | R6 | architect | Planned R6 (A18–A19): "Delete all data" with `window.confirm`, removes only the `ampwatch.v1` key (never `localStorage.clear()`, since all github.io projects of one account share storage), keeps data if removal fails, a Content-Security-Policy meta tag (`connect-src 'none'`, `form-action 'none'`), and a static scan test for outside URLs. |
| 2026-12-07 | R4 | tester | Added 24 tests (A12–A15): 98/98 pass. Covers the 15-month range across a year, default month and its fallback when later months are prepaid, rounding the amount, duplicate months refused, amounts 0 / -5 / 0.004 USD / 0.4 LBP refused, delete and unique ids. |
| 2026-12-07 | R4 | reviewer | **APPROVE.** 98/98 pass; duplicate month refused inside `addPayment`, `textContent` only. Minor follow-ups (fixed in R5): announce a refused payment, `addPayment` should itself refuse amounts ≤ 0, `deletePayment` without a subscription, default amount shown as "8.3" instead of "8.30". |
| 2026-12-07 | R5 | tester | Added 23 tests (A16, A17 and the four R4 follow-ups): 121/121 pass. Covers newest month first across a year, December bill paid in January counting for December's year, USD and LBP never added together, 0.1 + 0.2 = 0.30 USD. |
| 2026-12-07 | R5 | reviewer | **APPROVE.** 121/121 pass; totals by bill month, per currency, rounded on every addition. Minor hardening (done in R6): `addPayment` should round before checking > 0, and return which field failed instead of app.js matching the message text. |
| 2026-12-07 | R6 | tester | Added 22 tests (A18, A19 static scan of the app files for outside URLs, network calls, `innerHTML` and the CSP tag, plus the R5 follow-ups): 143/143 pass. Claude Code also opened `index.html` from disk (`file://`) in headless Chrome with the CSP: no CSP errors and the app runs. Firefox and Safari not checked yet. |
| 2026-12-07 | R6 | reviewer | **APPROVE.** 143/143 pass; every criterion A1–A19 has at least one test. Found a real gap: a second tab in edit mode kept the deleted values in its form and could save them back. Claude Code fixed it (shared `resetPage()`), added a browser step for it, and the reviewer re-checked: **APPROVE.** Open notes: the A19 text scan cannot catch disguised network calls (the browser check's request monitor is the real guard); the README lists the team's real names (team decision). |
| 2026-12-07 | Style | Claude Code | Restyled `css/style.css` only: warm cream page, white cards with a soft shadow, terracotta accent, highlighted monthly bill and totals panels, more spacing on phones. No JS, HTML or acceptance criteria changed; contrast kept at WCAG AA. Browser check passes at 375, 320 and 1280 px. |
| 2026-12-07 | Style | tester | Ran `npm test`: 143/143 pass. Confirmed only `css/style.css` changed, every class used by the page still has a rule, `[hidden]` still hides, and no `url()`, `@import` or web fonts (A19). |
| 2026-12-07 | Style | reviewer | **APPROVE.** Only CSS and this log changed; 143/143 pass; no outside requests; all text meets WCAG AA (accent on the bill panel is large text, 4.4:1 against 3:1 needed). Open notes: the focus ring (#e0892e, 2.7:1) and field borders (#c9bcae, 1.9:1) are under the 3:1 for non-text contrast; the focus ring is still better than before. |
| 2026-12-07 | R5 | Claude Code | Fixed the payment-list wrap on narrow phones: the amount no longer carries a " · " in its text (`js/app.js`). On phones it sits on its own line under the month; from 600 px a CSS-only dot joins them (`content: "·" / ""`, skipped by screen readers). Added browser checks for both layouts. |
| 2026-12-07 | R5 | tester | 143/143 unit tests pass; browser check passes at 375, 320 and 1280 px including the three new layout checks. Looked at the 320 px screenshot: each row reads month / amount / "Paid on …" with Delete beside it, no line starts with "·", no sideways scroll. |
| 2026-12-07 | R5 | reviewer | **APPROVE.** `textContent` only, `logic.js` untouched, no outside requests, 143/143 pass; the CSS dot is skipped by screen readers. Non-blocking notes: the browser check repeats the 600 px breakpoint instead of using `matchMedia`; a row between 600 and 700 px could in theory still wrap at the space (not reachable with current widths). |
| 2026-12-07 | Deploy | Claude Code | Deployed the committed files (`git archive HEAD`) to Netlify with `netlify-cli deploy --prod --no-build --allow-anonymous`; in Chrome the user's new Netlify account (via GitHub) claimed the site and Claude Code set its visibility to Public. Verified HTTP 200 without login by curl and a fresh headless Chrome at 320 px. Added the Netlify link to README.md (the GitHub Pages link returned 404). |
