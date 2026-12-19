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

### A note on the agents in this session (19 Dec 2026)

Claude Code was started from the home folder, not from the repo, so it did not
load `.claude/agents/`. The architect, tester and reviewer roles below were run
as subagents given the exact contents of our agent files as their instructions,
not as the named agents. The roles and tool limits were the same; the loading
was not. Starting Claude Code inside the repo loads them properly.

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
| 2026-12-19 | R7-R10 | team | Decided on four additions after reviewing the app against SPEC.md: R7 yearly cost, R8 backup and restore, R9 works offline, R10 one combined total at a rate the user types. Wrote them into SPEC.md (A20-A32) with their edge cases before any code, so each still traces to a requirement. Kept "more than one subscription" out of scope and named it as the question to put to real users. |
| 2026-12-19 | R7 | Claude Code | Found the gap that R7 fixes: SPEC.md's Problem says the user "does not know what the generator costs them per year" and the README promised it, but the app only ever showed money already paid. Nothing was forward-looking. |
| 2026-12-19 | R7-R10 | architect | Planned all four from SPEC.md (read-only). Answered three risks we had got wrong: a meta-tag CSP is not inherited by a service worker, so `connect-src 'none'` can stay (R9); `parseState` must not be reused alone for restore, because it is deliberately forgiving and a corrupt file would "restore" as an empty app over good data (R8); and the state `version` must stay 1, because `parseState` wipes anything else, so the rate is an optional field instead (R10). Also warned that `manifest.webmanifest` is served as octet-stream by `python -m http.server` and would fail the browser check on a console error. |
| 2026-12-19 | R7 | Claude Code | Built R7: `yearlyCost` in `logic.js` (rounded bill x 12, null rather than Infinity), a second line in the bill panel, and a CSS rule. `app.js` gained 4 lines and no calculation. |
| 2026-12-19 | R7 | tester | Added 10 unit tests for A20-A22 (USD, USD rounding 8.33 -> 99.96, LBP whole pounds, after an edit, after a currency change, independent of payments, no subscription, absurd values) and 4 browser checks at 320, 375 and 1280 px: 153/153 pass. |
| 2026-12-19 | R7 | reviewer | **CHANGES NEEDED**, and it was right. `yearlyCost` correctly returns null on overflow, but `app.js` passed that null to `formatMoney`, which renders "0.00 USD" - so a 306-digit price (which `validateSubscription` accepts) showed a vast monthly bill with "About 0.00 USD per year" underneath it. We reproduced it before fixing. Also caught that README.md and CLAUDE.md still said R1-R6 / A1-A19. Both fixed, a test added to pin the null down, plus two CSS nits. Re-ran: 154/154 unit tests and the browser check pass. |
| 2026-12-19 | A2 | reviewer | Found a pre-existing gap while reviewing R7, logged for its own fix: `validateSubscription` accepts a 400-digit price as `Infinity`, so the monthly bill itself reads "0.00 USD". Not caused by R7. |
| 2026-12-19 | R8 | Claude Code | Built R8: `parseBackup` (strict), `serializeBackup`, `backupFileName`, `restoreMessage` in `logic.js`; Download and Restore in the `Your data` card. The file is made with a Blob and read with `File.text()`: no network, so A19 is untouched. The data card was deliberately made always visible, because someone restoring onto a new phone has no data and must still reach Restore; one A18 browser assertion was updated for that on purpose. |
| 2026-12-19 | R8 | tester | Added 15 unit tests for A23-A25 and 18 browser checks, including that a refused restore leaves `localStorage` byte for byte unchanged: 169/169 pass. |
| 2026-12-19 | R8 | reviewer | **CHANGES NEEDED**, and all three were real. (1) The duplicate-id check used a bare `{}`, which inherits `Object.prototype`, so a single payment with the id `toString` or `__proto__` was refused as a duplicate of nothing. (2) `parseBackup` could throw instead of returning: a subscription carrying a 60000-deep unknown field passed validation and then blew the stack in `JSON.stringify`. (3) The A19 blob check in the browser test prefix-matched instead of parsing, so `blob:http://127.0.0.1:8765@evil.com/x` passed it (no real leak, since blob URLs never reach the network, but the test was not testing what it claimed). It also found that the restore confirm never named the subscription, only payments, and that `billingDay` could be stored as a string. We reproduced each one, fixed them, moved the backup text into `logic.js` so A23 is testable, dropped two exports nothing used, and added 5 tests that pin the bugs down. |
| 2026-12-19 | R9 | Claude Code | Built R9: `sw.js` (network first, explicit 9-file precache list, versioned cache, cross-origin requests passed through untouched), `manifest.json`, and our own icons. Named it `manifest.json`, not `.webmanifest`, because `python -m http.server` serves that extension as octet-stream and Chrome would log a console error. `connect-src 'none'` was kept exactly as it was; `worker-src 'self'` and `manifest-src 'self'` were spelled out. |
| 2026-12-19 | R9 | tester | Added 9 unit tests (every precached path is relative, our own, and really on disk; the cache name is versioned; the worker never stores another origin; the manifest's icons exist) and 8 browser checks that cut Chrome's network and reload: the app opens offline, shows the saved data, calculates the bill and records a payment with no connection: 178/178 pass. |
| 2026-12-19 | R10 | Claude Code | Built R10: `rate` as an optional top-level field with `version` kept at 1, because `parseState` wipes anything else and bumping it would delete the data of everyone already using the app. Added a `nextState` helper so the four functions that rebuild state cannot silently drop a field, plus `validateRate`, `setRate`, `combinedTotals` and `combinedLabel`, and the rate form under the totals. `paymentTotals` and `totalLines` were not touched, so A17 is unchanged by construction. |
| 2026-12-19 | R10 | tester | Added 15 unit tests (A29-A32, a rate surviving every state change, data saved before R10 still loading, a corrupt stored rate degrading to null without losing the subscription) and 17 browser checks: 198/198 pass. |
| 2026-12-19 | R8-R10 | team | These three share `index.html`, `js/app.js` and the test files, so they went in as one commit naming all three rather than a commit labelled R8 that quietly carried R9 and R10. |
| 2026-12-19 | R9, R10 | reviewer | **CHANGES NEEDED**, and it found two real offline bugs in `sw.js`. (1) On a cache miss the offline path handed `undefined` to `event.respondWith`, which throws: the user would get the browser's error page instead of the app, and a console error, in exactly the case A26 exists to cover. Reachable whenever `index.html` is not cached (a failed `addAll`, eviction, cleared site data). (2) The `cache.put` was a floating promise with no `catch` and outside `waitUntil`, so a full quota became an unhandled rejection and the worker could be killed mid-write. It also found two comments that promised more than the code did, and two exports nothing called. Fixed all of them, bumped the cache to `ampwatch-v2` because precached files changed, moved the rate box below the payment list, and made a saved rate come back as plain digits so `1e21` does not come back as `1e+21` and fail its own validation. 4 tests added; 202/202 pass. |
| 2026-12-19 | R9, R10 | reviewer | Confirmed what we had got right, which is worth recording too: the CSP reasoning (a meta CSP is never inherited by a service worker, so `connect-src 'none'` could stay), `nextState` covering every path that rebuilds state, keeping `version: 1` so no existing user's data is wiped, `combinedTotals` arithmetic and rounding, `validateRate` refusing exponent notation and unicode digits, and the 512 icon being genuinely inside the maskable safe zone (checked by decoding the PNG, not by trusting the manifest). |
| 2026-12-19 | A19 | reviewer | Recorded a consequence of R9 for the report: inside the service worker, "no outside requests" is enforced only by our own origin check in `sw.js`, not by any browser policy, because a worker has no CSP. The browser check still observes worker requests, so the test guards it. |
| 2026-12-19 | A2 | Claude Code | Fixed the gap the reviewer logged during R7: a 400-digit price is all digits, so the number pattern accepted it, but `Number()` makes it `Infinity`, which is neither `NaN` nor `<= 0`, so it saved and the monthly bill then read "0.00 USD". The guard went into `parseNumber`, which covers amps, price, billing day, the payment amount and the exchange rate in one place. 6 tests added; 204/204 pass. |
