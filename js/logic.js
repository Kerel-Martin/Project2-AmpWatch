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
  function parseNumber(raw) {
    var s = String(raw == null ? '' : raw).trim();
    if (s === '') return NaN;
    if (!/^[+-]?(\d+\.?\d*|\.\d+)$/.test(s)) return NaN;
    return Number(s);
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
    return { version: 1, subscription: null, payments: [] };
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
    return {
      version: 1,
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
    };
  }

  function isValidPayment(p) {
    return isObject(p) && typeof p.id === 'string' && p.id !== '' &&
      isValidMonth(p.month) && typeof p.amount === 'number' && isFinite(p.amount) && p.amount > 0 &&
      CURRENCIES.indexOf(p.currency) !== -1 && isValidDate(p.paidOn);
  }

  function isValidSubscription(s) {
    if (!isObject(s) || typeof s.provider !== 'string') return false;
    var check = validateSubscription({
      provider: s.provider, amps: String(s.amps), pricePerAmp: String(s.pricePerAmp),
      currency: s.currency, billingDay: String(s.billingDay),
    });
    return check.ok && typeof s.amps === 'number' && typeof s.pricePerAmp === 'number' &&
      isValidDate(s.createdOn);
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
    return state;
  }

  function serializeState(state) {
    return JSON.stringify(state);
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

  // A12: months from 12 back to 2 ahead of today, oldest first, without paid months.
  function paymentMonthChoices(today, payments) {
    var start = addMonths({ y: today.y, m: today.m }, -PAY_MONTHS_BACK);
    var out = [];
    for (var i = 0; i <= PAY_MONTHS_BACK + PAY_MONTHS_AHEAD; i++) {
      var month = addMonths(start, i);
      if (!isMonthPaid(payments, month)) out.push(month);
    }
    return out;
  }

  function isInPayRange(today, month) {
    var t = monthIndex({ y: today.y, m: today.m });
    var i = monthIndex(month);
    return i >= t - PAY_MONTHS_BACK && i <= t + PAY_MONTHS_AHEAD;
  }

  // A12: the overdue month if there is one, otherwise the month of the next
  // bill. If that month is not a choice (later months prepaid), the latest
  // choice before it. Null when nothing can be paid.
  function defaultPaymentMonth(today, subscription, payments) {
    if (!isObject(subscription)) return null;
    var choices = paymentMonthChoices(today, payments);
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
    if (!month || !isInPayRange(today, month)) errors.month = 'Month must be one of the listed months.';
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
      state: { version: 1, subscription: state.subscription, payments: payments.concat([payment]) },
    };
  }

  // A15: delete one payment by id. Pure.
  function deletePayment(state, id) {
    var payments = state && Array.isArray(state.payments) ? state.payments : [];
    var kept = payments.filter(function (p) { return p.id !== id; });
    if (kept.length === payments.length) return { ok: false, state: state };
    return { ok: true, state: { version: 1, subscription: state.subscription || null, payments: kept } };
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
    amountInputValue: amountInputValue,
    formatPrice: formatPrice,
    monthlyBill: monthlyBill,
    yearlyCost: yearlyCost,
    createEmptyState: createEmptyState,
    validateSubscription: validateSubscription,
    saveSubscription: saveSubscription,
    parseState: parseState,
    serializeState: serializeState,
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
    hasData: hasData,
    deleteAllMessage: deleteAllMessage,
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') window.AmpWatch = api;
})();
