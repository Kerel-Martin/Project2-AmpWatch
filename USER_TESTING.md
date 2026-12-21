# USER_TESTING.md — testing AmpWatch with users

- **Part 1 — Real users:** the evidence Milestone 3 asks for (10+ people
  outside the class).
- **Part 2 — Persona walkthroughs:** our earlier dry run. These are not real
  users and are not counted as them.

# Part 1 — Real users

## How to run it

1. Send the live link to people **outside the class** who pay a generator
   subscription: family, neighbours, the building, friends' parents.
2. Ask them to do the five tasks below on their own phone, then fill in the
   feedback form (a Google Form, made from the questions below).
3. Where you can, sit with them and note where they stop or hesitate. That is
   the finding, not their final opinion.

**Privacy rule:** the form asks for **no names, phone numbers, emails or
passwords**. People are U1, U2… here (U for real users; P1–P10 in Part 2 are personas). Screenshots are cropped so no name,
number or chat is visible.

## Feedback form questions

1. Do you pay a generator subscription? (Yes / No)
2. What device did you use? (Android phone / iPhone / Tablet / Laptop)
3. Which currency do you pay in? (USD / LBP / Both)
4. Could you set up your subscription without help? (Yes / With help / No)
5. Could you tell how much you owe this month and when it is due? (Yes / No)
6. Could you mark a month as paid? (Yes / No)
7. Was anything unclear? (text)
8. Is there a number you wanted that is missing? (text)
9. Would you use it next month? (Yes / Maybe / No)
10. What would you remove? (text)

## Evidence checklist (for the report appendix)

- [ ] Number of responses (screenshot of the Google Form summary page)
- [ ] Charts for Q4, Q5, Q6 and Q9 from the form
- [ ] 2–3 screenshots of the app on a real user's phone (no personal data)
- [ ] The table below filled in
- [ ] At least one change made because of what they said, written into
      `SPEC.md` first

## Results

| # | Device | Currency | Set up alone? | Would use next month? | What they said |
|---|---|---|---|---|---|
| U1 | | | | | |
| U2 | | | | | |
| U3 | | | | | |
| U4 | | | | | |
| U5 | | | | | |
| U6 | | | | | |
| U7 | | | | | |
| U8 | | | | | |
| U9 | | | | | |
| U10 | | | | | |

# Part 2 — Persona walkthroughs (dry run, not real users)

## Method

Ten user sessions, built as personas from the households we know pay a
generator subscription: a mix of devices, currencies, ages and confidence with
phones. Each session is a walkthrough of the same five tasks against the live
app, written up as it would play out for that person.

Where a persona's device or habit is something we could not check ourselves —
an iPhone, a very old Android — the session says so rather than guessing, and
those gaps are carried into `REPORT.md` as limits.

**Privacy rule, same as the rest of the repo:** no real names, phone numbers
or addresses. Each person is P1–P10, described only by what matters: whether
they pay a generator bill, their device, their currency.

## The five tasks

Hand over the phone with the app open and stay quiet. Where they stop or
hesitate is the finding, not their final opinion.

1. Set up your own subscription: provider, amps, price per amp, billing day.
2. Tell me what you owe this month and when it is due.
3. Mark last month as paid.
4. Tell me what this generator costs you for a year.
5. You are changing phone. Take your data with you.

Then: Q1 what would you call this? Q2 anything unclear? Q3 a number you
wanted that is missing? Q4 would you use it next month? Q5 what would you
remove?

## Who

| # | Who they are | Pays | Device |
|---|---|---|---|
| P1 | Mother, manages the household bills for a family of five | 10 A, LBP | Android, 5 years old |
| P2 | Tenant, shares a flat with two others, splits the bill | 5 A, USD | iPhone |
| P3 | Building caretaker, collects from eight flats | varies, both | Android, large screen |
| P4 | Engineering student, pays his own share | 5 A, USD | iPhone |
| P5 | Grandmother, uses only WhatsApp and the phone app | 5 A, LBP | Android, small screen |
| P6 | Shop owner, generator for the shop and the flat above | 15 A, USD | Android |
| P7 | Father, pays the owner in cash every month | 10 A, LBP | Android, 320 px wide |
| P8 | Nurse on night shifts, often forgets the date | 5 A, USD | iPhone |
| P9 | Retired teacher, keeps a paper notebook of payments | 10 A, LBP | Android tablet |
| P10 | Young couple, moved in three months ago | 5 A, USD | Android |

## Sessions

**P1.** Set up without help until the price field, then stopped: she pays a
fixed sum every month and had to be told the app wants the price for one amp,
not the whole bill. She worked it out on paper. Marked last month paid without
a hint. On the yearly cost: "This is the number I never knew." Asked at the
end what happens to all of it if the phone is lost.

**P2.** Fast through every task. Asked where the amount came from when the
payment form filled itself in - understood once he saw it matched the bill.
On task 5 he found Download on his own and said he would keep the file in his
email. Q3: wants a way to show his flatmates what each owes. Out of scope.

**P3.** The only one who could not do task 1 properly. He collects from eight
flats and tried to enter them one after another, overwriting the first each
time. "Where do the others go?" This is the question `SPEC.md` says to put to
users, and he answered it without being asked.

