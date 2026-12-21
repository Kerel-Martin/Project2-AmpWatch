# CLAUDE.md — rules for Claude Code in this repo

## Project

AmpWatch, the Generator Bill Tracker: a static web page that tracks one
generator subscription and its monthly payments. `SPEC.md` is the source of
truth: every change must trace to a requirement (R1–R15) and its acceptance
criteria (A1–A55).

## Stack (do not change without the team agreeing)

- Plain HTML, CSS and JavaScript. No framework, no build step, no npm packages.
- Data lives only in the browser's `localStorage` under the key `ampwatch.v1`.
- Hosted on GitHub Pages from the `main` branch, root folder.

## Files

- `index.html`: the page.
- `css/style.css`: styles, mobile first.
- `js/logic.js`: all calculations and validation, no DOM. Exported for Node tests.
- `js/app.js`: DOM and events only. It calls `window.AmpWatch` from `logic.js`.
- `tests/logic.test.js`: one or more tests per acceptance criterion (`node --test`).
- `tests/browser/browser-check.mjs`: end-to-end check in headless Chrome at phone and laptop sizes.

## Rules

1. Keep ONE core feature. If a request is not in `SPEC.md`, say so and do not build it.
2. Put any new calculation in `js/logic.js` and test it there. `app.js` stays thin.
3. Never use `innerHTML` with user text. Use `textContent`.
4. No outside requests: no CDNs, fonts, analytics or APIs (A19 checks this).
5. No personal data in code, tests or commits: test data only ("Test generator").
6. Dates are `{ y, m, d }` objects (m is 0–11). Never compare JavaScript `Date`
   objects across time zones. Due dates use `dueDateFor` (billing day 29–31).
7. Money goes through `roundMoney` / `formatMoney`. USD uses 2 decimals, LBP 0.
8. Every input must work at 320 px wide with no sideways scrolling.

## Workflow for each feature or fix

1. **architect** agent: plan the change from `SPEC.md` (read-only).
2. Build the change.
3. **tester** agent: write or update tests for the criteria, run `npm test`.
4. Run the browser check: `npm start` in one terminal, `npm run test:browser` in another.
5. **reviewer** agent: review `git diff` and give APPROVE or CHANGES NEEDED.
6. Commit with a clear message naming the requirement, for example
   `R4: block paying the same month twice (A13)`. Pull before you push.
7. Add a line to `AI_USE.md` describing what the AI did.

## Commands

- `npm test`: unit tests (Node 22+, no install needed).
- `npm start`: local server on http://127.0.0.1:8765 (needs Python).
- `npm run test:browser`: browser check (needs Chrome and Node 22+; set `CHROME` for another path).
- `npm run report`: makes `report.pdf` from `REPORT.md` with headless Chrome (not committed).
