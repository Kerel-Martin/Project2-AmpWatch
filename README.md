# ⚡ AmpWatch: Generator Bill Tracker

Track your generator subscription in Lebanon: the monthly bill, how many days
until it is due, which months you paid, and how much the generator costs you
per year.

**Live app:** https://kerel-martin.github.io/Project2-AmpWatch/

**Also on Netlify:** https://charming-pasca-c654ee.netlify.app (a copy deployed on 7 December 2026; it does not update on push)

Team AmpWatch (CCE 395 / MTE 395, Project 2): Kerel Martin Fahim, Cynthia Ziadeh.

## What it does

1. Enter your generator subscription: a nickname for the provider, amps, price
   per amp (USD or LBP) and the day of the month the bill is due.
2. See the monthly bill (`amps × price per amp`) and the days left until the
   next due date. Billing days 29–31 move to the last day of shorter months.
3. Get a warning if last bill's due date passed and it is not marked as paid.
4. Mark a month as paid (amount defaults to the bill; a month can only be paid once).
5. See the payment history, the total for this year and the total overall.

No login and no server. Everything is saved only in your own browser
(`localStorage`), and nothing is sent anywhere. Do not enter real names or
phone numbers; a nickname is enough.

## Run it on your computer

```bash
git clone https://github.com/Kerel-Martin/Project2-AmpWatch.git
cd Project2-AmpWatch
npm start          # or: python -m http.server 8765
```

Then open http://127.0.0.1:8765. Opening `index.html` directly also works.

## Tests

```bash
npm test               # 143 unit tests, one or more per acceptance criterion in SPEC.md
npm run test:browser   # end-to-end check in headless Chrome (run npm start first)
```

The unit tests use Node's built-in test runner (Node 22 or newer, nothing to
install). The browser check clicks through the whole app at phone sizes
(375 px and 320 px) and laptop size (1280 px), checks there is no sideways
scrolling, no console errors and no requests to other sites, and saves
screenshots.

## Project files

| Path | What it is |
|---|---|
| `SPEC.md` | Requirements R1–R10 and acceptance criteria A1–A32 |
| `CLAUDE.md` | Rules and workflow for Claude Code in this repo |
| `AI_USE.md` | How we used AI to build this |
| `.claude/agents/` | Our 3 Claude Code agents: architect, tester, reviewer |
| `index.html`, `css/`, `js/` | The app |
| `tests/` | Unit tests and the browser check |

## Our AI team

| Agent | One job | Tools |
|---|---|---|
| architect | Plans each feature from SPEC.md. Never edits code. | Read, Grep, Glob |
| tester | One test per acceptance criterion, runs them, reports failures. | Read, Write, Bash |
| reviewer | Checks each change for bugs, secrets and spec mismatches. Never edits. | Read, Grep, Bash |
