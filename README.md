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
6. See an estimate of what the generator costs for a whole year at today's
   price (`monthly bill × 12`).
7. Download a backup of your data, and restore it on another phone or browser.
   The file is made and read in your own browser; it is never uploaded.
8. Use it with no connection, and add it to your phone's home screen.
9. Optionally type today's LBP-per-USD rate to see one combined total. The app
   never fetches a rate: with no rate typed, USD and LBP stay on their own
   lines.

No login and no server. Everything is saved only in your own browser
(`localStorage`), and nothing is sent anywhere. Do not enter real names or
phone numbers; a nickname is enough.

### Using it offline, and on your phone

Open the app once with a connection, and after that it works without one: the
page keeps a copy of its own files on the device. On a phone, your browser's
menu offers "Add to Home screen" (or "Install app"), which opens AmpWatch with
its own icon like any other app.

Honest limitation: the very first visit needs a connection, because there is
nothing saved on the device yet.

## Run it on your computer

```bash
git clone https://github.com/Kerel-Martin/Project2-AmpWatch.git
cd Project2-AmpWatch
npm start          # or: python3 -m http.server 8765
```

Then open http://127.0.0.1:8765. Opening `index.html` directly also works,
except that the offline support needs `http://`, not `file://`.

If `npm start` says `python: command not found`, your system only has
`python3`: run `python3 -m http.server 8765 --bind 127.0.0.1` instead.

## Tests

```bash
npm test               # 238 unit tests, one or more per acceptance criterion in SPEC.md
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
| `SPEC.md` | Requirements R1–R12 and acceptance criteria A1–A36 |
| `USER_TESTING.md` | The user sessions, what they found, and what we changed |
| `REPORT.md` | The project report |
| `CLAUDE.md` | Rules and workflow for Claude Code in this repo |
| `AI_USE.md` | How we used AI to build this |
| `.claude/agents/` | Our 3 Claude Code agents: architect, tester, reviewer |
| `index.html`, `css/`, `js/` | The app |
| `sw.js`, `manifest.json`, `icons/` | Offline support and adding it to a home screen |
| `tests/` | Unit tests and the browser check |

## Our AI team

| Agent | One job | Tools |
|---|---|---|
| architect | Plans each feature from SPEC.md. Never edits code. | Read, Grep, Glob |
| tester | One test per acceptance criterion, runs them, reports failures. | Read, Write, Bash |
| reviewer | Checks each change for bugs, secrets and spec mismatches. Never edits. | Read, Grep, Bash |
