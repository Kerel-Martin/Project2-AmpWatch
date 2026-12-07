# AI_USE.md — how we used AI

We built AmpWatch with **Claude Code** (Anthropic, model Claude Opus 5.5) in
the terminal. This file is our honest log of what the AI did and what we did.
We keep adding to it as the project goes on.

## What the team did

- Chose the problem (generator bills in Lebanon) and the user, and wrote the
  pitch (Milestone 1).
- Wrote the three agent drafts in `.claude/agents/` (architect, tester,
  reviewer), each with one job and limited tools.
- Decided the scope: one subscription, no login, no server, data only in the
  browser, USD or LBP.
- Reviewed the spec, the app and the tests, and approved each commit.

## What the AI did (Milestone 2, 7 Dec 2026)

| Step | What Claude Code did | How we checked it |
|---|---|---|
| Spec | Turned our pitch into `SPEC.md`: requirements R1–R6, acceptance criteria A1–A19, edge cases, out-of-scope list. | Read it against the pitch, kept to one core feature. |
| Code | Wrote `index.html`, `css/style.css`, `js/logic.js` (calculations) and `js/app.js` (page). | Unit tests, browser check, our own use on phone and laptop. |
| Unit tests | Wrote `tests/logic.test.js`: 28 tests named after the criteria (A1…A19), Given / When / Then. | `npm test`: 28/28 pass. |
| Browser test | Wrote `tests/browser/browser-check.mjs`, which drives headless Chrome at 375 px, 320 px and 1280 px. | All checks pass, screenshots looked at. |
| Docs | Wrote `README.md`, `CLAUDE.md` and this file. | Read and edited by the team. |

### A bug the tests caught

The first version rounded `2.5 A × $3.33` to **$8.32** instead of **$8.33**,
because computers store 8.325 as 8.32499… . Test A6 failed, and Claude fixed
the rounding in `js/logic.js` (round after removing float noise) instead of
changing the test. This is exactly why we write the tests from the spec first.

### Things we changed in the spec while building

- Price per amp must be more than 0 (not only "not negative"): a free
  generator makes no sense and would give a $0 bill.
- The "mark as paid" month defaults to the overdue month when there is one,
  because that is the bill people are usually paying.
- The yearly total counts bills by their month, so paying December's bill on
  2 January still counts for December's year.

## How we use our agents

`CLAUDE.md` sets the loop for every change: **architect** plans → we build →
**tester** writes and runs tests → **reviewer** checks the diff → commit.
For the first version above, Claude Code followed the same steps itself
(plan from SPEC.md, build, test, review the diff) in one session. From now on
we run the three agents for each change and log them below.

## Rules we follow

- No real personal data in prompts, code, tests or commits.
- We do not accept code we do not understand: each of us can explain
  `logic.js` and the tests.
- A failing test means a bug or a spec change, never "edit the test until it passes".

## Log

| Date | Who | What the AI did |
|---|---|---|
| 2026-12-07 | Cynthia + Claude Code | First version: SPEC, app, tests, browser check, docs. |
