// Tests for SPEC.md acceptance criteria. Run with: node --test tests/
// Each test is named after its criterion and follows Given / When / Then.
// Test data only: no real names, phones or payment details.

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const A = require("../js/logic.js");

const ROOT = path.join(__dirname, "..");

// A small fake of localStorage.
function fakeStorage() {
  const data = {};
  return {
    data,
    getItem: (k) => (k in data ? data[k] : null),
    setItem: (k, v) => { data[k] = String(v); },
    removeItem: (k) => { delete data[k]; }
  };
}

const VALID = { provider: "Test generator", amps: "5", price: "12", currency: "USD", billingDay: "5" };
const day = (y, month1to12, d) => ({ y, m: month1to12 - 1, d });

function stateWith(input, today) {
  const v = A.validateSubscription(input);
  assert.ok(v.ok, "test setup must be valid");
  return A.saveSubscription(A.emptyState(), v.value, today || day(2026, 12, 7));
}

function pay(state, month, amount, today) {
  const r = A.addPayment(state, month, amount, today || day(2026, 12, 7));
  assert.ok(r.ok, r.error);
  return r.state;
}

// ---------- R1 Set up the subscription ----------

test("A1 a valid form is saved and kept in the state", () => {
  // Given an empty app
  const empty = A.emptyState();
  // When the user submits a valid form
  const v = A.validateSubscription(VALID);
  const state = A.saveSubscription(empty, v.value, day(2026, 12, 7));
  // Then the subscription is saved with the entered values
  assert.equal(v.ok, true);
  assert.deepEqual(state.subscription, {
    provider: "Test generator", amps: 5, price: 12, currency: "USD", billingDay: 5, startMonth: "2026-12"
  });
});

test("A2 an empty provider is rejected with a provider error", () => {
  const v = A.validateSubscription({ ...VALID, provider: "   " });
  assert.equal(v.ok, false);
  assert.ok(v.errors.provider);
  assert.equal(v.value, null);
});

test("A2 zero or negative amps are rejected", () => {
  for (const amps of ["0", "-5", "", "abc", "5abc"]) {
    const v = A.validateSubscription({ ...VALID, amps });
    assert.equal(v.ok, false, `amps "${amps}" should fail`);
    assert.ok(v.errors.amps);
  }
});

test("A2 a zero, negative or non-number price is rejected", () => {
  for (const price of ["0", "-1", "", "twelve"]) {
    const v = A.validateSubscription({ ...VALID, price });
    assert.equal(v.ok, false, `price "${price}" should fail`);
    assert.ok(v.errors.price);
  }
});

test("A2 the billing day must be a whole number from 1 to 31", () => {
  for (const billingDay of ["0", "32", "5.5", "", "-3", "x"]) {
    const v = A.validateSubscription({ ...VALID, billingDay });
    assert.equal(v.ok, false, `billing day "${billingDay}" should fail`);
    assert.ok(v.errors.billingDay);
  }
  for (const billingDay of ["1", "31"]) {
    assert.equal(A.validateSubscription({ ...VALID, billingDay }).ok, true);
  }
});

test("A2 an empty form returns an error for every required field", () => {
  const v = A.validateSubscription({ provider: "", amps: "", price: "", currency: "", billingDay: "" });
  assert.equal(v.ok, false);
  for (const f of ["provider", "amps", "price", "currency", "billingDay"]) assert.ok(v.errors[f], f);
});

test("A2 decimal amps and a comma decimal are accepted", () => {
  const v = A.validateSubscription({ ...VALID, amps: "2,5" });
  assert.equal(v.ok, true);
  assert.equal(v.value.amps, 2.5);
});

test("A3 the subscription and payments survive a reload", () => {
  // Given a saved subscription with one payment
  const storage = fakeStorage();
  let state = stateWith(VALID);
  state = pay(state, "2026-12", "60");
  A.saveState(storage, state);
  // When the page is reloaded (state read again from storage)
  const loaded = A.loadState(storage);
  // Then everything is still there
  assert.deepEqual(loaded, state);
});