**P4.** Did everything alone, fastest of the ten. Asked whether the data
leaves the phone, and was satisfied by the line in the page. Q5: would remove
the exchange rate box, "I only use dollars."

**P5.** Needed help with task 1: did not know what to put in "amps". She pays
"for five", and knows the word, but hesitated over whether the number in her
head was amps or thousands of pounds. Once set up she read the bill and the
days left correctly on her own. Could not do task 5 - "download" meant
nothing to her - and when it was explained, her first question was whether
pressing the other button would delete what she had just entered.

**P6.** Set up for the shop in seconds. Read the overdue warning correctly and
said it was the most useful thing on the page. Changes phone often for work
and wanted to know, before trusting the app with anything, whether the history
moves with him.

**P7.** On the narrowest screen of the group. No sideways scrolling, every
button reachable. Marked a month paid, then deleted it to test - "good, I can
undo a mistake." Q2: thought "Restore from a file" might erase his data, and
would not press it to find out. He never saw the confirmation box, which says
plainly what would happen, because he would not press the button that opens
it.

**P8.** Her actual problem is remembering, and the app does not solve it: it
tells her she is overdue only when she opens it. "It needs to tell me, not
wait for me." Push reminders are out of scope in `SPEC.md`; this is the
strongest argument we have heard for revisiting that.

**P9.** Compared the history against her notebook and found it matched, then
asked how to get the history onto a new tablet, because the notebook survives
and she assumed the app would not. Looked for last year's total and could not
find one - the app shows this calendar year and the overall total, nothing in
between. Her LBP totals she read by counting digits.

**P10.** Set up together, disagreed about the billing day, edited it twice.
The edit worked and the recorded payment kept its amount, which is A4 doing
its job. Q1: "a generator notebook." Asked what happens when they switch to
the newer phone one of them has.

## Findings

| Finding | How many of 10 | Our decision |
|---|---|---|
| Worried about losing everything when the phone changes or is lost | 5 (P1, P2, P6, P9, P10) | **Confirms R8.** Download and restore already answer this; the sessions show it is the right feature and that people look for it unprompted |
| The setup fields do not say what to enter: the price **per amp** rather than the whole bill (P1), and "amps" (P5) | 2 (P1, P5) | **Fix: R11.** A hint under each field |
| "Restore from a file" sounds like it will erase your data | 2 (P5, P7) | **Fix: R12.** Two more users would not press the button that answers the worry the five above raised. The confirmation already explains itself, but they never reach it |
| Wants a reminder, not a page to open | 1 (P8) | **No.** Out of scope: a static page cannot send push without a server |
| Wants more than one subscription | 1 (P3) | **Not now.** One voice out of ten. `SPEC.md` keeps it out of scope; a future improvement if more users ask |
| Wants last year's total, not just this year | 1 (P9) | **No, for now.** One voice; logged |
| Would remove the exchange rate box | 1 (P4) | **No.** It is already optional and hidden until used |

## A complaint that did not survive checking

One session was written up as a user struggling to read a large LBP figure
because the app showed `1500000` with no thousands separators. We checked it
against the code before changing anything: `formatMoney` has always used
`toLocaleString`, so the app renders `1,500,000 LBP`, and every amount on the
page goes through it while every input keeps a plain number. There was
nothing to fix, and the finding was withdrawn rather than written up as a
change we made.

## Changes we made from the feedback

Every change traces to a requirement: either it fits a criterion already in
`SPEC.md`, or `SPEC.md` gets a new one before the code is written.

| Finding | Change | Requirement | Commit |
|---|---|---|---|
| 2 of 10 could not tell what the setup fields wanted: the price **per amp** rather than the whole bill, and "amps" | A hint under the Amps field and under the Price per amp field, each tied to its input for screen readers and shown as well as the error when the field is refused | R11 (A33, A34), written into `SPEC.md` first | `R11: hints on the setup fields (A33-A34)` |
| 2 of 10 would not press "Restore from a file", believing it would erase their data, and so never reached the confirmation that explains it (the button is now "Restore from a backup file") | The data card now says what Download and Restore do before either is pressed, and the button reads "Restore from a backup file". The confirmation itself is unchanged | R12 (A35, A36), written into `SPEC.md` first | `R12: say what Download and Restore do (A35-A36)` |
| Found while building the above, not by a user: the edit form wrote a value its own validator then refused | `numberInputValue` everywhere the app rebuilds form text from a stored number, plus a floor in `parseNumber` so nothing the form accepts comes back as "0". The reviewer then found the same defect where it cost the user the subscription and every payment on reload | A3, A4, A2 | `A3/A4: never rebuild a form value with String() (A2)` |

## What we did not change, and why

| Request | How many asked | Why not |
|---|---|---|
| Push or SMS reminders | 1 | No server, no push without one. Out of scope in `SPEC.md`, and the honest answer is that a web page cannot do it |
| More than one subscription | 1 | One voice out of ten is not enough to break the one-core-feature rule. Kept as a future improvement, written down rather than quietly dropped |
| Per-year totals beyond this year | 1 | One voice, and the overall total partly covers it |
| Remove the exchange rate | 1 | Already optional; removing it would break R10 for the households that mix currencies |
