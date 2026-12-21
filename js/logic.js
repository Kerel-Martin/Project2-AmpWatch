// AmpWatch logic: all calculations and validation. No DOM.
// Works in the browser (window.AmpWatch) and in Node tests (module.exports).
(function () {
  'use strict';

  var STORAGE_KEY = 'ampwatch.v1';
  var CURRENCIES = ['USD', 'LBP'];
  var MAX_PROVIDER_LENGTH = 60;
  var MONTHS_IN_YEAR = 12;

  // ---------- small helpers ----------

  function isObject(x) {
    return x !== null && typeof x === 'object' && !Array.isArray(x);
  }

  function isWholeNumber(n) {
    return typeof n === 'number' && isFinite(n) && Math.floor(n) === n;
  }

  // Strict number parsing from a form string: "" and "abc" are NaN, never 0.
  // The smallest magnitude numberInputValue can write back in plain digits,
  // set by its maximumFractionDigits of 20. parseNumber refuses anything
  // smaller, which guarantees the property the tests pin down: nothing the
  // form accepts can come back as "0". It is not exact round-tripping - a
  // value needing more than 20 decimals is still rounded when written back -
  // but no real amps, price, amount or rate comes near 1e-20.
  var NUMBER_INPUT_FLOOR = 1e-20;

  function parseNumber(raw) {
    var s = String(raw == null ? '' : raw).trim();
    if (s === '') return NaN;
    if (!/^[+-]?(\d+\.?\d*|\.\d+)$/.test(s)) return NaN;
    var n = Number(s);
    // A2: 400 digits is all digits, so the pattern above is happy, but Number
    // gives Infinity. isNaN(Infinity) is false and Infinity <= 0 is false, so
    // it used to validate and the bill then showed "0.00 USD". Anything that
    // will not fit in a number is "not a number" as far as the form is
    // concerned. One guard here covers amps, price, billing day, the payment
    // amount and the exchange rate.
    if (!isFinite(n)) return NaN;
    // A4: the mirror of the guard above, at the other end. 1e-21 is written in
    // plain digits, so the pattern accepts it, but numberInputValue can only
    // write 20 decimal places, so the edit form would show "0" and refuse to
    // save a subscription the app itself had stored. A number we cannot write
    // back into the form is not a number the form can accept.
    if (n !== 0 && Math.abs(n) < NUMBER_INPUT_FLOOR) return NaN;
    return n;
  }

  // ---------- dates ({ y, m, d }, m is 0-11) ----------

  function daysInMonth(y, m) {
    // Day 0 of the next month is the last day of this month (UTC, no time zones).
    return new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  }

  function isValidDate(x) {
    return isObject(x) && isWholeNumber(x.y) && isWholeNumber(x.m) && isWholeNumber(x.d) &&
      x.m >= 0 && x.m <= 11 && x.d >= 1 && x.d <= daysInMonth(x.y, x.m);
  }

  function isValidMonth(x) {
    return isObject(x) && isWholeNumber(x.y) && isWholeNumber(x.m) && x.m >= 0 && x.m <= 11;
  }

  // Today in the user's local calendar, read once from a Date.
  function todayFrom(date) {
    return { y: date.getFullYear(), m: date.getMonth(), d: date.getDate() };
  }

  var MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July',
    'August', 'September', 'October', 'November', 'December'];

  // Move a { y, m } month by n months (handles December <-> January).
  function addMonths(month, n) {
    var idx = month.y * 12 + month.m + n;
    var y = Math.floor(idx / 12);
    return { y: y, m: idx - y * 12 };
  }

  // A8: the due date in a month. Billing days 29-31 move to the last day
  // of shorter months (31 -> 30 April, 28 or 29 February).
  function dueDateFor(y, m, billingDay) {
    return { y: y, m: m, d: Math.min(billingDay, daysInMonth(y, m)) };
  }

  // Compare two { y, m, d } dates: negative if a is earlier, 0 if same day.
  function compareDates(a, b) {
    return (a.y - b.y) || (a.m - b.m) || (a.d - b.d);
  }

  // Whole days from one { y, m, d } to another. UTC has no daylight saving,
  // so the difference is always an exact number of days.
  function daysBetween(from, to) {
    return Math.round((Date.UTC(to.y, to.m, to.d) - Date.UTC(from.y, from.m, from.d)) / 86400000);
  }

  function sameMonth(a, b) {
    return a.y === b.y && a.m === b.m;
  }

  function isMonthPaid(payments, month) {
    if (!Array.isArray(payments)) return false;
    for (var i = 0; i < payments.length; i++) {
      if (payments[i] && payments[i].month && sameMonth(payments[i].month, month)) return true;
    }
    return false;
  }

  // A7, A9, A10: the next due date. This month's billing day if today is on
  // or before it, otherwise next month's; then skip months already paid.
  // Returns { date, month, daysUntil } or null without a subscription.
  function nextDue(today, subscription, payments) {
    if (!isObject(subscription)) return null;
    var day = subscription.billingDay;
    var month = { y: today.y, m: today.m };
    if (compareDates(today, dueDateFor(month.y, month.m, day)) > 0) month = addMonths(month, 1);
    // Each skip needs a different paid month, so this always ends.
    var limit = (Array.isArray(payments) ? payments.length : 0) + 1;
    for (var i = 0; i < limit && isMonthPaid(payments, month); i++) month = addMonths(month, 1);
    var date = dueDateFor(month.y, month.m, day);
    return { date: date, month: month, daysUntil: daysBetween(today, date) };
  }

  // A11: the most recent due date that has passed (strictly before today).
  // It is overdue if that month is not paid and the subscription existed
  // then (its due date is on or after createdOn). Returns
  // { date, month, daysLate } or null.
  function overdue(today, subscription, payments) {
    if (!isObject(subscription)) return null;
    var day = subscription.billingDay;
    var month = { y: today.y, m: today.m };
    if (compareDates(dueDateFor(month.y, month.m, day), today) >= 0) month = addMonths(month, -1);
    var date = dueDateFor(month.y, month.m, day);
    if (isMonthPaid(payments, month)) return null;
    if (isValidDate(subscription.createdOn) && compareDates(date, subscription.createdOn) < 0) return null;
    return { date: date, month: month, daysLate: daysBetween(date, today) };
  }

  // "5 January 2027", built from the numbers (no Date, no time zone).
  function formatDate(date) {
    return date.d + ' ' + MONTH_NAMES[date.m] + ' ' + date.y;
  }

  function formatMonth(month) {
    return MONTH_NAMES[month.m] + ' ' + month.y;
  }

  // A9: 0 = "Due today".
  function dueLabel(daysUntil) {
    if (daysUntil === 0) return 'Due today';
    if (daysUntil === 1) return 'Due tomorrow';
    return 'Due in ' + daysUntil + ' days';
  }

  // ---------- money ----------

  function decimalsFor(currency) {
    return currency === 'LBP' ? 0 : 2;
  }

  // Round half up, after removing float noise (8.325 is stored as 8.32499...).
  function roundMoney(amount, currency) {
    var factor = Math.pow(10, decimalsFor(currency));
    var scaled = Number((amount * factor).toPrecision(12));
    return Math.round(scaled) / factor;
  }

  // An amount for a form field: "8.30" for USD, "150000" for LBP (no separators).
  function amountInputValue(amount, currency) {
    return roundMoney(amount, currency).toFixed(decimalsFor(currency));
  }

  function formatMoney(amount, currency) {
    var dec = decimalsFor(currency);
    var n = roundMoney(amount, currency);
    return n.toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec }) +
      ' ' + currency;
  }

  // Price per amp as entered: not rounded to the bill's decimals (only bill
  // amounts are rounded, A6); shown with up to 6 decimals.
  function formatPrice(price, currency) {
    return price.toLocaleString('en-US', {
      minimumFractionDigits: decimalsFor(currency), maximumFractionDigits: 6,
    }) + ' ' + currency;
  }

  // R2: monthly bill = amps x price per amp, rounded for the currency (A5, A6).
  // Returns null when there is no valid subscription.
  function monthlyBill(subscription) {
    if (!isObject(subscription)) return null;
    var amps = subscription.amps;
    var price = subscription.pricePerAmp;
    if (typeof amps !== 'number' || !isFinite(amps) || amps <= 0) return null;
    if (typeof price !== 'number' || !isFinite(price) || price <= 0) return null;
    if (CURRENCIES.indexOf(subscription.currency) === -1) return null;
    var bill = roundMoney(amps * price, subscription.currency);
    return isFinite(bill) ? bill : null;
  }

  // R7 (A20): an estimate of what the subscription costs for a whole year at
  // today's price: monthly bill x 12, rounded for the currency. It is a
  // forward-looking estimate, not money already paid (A22). Returns null when
  // there is no valid subscription, and null rather than Infinity for absurd
  // input.
  function yearlyCost(subscription) {
    var bill = monthlyBill(subscription);
    if (bill === null) return null;
    var cost = roundMoney(bill * MONTHS_IN_YEAR, subscription.currency);
    return isFinite(cost) ? cost : null;
  }

  // ---------- state ----------

  function createEmptyState() {
    return { version: 1, subscription: null, payments: [], rate: null };
  }

  // R10: every function that returns a new state goes through here, so a new
  // field can never be silently dropped by one of them. version stays 1 on
  // purpose: parseState wipes anything else, so bumping it would delete the
  // data of everyone who already uses the app.
  function nextState(state, changes) {
    var base = isObject(state) ? state : createEmptyState();
    var out = {
      version: 1,
      subscription: base.subscription === undefined ? null : base.subscription,
      payments: Array.isArray(base.payments) ? base.payments : [],
      rate: isValidRate(base.rate) ? base.rate : null,
    };
    if (isObject(changes)) {
      if ('subscription' in changes) out.subscription = changes.subscription;
      if ('payments' in changes) out.payments = changes.payments;
      if ('rate' in changes) out.rate = isValidRate(changes.rate) ? changes.rate : null;
    }
    return out;
  }

  // A29, A32: a usable rate is a finite number greater than 0.
  // A29: the same floor parseNumber applies. A rate below it survives a
  // hand-made backup, and the box would then show "0" and refuse to save.
  function isValidRate(x) {
    return typeof x === 'number' && isFinite(x) && x >= NUMBER_INPUT_FLOOR;
  }

  // Validate raw form values. Returns { ok, value, errors } where errors maps
  // a field name to a message that names the field.
  function validateSubscription(input) {
    input = input || {};
    var errors = {};

    var provider = String(input.provider == null ? '' : input.provider).trim();
    if (provider === '') errors.provider = 'Provider nickname is required.';
    else if (provider.length > MAX_PROVIDER_LENGTH) {
      errors.provider = 'Provider nickname must be ' + MAX_PROVIDER_LENGTH + ' characters or fewer.';
    }

    var amps = parseNumber(input.amps);
    if (isNaN(amps)) errors.amps = 'Amps must be a number.';
    else if (amps <= 0) errors.amps = 'Amps must be greater than 0.';

    var price = parseNumber(input.pricePerAmp);
    if (isNaN(price)) errors.pricePerAmp = 'Price per amp must be a number.';
    else if (price <= 0) errors.pricePerAmp = 'Price per amp must be greater than 0.';

    var currency = String(input.currency == null ? '' : input.currency);
    if (CURRENCIES.indexOf(currency) === -1) errors.currency = 'Currency must be USD or LBP.';

    var day = parseNumber(input.billingDay);
    if (!isWholeNumber(day) || day < 1 || day > 31) {
      errors.billingDay = 'Billing day must be a whole number from 1 to 31.';
    }

    var ok = Object.keys(errors).length === 0;
    return {
      ok: ok,
      errors: errors,
      value: ok ? { provider: provider, amps: amps, pricePerAmp: price, currency: currency, billingDay: day } : null,
    };
  }

  // Save new subscription values (from validateSubscription). Pure: returns a
  // new state. Payments are kept as they are, with their own amount and
  // currency (A4); createdOn is set only the first time.
  function saveSubscription(state, value, today) {
    var old = state && state.subscription;
    return nextState(state, {
      subscription: {
        provider: value.provider,
        amps: value.amps,
        pricePerAmp: value.pricePerAmp,
        currency: value.currency,
        billingDay: value.billingDay,
        createdOn: old && isValidDate(old.createdOn) ? old.createdOn : { y: today.y, m: today.m, d: today.d },
        updatedOn: { y: today.y, m: today.m, d: today.d },
      },
      payments: (state && Array.isArray(state.payments) ? state.payments : []).slice(),
    });
  }

  function isValidPayment(p) {
    return isObject(p) && typeof p.id === 'string' && p.id !== '' &&
      isValidMonth(p.month) && typeof p.amount === 'number' && isFinite(p.amount) && p.amount > 0 &&
      CURRENCIES.indexOf(p.currency) !== -1 && isValidDate(p.paidOn);
  }

  function isValidSubscription(s) {
    if (!isObject(s) || typeof s.provider !== 'string') return false;
    // A3: numberInputValue, never String(). String(1e21) is "1e+21", which
    // validateSubscription refuses, so a stored subscription the app itself
    // had saved failed this check and parseState dropped it - taking every
    // payment with it. The same defect as the edit form (A4), in the one
    // place where it loses the user's history rather than annoying them.
    var check = validateSubscription({
      provider: s.provider,
      amps: numberInputValue(s.amps),
      pricePerAmp: numberInputValue(s.pricePerAmp),
      currency: s.currency,
      billingDay: numberInputValue(s.billingDay),
    });
    return check.ok && typeof s.amps === 'number' && typeof s.pricePerAmp === 'number' &&
      typeof s.billingDay === 'number' && isValidDate(s.createdOn);
  }

  // Read the stored string. Never throws: missing or corrupted data gives an
  // empty state; bad payment entries are dropped.
  function parseState(raw) {
    if (typeof raw !== 'string' || raw === '') return createEmptyState();
    var data;
    try { data = JSON.parse(raw); } catch (e) { return createEmptyState(); }
    if (!isObject(data) || data.version !== 1) return createEmptyState();
    if (data.subscription !== null && !isValidSubscription(data.subscription)) return createEmptyState();
    var payments = Array.isArray(data.payments) ? data.payments.filter(isValidPayment) : [];
    var state = createEmptyState();
    state.subscription = data.subscription;
    state.payments = data.subscription ? payments : [];
    // A29, A31: a missing or bad rate is simply "no rate". It must never send
    // us down the empty-state path, or saved data from before R10 would be
    // wiped on first load.
    state.rate = isValidRate(data.rate) ? data.rate : null;
    return state;
  }

  function serializeState(state) {
    return JSON.stringify(state);
  }

  // ---------- R8: backup and restore ----------

  // A25: decide yes or no about a backup file BEFORE anything is written.
  // parseState is deliberately forgiving (a wrong shape becomes an empty
  // state, bad payments are dropped) because A3 wants a corrupt localStorage
  // to start empty instead of crashing. That is exactly wrong for a restore:
  // it would "restore" a corrupt file as an empty app over good data. So this
  // is strict, and parseState is reused only to normalise once the answer is
  // yes. Returns { ok, state, error }.
  function parseBackup(text) {
    if (typeof text !== 'string' || text.trim() === '') {
      return { ok: false, state: null, error: 'This file is empty.' };
    }
    var data;
    try { data = JSON.parse(text); }
    catch (e) { return { ok: false, state: null, error: 'This file is not a backup (it is not JSON).' }; }

    var notOurs = { ok: false, state: null, error: 'This file is not an AmpWatch backup.' };
    if (!isObject(data)) return notOurs;
    if (data.version !== 1) {
      if (isWholeNumber(data.version) && data.version > 1) {
        return { ok: false, state: null, error: 'This backup was made by a newer version of AmpWatch.' };
      }
      return notOurs;
    }

    var sub = data.subscription === undefined ? null : data.subscription;
    if (sub !== null && !isValidSubscription(sub)) {
      return { ok: false, state: null, error: 'The subscription in this file is not valid.' };
    }

    var payments = data.payments === undefined ? [] : data.payments;
    if (!Array.isArray(payments)) {
      return { ok: false, state: null, error: 'The payments in this file are not valid.' };
    }
    // Reject the file rather than quietly dropping entries: a restore that
    // loses payments without saying so is worse than refusing the file.
    for (var i = 0; i < payments.length; i++) {
      if (!isValidPayment(payments[i])) {
        return { ok: false, state: null, error: 'The payments in this file are not valid.' };
      }
    }
    // Object.create(null): a bare {} inherits Object.prototype, so an id of
    // "toString" or "__proto__" would look like a duplicate of nothing.
    var seenMonth = Object.create(null), seenId = Object.create(null);
    for (var j = 0; j < payments.length; j++) {
      var mk = monthKey(payments[j].month);
      if (seenMonth[mk]) {
        return { ok: false, state: null, error: 'This file pays the same month twice.' };
      }
      seenMonth[mk] = true;
      if (seenId[payments[j].id]) {
        return { ok: false, state: null, error: 'This file has two payments with the same id.' };
      }
      seenId[payments[j].id] = true;
    }
    if (sub === null && payments.length > 0) {
      return { ok: false, state: null, error: 'This file has payments but no subscription.' };
    }

    // One door into the state shape. Unknown keys are ignored on purpose, so a
    // backup from a later version still restores here.
    if (data.rate !== undefined && data.rate !== null && !isValidRate(data.rate)) {
      return { ok: false, state: null, error: 'The exchange rate in this file is not valid.' };
    }

    var clean = { version: 1, subscription: sub, payments: payments, rate: data.rate === undefined ? null : data.rate };
    // isValidSubscription does not reject unknown fields, so a deeply nested
    // one can still blow the stack in JSON.stringify here. This function
    // promises to return a result, never to throw.
    try {
      return { ok: true, state: parseState(serializeState(clean)), error: null };
    } catch (e) {
      return { ok: false, state: null, error: 'This file is not an AmpWatch backup.' };
    }
  }

  // A23: the exact text of the downloaded file. It lives here, not in app.js,
  // so that what the user actually gets is under test (CLAUDE.md rule 2).
  function serializeBackup(state) {
    return JSON.stringify(nextState(state, {}), null, 2);
  }

  // A23: ampwatch-backup-2026-12-19.json
  function backupFileName(today) {
    if (!isValidDate(today)) return 'ampwatch-backup.json';
    return 'ampwatch-backup-' + today.y + '-' + pad2(today.m + 1) + '-' + pad2(today.d) + '.json';
  }

  // A24: the confirm question, in the same voice as deleteAllMessage.
  function countLabel(n, one, many) {
    return n + ' ' + (n === 1 ? one : many);
  }

  function restoreMessage(currentState, incomingState) {
    var cur = currentState && isObject(currentState) ? currentState : createEmptyState();
    var inc = incomingState && isObject(incomingState) ? incomingState : createEmptyState();
    var curPayments = Array.isArray(cur.payments) ? cur.payments.length : 0;
    var incPayments = Array.isArray(inc.payments) ? inc.payments.length : 0;
    var incWhat = inc.subscription
      ? 'the subscription and ' + countLabel(incPayments, 'payment', 'payments')
      : 'an empty app (no subscription, no payments)';
    if (!hasData(cur)) {
      return 'Restore ' + incWhat + ' from this file?';
    }
    var curWhat = cur.subscription
      ? 'your subscription and ' + countLabel(curPayments, 'payment', 'payments')
      : countLabel(curPayments, 'payment', 'payments');
    return 'Replace ' + curWhat + ' with ' + incWhat +
      ' from this file? This cannot be undone.';
  }

  // ---------- R4: mark a month as paid ----------

  var PAY_MONTHS_BACK = 12;
  var PAY_MONTHS_AHEAD = 2;

  function pad2(n) { return (n < 10 ? '0' : '') + n; }

  // { y: 2026, m: 11 } <-> "2026-12" (for the month <select>).
  function monthKey(month) {
    return month.y + '-' + pad2(month.m + 1);
  }

  function parseMonthKey(str) {
    var match = /^(\d{4})-(\d{2})$/.exec(String(str == null ? '' : str));
    if (!match) return null;
    var m = Number(match[2]) - 1;
    if (m < 0 || m > 11) return null;
    return { y: Number(match[1]), m: m };
  }

  function monthIndex(month) { return month.y * 12 + month.m; }

  // A12: 12 months back to 2 ahead, without paid months. A41: given the
  // subscription, the next bill's month is added when it lies further ahead
  // (later months paid early), so it can always be paid.
  function paymentMonthChoices(today, payments, subscription) {
    var start = addMonths({ y: today.y, m: today.m }, -PAY_MONTHS_BACK);
    var out = [];
    for (var i = 0; i <= PAY_MONTHS_BACK + PAY_MONTHS_AHEAD; i++) {
      var month = addMonths(start, i);
      if (!isMonthPaid(payments, month)) out.push(month);
    }
    var extra = nextBillBeyondRange(today, subscription, payments);
    if (extra) out.push(extra);
    return out;
  }

  // A41: the next bill's month when it is past the normal range, else null.
  // nextDue always stops on an unpaid month, so it is never already paid.
  function nextBillBeyondRange(today, subscription, payments) {
    if (!isObject(subscription)) return null;
    var next = nextDue(today, subscription, payments);
    var limit = monthIndex({ y: today.y, m: today.m }) + PAY_MONTHS_AHEAD;
    return monthIndex(next.month) > limit ? next.month : null;
  }

  function isInPayRange(today, month, subscription, payments) {
    var t = monthIndex({ y: today.y, m: today.m });
    var i = monthIndex(month);
    if (i >= t - PAY_MONTHS_BACK && i <= t + PAY_MONTHS_AHEAD) return true;
    var extra = nextBillBeyondRange(today, subscription, payments);
    return !!extra && sameMonth(extra, month);
  }

  // A12: the overdue month if there is one, otherwise the month of the next
  // bill. If that month is not a choice (later months prepaid), the latest
  // choice before it. Null when nothing can be paid.
  function defaultPaymentMonth(today, subscription, payments) {
    if (!isObject(subscription)) return null;
    var choices = paymentMonthChoices(today, payments, subscription);
    if (choices.length === 0) return null;
    var late = overdue(today, subscription, payments);
    var next = nextDue(today, subscription, payments);
    var want = late ? late.month : next.month;
    var best = null;
    for (var i = 0; i < choices.length; i++) {
      if (sameMonth(choices[i], want)) return choices[i];
      if (monthIndex(choices[i]) < monthIndex(want)) best = choices[i];
    }
    return best || choices[0];
  }

  // A12-A14: check the pay form. Input is { month: "YYYY-MM", amount: "60" }.
  // The payment uses the subscription's currency; the amount is rounded.
  function validatePayment(input, subscription, payments, today) {
    input = input || {};
    var errors = {};
    if (!isObject(subscription) || CURRENCIES.indexOf(subscription.currency) === -1) {
      return { ok: false, errors: { form: 'Set up your subscription first.' }, value: null };
    }
    var currency = subscription.currency;

    var month = parseMonthKey(input.month);
    if (!month || !isInPayRange(today, month, subscription, payments)) errors.month = 'Month must be one of the listed months.';
    else if (isMonthPaid(payments, month)) errors.month = 'That month is already paid.';

    var amount = parseNumber(input.amount);
    if (isNaN(amount)) errors.amount = 'Amount must be a number.';
    else {
      amount = roundMoney(amount, currency);
      if (!(amount > 0) || !isFinite(amount)) errors.amount = 'Amount must be greater than 0.';
    }

    var ok = Object.keys(errors).length === 0;
    return {
      ok: ok,
      errors: errors,
      value: ok ? { month: month, amount: amount, currency: currency } : null,
    };
  }

  // A unique, readable id: "pay-2026-12", or "pay-2026-12-2" if taken.
  function makePaymentId(payments, month) {
    var base = 'pay-' + monthKey(month);
    var taken = {};
    (Array.isArray(payments) ? payments : []).forEach(function (p) { if (p) taken[p.id] = true; });
    if (!taken[base]) return base;
    for (var n = 2; ; n++) if (!taken[base + '-' + n]) return base + '-' + n;
  }

  // A12, A13: record a payment dated today. Pure; never pays a month twice.
  function addPayment(state, value, today) {
    var payments = state && Array.isArray(state.payments) ? state.payments : [];
    if (!state || !state.subscription) {
      return { ok: false, field: 'form', error: 'Set up your subscription first.', state: state };
    }
    if (isMonthPaid(payments, value.month)) {
      return { ok: false, field: 'month', error: 'That month is already paid.', state: state };
    }
    if (typeof value.amount !== 'number' || !isFinite(value.amount) ||
        !(roundMoney(value.amount, value.currency) > 0)) {
      return { ok: false, field: 'amount', error: 'Amount must be greater than 0.', state: state };
    }
    var payment = {
      id: makePaymentId(payments, value.month),
      month: { y: value.month.y, m: value.month.m },
      amount: roundMoney(value.amount, value.currency),
      currency: value.currency,
      paidOn: { y: today.y, m: today.m, d: today.d },
    };
    return {
      ok: true,
      payment: payment,
      state: nextState(state, { payments: payments.concat([payment]) }),
    };
  }

  // A15: delete one payment by id. Pure.
  function deletePayment(state, id) {
    var payments = state && Array.isArray(state.payments) ? state.payments : [];
    var kept = payments.filter(function (p) { return p.id !== id; });
    if (kept.length === payments.length) return { ok: false, state: state };
    return { ok: true, state: nextState(state, { subscription: state.subscription || null, payments: kept }) };
  }

  // ---------- R5: payment history totals ----------

  // A17: totals per currency, for this calendar year's bills (by bill month,
  // not payment date) and overall. USD and LBP are never added together.
  function paymentTotals(payments, year) {
    var out = { year: year, thisYear: { USD: 0, LBP: 0 }, overall: { USD: 0, LBP: 0 } };
    (Array.isArray(payments) ? payments : []).forEach(function (p) {
      if (!isValidPayment(p)) return;
      var c = p.currency;
      out.overall[c] = roundMoney(out.overall[c] + p.amount, c);
      if (p.month.y === year) out.thisYear[c] = roundMoney(out.thisYear[c] + p.amount, c);
    });
    return out;
  }

  // Display lines for one set of totals: USD then LBP, only for currencies
  // that have at least one payment (an honest "0.00 USD" if none this year).
  function totalLines(amounts, overall) {
    var lines = [];
    CURRENCIES.forEach(function (c) {
      if (overall[c] > 0) lines.push(formatMoney(amounts[c], c));
    });
    return lines;
  }

  // ---------- R10: one combined total, at a rate the user types ----------

  // A29, A32. An empty box is the "clear it" action, not an error.
  function validateRate(raw) {
    var text = String(raw == null ? '' : raw).trim();
    if (text === '') return { ok: true, value: null, error: null };
    var n = parseNumber(text);
    if (isNaN(n) || !isFinite(n) || n <= 0) {
      return { ok: false, value: null, error: 'Exchange rate must be a number greater than 0.' };
    }
    return { ok: true, value: n, error: null };
  }

  function setRate(state, rate) {
    return nextState(state, { rate: isValidRate(rate) ? rate : null });
  }

  // A30, A31: with no rate this returns null, so there is simply nothing to
  // draw. paymentTotals and totalLines are untouched, so the per-currency
  // lines of A17 stay exactly as they were.
  function combinedTotals(payments, year, rate) {
    if (!isValidRate(rate)) return null;
    var t = paymentTotals(payments, year);
    // A30 asks for one combined figure, so only the overall total is worked
    // out: a per-year one would be computed and thrown away.
    var overall = roundMoney(t.overall.USD + t.overall.LBP / rate, 'USD');
    if (!isFinite(overall)) return null;
    // A38: the same total in LBP; null on its own if it overflows, so the
    // USD figure still shows.
    var overallLbp = roundMoney(t.overall.USD * rate + t.overall.LBP, 'LBP');
    return { overall: overall, overallLbp: isFinite(overallLbp) ? overallLbp : null, rate: rate };
  }

  // A37: the monthly bill in the other currency at the user's rate. USD
  // bills become LBP (whole pounds), LBP bills become USD (2 decimals).
  // Null with no subscription or rate, or when the result overflows.
  function convertedBill(subscription, rate) {
    if (!isValidRate(rate)) return null;
    var bill = monthlyBill(subscription);
    if (bill === null) return null;
    var to = subscription.currency === 'USD' ? 'LBP' : 'USD';
    var amount = roundMoney(to === 'LBP' ? bill * rate : bill / rate, to);
    if (!isFinite(amount)) return null;
    return {
      amount: amount,
      currency: to,
      text: '\u2248 ' + formatMoney(amount, to) + ' at your rate (1 USD = ' +
        rate.toLocaleString('en-US') + ' LBP)',
    };
  }

  // A4: every value the app writes into a field is plain digits, so editing a
  // saved subscription still saves. Never String(n): String(1e21) is "1e+21",
  // which parseNumber refuses (A2), so pressing Save on an untouched edit form
  // failed on a value the app itself had just written.
  function numberInputValue(n) {
    if (typeof n !== 'number' || !isFinite(n)) return '';
    return n.toLocaleString('en-US', { useGrouping: false, maximumFractionDigits: 20 });
  }

  // A29: the rate box, same rule, plus the validity guard so a corrupt stored
  // rate comes back as an empty box rather than as text validateRate refuses.
  function rateInputValue(rate) {
    if (!isValidRate(rate)) return '';
    return numberInputValue(rate);
  }

  function combinedLabel(rate) {
    if (!isValidRate(rate)) return '';
    return 'Combined at your rate of 1 USD = ' + rate.toLocaleString('en-US') + ' LBP';
  }

  // A16: newest bill month first; then latest payment date; then id.
  function paymentsNewestFirst(payments) {
    return (Array.isArray(payments) ? payments : []).slice().sort(function (a, b) {
      return (monthIndex(b.month) - monthIndex(a.month)) ||
        compareDates(b.paidOn, a.paidOn) ||
        (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
    });
  }

  // ---------- R6: privacy and reset ----------

  // A18: is there anything to delete?
  function hasData(state) {
    if (!isObject(state)) return false;
    return !!state.subscription || (Array.isArray(state.payments) && state.payments.length > 0);
  }

  // A18: the confirmation question.
  function deleteAllMessage(state) {
    var n = state && Array.isArray(state.payments) ? state.payments.length : 0;
    var what = 'your subscription';
    if (n === 1) what += ' and 1 payment';
    else if (n > 1) what += ' and ' + n + ' payments';
    return 'Delete ' + what + ' from this browser? This cannot be undone.';
  }

  // ---------- R15: display helpers for the restyle (A46-A53) ----------
  // Each one only reads data the app already has. None changes a figure,
  // a rule or what is stored.

  // A46: the greeting above the dashboard, by the local hour (0-23).
  function greeting(hour) {
    if (!isWholeNumber(hour) || hour < 0 || hour > 23) return 'Hello';
    if (hour >= 5 && hour <= 11) return 'Good morning';
    if (hour >= 12 && hour <= 17) return 'Good afternoon';
    return 'Good evening';
  }

  // A48: "5 A × 12.00 USD". '' with no valid subscription.
  function billChip(subscription) {
    if (monthlyBill(subscription) === null) return '';
    return numberInputValue(subscription.amps) + ' A \u00d7 ' +
      formatPrice(subscription.pricePerAmp, subscription.currency);
  }

  // A48: "Rate: 89,000 LBP / 1 USD". '' with no valid rate.
  function rateChip(rate) {
    if (!isValidRate(rate)) return '';
    return 'Rate: ' + rate.toLocaleString('en-US') + ' LBP / 1 USD';
  }

  // A48: "December 2026 paid" when the month of today is paid, else ''.
  function paidBadge(today, payments) {
    if (!isValidDate(today)) return '';
    var month = { y: today.y, m: today.m };
    return isMonthPaid(payments, month) ? formatMonth(month) + ' paid' : '';
  }

  // A48: the pay button names the month chosen in the form.
  function payButtonLabel(key) {
    var month = parseMonthKey(key);
    return month ? 'Mark ' + formatMonth(month) + ' paid' : 'Mark as paid';
  }

  // A49: how much of the billing cycle is left, for the ring. The cycle is
  // the month leading up to the next due date (from the due date one month
  // before it, A8 clipping included: billing day 31 -> 31 March to 30 April).
  // Capped at 100 when months are paid ahead. Takes nextDue's result and the
  // billing day; null when either is unusable.
  function dueRing(next, billingDay) {
    if (!isObject(next) || !isValidDate(next.date) || !isValidMonth(next.month) ||
        typeof next.daysUntil !== 'number') return null;
    if (!isWholeNumber(billingDay) || billingDay < 1 || billingDay > 31) return null;
    var before = addMonths(next.month, -1);
    var prev = dueDateFor(before.y, before.m, billingDay);
    var cycleDays = daysBetween(prev, next.date);
    if (!(cycleDays > 0)) return null;
    var percent = Math.min(100, Math.max(0, Math.round((1000 * next.daysUntil) / cycleDays) / 10));
    return { percent: percent, cycleDays: cycleDays };
  }

  // A50 (A11): "November 2026 bill is 6 days overdue: it was due on
  // 15 November 2026 and is not marked as paid."
  function overdueText(late) {
    if (!isObject(late) || !isValidMonth(late.month) || !isValidDate(late.date)) return '';
    var n = late.daysLate;
    return formatMonth(late.month) + ' bill is ' + n + (n === 1 ? ' day' : ' days') +
      ' overdue: it was due on ' + formatDate(late.date) + ' and is not marked as paid.';
  }

  var SHORT_MONTHS = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];

  // A51: one bar per month of `year`. A paid month uses its own amount and
  // currency; an unpaid month is drawn at the current bill. Heights (0-100)
  // are compared only within one currency.
  function yearChart(year, subscription, payments) {
    var list = Array.isArray(payments) ? payments : [];
    var bill = monthlyBill(subscription);
    var bars = [];
    var max = { USD: 0, LBP: 0 };
    for (var m = 0; m < 12; m++) {
      var month = { y: year, m: m };
      var paid = null;
      for (var i = 0; i < list.length; i++) {
        if (isValidPayment(list[i]) && sameMonth(list[i].month, month)) { paid = list[i]; break; }
      }
      var bar = paid
        ? { month: month, status: paid.currency === 'LBP' ? 'lbp' : 'usd', amount: paid.amount, currency: paid.currency }
        : { month: month, status: 'unpaid', amount: bill, currency: bill === null ? null : subscription.currency };
      bar.short = SHORT_MONTHS[m];
      bar.label = formatMonth(month) + (paid ? ': paid ' + formatMoney(paid.amount, paid.currency) : ': not paid');
      if (bar.amount !== null && bar.amount > max[bar.currency]) max[bar.currency] = bar.amount;
      bars.push(bar);
    }
    bars.forEach(function (b) {
      b.height = b.amount === null || !(max[b.currency] > 0)
        ? 0 : Math.max(4, Math.round((100 * b.amount) / max[b.currency]));
    });
    return { title: year + ' at a glance', bars: bars };
  }

  // A53: the live line under the setup form. '' unless both values pass the
  // same checks as A2; uses the A5/A6 rounding. Never an error, saves nothing.
  function billPreview(ampsRaw, priceRaw, currency) {
    var amps = parseNumber(ampsRaw);
    var price = parseNumber(priceRaw);
    if (!(amps > 0) || !(price > 0) || CURRENCIES.indexOf(currency) === -1) return '';
    var sub = { amps: amps, pricePerAmp: price, currency: currency };
    var bill = monthlyBill(sub);
    if (bill === null) return '';
    return numberInputValue(amps) + ' A \u00d7 ' + formatPrice(price, currency) +
      ' = ' + formatMoney(bill, currency);
  }

  var api = {
    STORAGE_KEY: STORAGE_KEY,
    CURRENCIES: CURRENCIES,
    daysInMonth: daysInMonth,
    isValidDate: isValidDate,
    addMonths: addMonths,
    dueDateFor: dueDateFor,
    compareDates: compareDates,
    daysBetween: daysBetween,
    isMonthPaid: isMonthPaid,
    nextDue: nextDue,
    overdue: overdue,
    formatDate: formatDate,
    formatMonth: formatMonth,
    dueLabel: dueLabel,
    todayFrom: todayFrom,
    roundMoney: roundMoney,
    formatMoney: formatMoney,
    numberInputValue: numberInputValue,
    amountInputValue: amountInputValue,
    formatPrice: formatPrice,
    monthlyBill: monthlyBill,
    yearlyCost: yearlyCost,
    createEmptyState: createEmptyState,
    validateSubscription: validateSubscription,
    saveSubscription: saveSubscription,
    parseState: parseState,
    serializeState: serializeState,
    parseBackup: parseBackup,
    serializeBackup: serializeBackup,
    backupFileName: backupFileName,
    restoreMessage: restoreMessage,
    monthKey: monthKey,
    parseMonthKey: parseMonthKey,
    paymentMonthChoices: paymentMonthChoices,
    defaultPaymentMonth: defaultPaymentMonth,
    validatePayment: validatePayment,
    makePaymentId: makePaymentId,
    addPayment: addPayment,
    deletePayment: deletePayment,
    paymentsNewestFirst: paymentsNewestFirst,
    paymentTotals: paymentTotals,
    totalLines: totalLines,
    validateRate: validateRate,
    setRate: setRate,
    combinedTotals: combinedTotals,
    convertedBill: convertedBill,
    greeting: greeting,
    billChip: billChip,
    rateChip: rateChip,
    paidBadge: paidBadge,
    payButtonLabel: payButtonLabel,
    dueRing: dueRing,
    overdueText: overdueText,
    yearChart: yearChart,
    billPreview: billPreview,
    combinedLabel: combinedLabel,
    rateInputValue: rateInputValue,
    hasData: hasData,
    deleteAllMessage: deleteAllMessage,
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') window.AmpWatch = api;
})();