test("A3 corrupted storage starts an empty app instead of crashing", () => {
  const storage = fakeStorage();
  storage.setItem(A.STORAGE_KEY, "{not json");
  assert.deepEqual(A.loadState(storage), A.emptyState());
  storage.setItem(A.STORAGE_KEY, JSON.stringify({ version: 1, subscription: { amps: -1 }, payments: [] }));
  assert.deepEqual(A.loadState(storage), A.emptyState());
  assert.deepEqual(A.loadState(fakeStorage()), A.emptyState());
});

test("A4 editing the subscription keeps old payment amounts and the start month", () => {
  // Given a subscription with a payment of 60
  let state = stateWith(VALID, day(2026, 11, 2));
  state = pay(state, "2026-11", "60");
  // When the price is raised to 15 per amp
  const edited = A.validateSubscription({ ...VALID, price: "15" }).value;
  state = A.saveSubscription(state, edited, day(2026, 12, 7));
  // Then new bills use 15, the old payment keeps 60, and the start month is unchanged
  assert.equal(A.monthlyBill(state.subscription.amps, state.subscription.price, "USD"), 75);
  assert.equal(state.payments[0].amount, 60);
  assert.equal(state.subscription.startMonth, "2026-11");
});

test("A4 changing the currency keeps old payments in their own currency", () => {
  let state = stateWith(VALID);
  state = pay(state, "2026-12", "60");
  state = A.saveSubscription(state, A.validateSubscription({ ...VALID, currency: "LBP", price: "1000000" }).value, day(2026, 12, 8));
  state = pay(state, "2027-01", "5000000", day(2027, 1, 3));
  const t = A.totals(state, 2026);
  assert.deepEqual(t.all, { USD: 60, LBP: 5000000 });
});

// ---------- R2 Monthly bill ----------

test("A5 the bill is amps times price per amp", () => {
  assert.equal(A.monthlyBill(5, 12, "USD"), 60);
  assert.equal(A.monthlyBill(10, 9.5, "USD"), 95);
});

test("A6 USD is rounded to cents and LBP to whole pounds", () => {
  assert.equal(A.monthlyBill(2.5, 3.33, "USD"), 8.33);
  assert.equal(A.monthlyBill(0.1, 0.2, "USD"), 0.02);
  assert.equal(A.monthlyBill(3, 333333.5, "LBP"), 1000001);
  assert.equal(A.formatMoney(60, "USD"), "$60.00");
  assert.equal(A.formatMoney(4500000, "LBP"), "4,500,000 LBP");
});

// ---------- R3 Next due date ----------

test("A7 before or on the billing day, the bill is due this month", () => {
  assert.deepEqual(A.nextDue(day(2026, 12, 3), 5, []).key, "2026-12");
  const onDay = A.nextDue(day(2026, 12, 5), 5, []);
  assert.equal(onDay.key, "2026-12");
  assert.equal(onDay.d, 5);
});

test("A7 after the billing day, the bill is due next month (and across the new year)", () => {
  const n = A.nextDue(day(2026, 12, 7), 5, []);
  assert.equal(n.key, "2027-01");
  assert.equal(n.d, 5);
});

test("A8 billing day 31 falls on the last day of short months", () => {
  assert.equal(A.dueDateFor(2027, 3, 31).d, 30); // April
  assert.equal(A.dueDateFor(2027, 1, 31).d, 28); // February 2027
  assert.equal(A.dueDateFor(2028, 1, 30).d, 29); // February 2028, leap year
  assert.equal(A.dueDateFor(2027, 0, 31).d, 31); // January
  // On 30 April with billing day 31 the bill is due today, not in May.
  const n = A.nextDue(day(2027, 4, 30), 31, []);
  assert.equal(n.key, "2027-04");
  assert.equal(n.daysLeft, 0);
});

test("A9 days until the next due date (0 means due today)", () => {
  assert.equal(A.nextDue(day(2026, 12, 7), 7, []).daysLeft, 0);
  assert.equal(A.nextDue(day(2026, 12, 7), 10, []).daysLeft, 3);
  assert.equal(A.nextDue(day(2026, 12, 7), 5, []).daysLeft, 29); // 5 January 2027
  assert.equal(A.nextDue(day(2027, 2, 28), 1, []).daysLeft, 1);  // 1 March
});

test("A10 a paid month moves the next due date to the following month", () => {
  const n = A.nextDue(day(2026, 12, 3), 5, ["2026-12"]);
  assert.equal(n.key, "2027-01");
  const n2 = A.nextDue(day(2026, 12, 3), 5, ["2026-12", "2027-01"]);
  assert.equal(n2.key, "2027-02");
});

test("A11 an unpaid past due month shows as overdue", () => {
  // Given billing day 5, started in November, today 7 December, December not paid
  const od = A.overdueMonth(day(2026, 12, 7), 5, [], "2026-11");
  assert.equal(od.key, "2026-12");
  // Then paying December removes the warning
  assert.equal(A.overdueMonth(day(2026, 12, 7), 5, ["2026-12"], "2026-11"), null);
});

test("A11 no overdue warning on the due day or before the subscription started", () => {
  // On the due day itself: looks at last month, which is paid
  assert.equal(A.overdueMonth(day(2026, 12, 5), 5, ["2026-11"], "2026-10"), null);
  // Due date passed in a month before the subscription was set up
  assert.equal(A.overdueMonth(day(2026, 12, 3), 5, [], "2026-12"), null);
});

// ---------- R4 Mark a month as paid ----------

test("A12 marking a month as paid records the month, amount and today's date", () => {
  const state = pay(stateWith(VALID), "2027-01", "60", day(2026, 12, 7));
  assert.deepEqual(state.payments, [{ month: "2027-01", amount: 60, currency: "USD", paidOn: "2026-12-07" }]);
});

test("A13 a month cannot be marked as paid twice", () => {
  const state = pay(stateWith(VALID), "2026-12", "60");
  const again = A.addPayment(state, "2026-12", "60", day(2026, 12, 8));
  assert.equal(again.ok, false);
  assert.match(again.error, /already/);
});

test("A14 the payment amount must be more than 0", () => {
  for (const amount of ["0", "-10", "", "abc"]) {
    const r = A.addPayment(stateWith(VALID), "2026-12", amount, day(2026, 12, 7));
    assert.equal(r.ok, false, `amount "${amount}" should fail`);
  }
});

test("A15 a payment can be deleted", () => {
  let state = pay(stateWith(VALID), "2026-11", "60");
  state = pay(state, "2026-12", "60");
  state = A.removePayment(state, "2026-11");
  assert.deepEqual(A.paidMonths(state), ["2026-12"]);
});

// ---------- R5 Payment history ----------

test("A16 history lists paid months newest first", () => {
  let state = stateWith(VALID);
  for (const m of ["2026-10", "2026-12", "2026-11"]) state = pay(state, m, "60");
  assert.deepEqual(A.history(state).map((p) => p.month), ["2026-12", "2026-11", "2026-10"]);
});

test("A17 totals for this year and overall", () => {
  let state = stateWith(VALID);
  state = pay(state, "2025-12", "50");
  state = pay(state, "2026-01", "60");
  state = pay(state, "2026-02", "60.5");
  const t = A.totals(state, 2026);
  assert.deepEqual(t.year, { USD: 120.5 });
  assert.deepEqual(t.all, { USD: 170.5 });
});

// ---------- R6 Privacy and reset ----------

test("A18 deleting all data empties storage", () => {
  const storage = fakeStorage();
  A.saveState(storage, pay(stateWith(VALID), "2026-12", "60"));
  A.clearState(storage);
  assert.deepEqual(A.loadState(storage), A.emptyState());
  assert.equal(Object.keys(storage.data).length, 0);
});

test("A19 the page loads no outside resources and sends no data", () => {
  const files = ["index.html", "js/app.js", "js/logic.js", "css/style.css"];
  for (const f of files) {
    const text = fs.readFileSync(path.join(ROOT, f), "utf8");
    assert.doesNotMatch(text, /(src|href)\s*=\s*["']https?:/i, `${f} loads an outside file`);
    assert.doesNotMatch(text, /@import|url\(\s*["']?https?:/i, `${f} loads outside CSS`);
    assert.doesNotMatch(text, /\bfetch\s*\(|XMLHttpRequest|sendBeacon|WebSocket/, `${f} talks to the network`);
  }
});
