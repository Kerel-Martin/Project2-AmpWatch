// AmpWatch: pure logic (no DOM). Used by the page (js/app.js) and by the tests.
// Dates are plain objects { y, m, d } with m from 0 (January) to 11 (December),
// so results never depend on the time zone or daylight saving time.

(function (root) {
  "use strict";

  var CURRENCIES = ["USD", "LBP"];
  var STORAGE_KEY = "ampwatch.v1";
  var MS_PER_DAY = 86400000;

  // ---------- numbers and money ----------

  // Strict number parse: "12", "12.5", " 3 " are fine; "", "abc", "1e3", "12abc" are not.
  function parseNumber(text) {
    var s = String(text == null ? "" : text).trim().replace(",", ".");
    if (!/^-?\d+(\.\d+)?$/.test(s)) return NaN;
    return Number(s);
  }

  // Round half up. toFixed(6) first removes float noise such as 8.324999999 for 2.5 × 3.33.
  function roundMoney(amount, currency) {
    var scale = currency === "LBP" ? 1 : 100;
    return Math.round(Number((amount * scale).toFixed(6))) / scale;
  }

  // A5, A6
  function monthlyBill(amps, pricePerAmp, currency) {
    return roundMoney(amps * pricePerAmp, currency);
  }

  function formatMoney(amount, currency) {
    var digits = currency === "LBP" ? 0 : 2;
    var text = Number(amount).toLocaleString("en-US", {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits
    });
    return currency === "LBP" ? text + " LBP" : "$" + text;
  }

  // ---------- dates ----------

  function daysInMonth(y, m) {
    return new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  }

  function addMonths(y, m, n) {
    var total = y * 12 + m + n;
    return { y: Math.floor(total / 12), m: ((total % 12) + 12) % 12 };
  }

  function monthKey(y, m) {
    return y + "-" + (m < 9 ? "0" : "") + (m + 1);
  }

  function parseMonthKey(key) {
    var match = /^(\d{4})-(\d{2})$/.exec(key || "");
    if (!match) return null;
    var m = Number(match[2]) - 1;
    if (m < 0 || m > 11) return null;
    return { y: Number(match[1]), m: m };
  }

  function dateKey(date) {
    return monthKey(date.y, date.m) + "-" + (date.d < 10 ? "0" : "") + date.d;
  }

  function todayFrom(jsDate) {
    return { y: jsDate.getFullYear(), m: jsDate.getMonth(), d: jsDate.getDate() };
  }

  function daysBetween(from, to) {
    return Math.round((Date.UTC(to.y, to.m, to.d) - Date.UTC(from.y, from.m, from.d)) / MS_PER_DAY);
  }

  // A8: billing day 29-31 falls back to the last day of a short month.
  function dueDateFor(y, m, billingDay) {
    return { y: y, m: m, d: Math.min(billingDay, daysInMonth(y, m)) };
  }

  function compareDates(a, b) {
    return daysBetween(b, a); // > 0 when a is after b
  }

  // A7, A9, A10
  function nextDue(today, billingDay, paidMonths) {
    var paid = paidMonths || [];
    var due = dueDateFor(today.y, today.m, billingDay);
    if (compareDates(today, due) > 0) {
      var next = addMonths(today.y, today.m, 1);
      due = dueDateFor(next.y, next.m, billingDay);
    }
    // Skip months that are already paid (at most 120 to avoid an endless loop).
    for (var i = 0; i < 120 && paid.indexOf(monthKey(due.y, due.m)) !== -1; i++) {
      var after = addMonths(due.y, due.m, 1);
      due = dueDateFor(after.y, after.m, billingDay);
    }
    return {
      y: due.y, m: due.m, d: due.d,
      key: monthKey(due.y, due.m),
      daysLeft: daysBetween(today, due)
    };
  }

  // A11: the most recent due date that has already passed, if that month is unpaid.
  function overdueMonth(today, billingDay, paidMonths, startMonth) {
    var due = dueDateFor(today.y, today.m, billingDay);
    if (compareDates(today, due) <= 0) {
      var prev = addMonths(today.y, today.m, -1);
      due = dueDateFor(prev.y, prev.m, billingDay);
    }
    var key = monthKey(due.y, due.m);
    if (startMonth && key < startMonth) return null;
    if ((paidMonths || []).indexOf(key) !== -1) return null;
    return { y: due.y, m: due.m, d: due.d, key: key };
  }

  // ---------- validation ----------

  // A1, A2
  function validateSubscription(input) {
    var errors = {};
    var provider = String(input.provider == null ? "" : input.provider).trim();
    var amps = parseNumber(input.amps);
    var price = parseNumber(input.price);
    var currency = input.currency;
    var dayText = String(input.billingDay == null ? "" : input.billingDay).trim();
    var billingDay = /^\d+$/.test(dayText) ? Number(dayText) : NaN;

    if (!provider) errors.provider = "Enter a nickname for the generator provider.";
    else if (provider.length > 40) errors.provider = "Keep the nickname under 40 characters.";

    if (isNaN(amps)) errors.amps = "Amps must be a number.";
    else if (amps <= 0) errors.amps = "Amps must be more than 0.";
    else if (amps > 1000) errors.amps = "Amps must be 1000 or less.";

    if (isNaN(price)) errors.price = "Price per amp must be a number.";
    else if (price <= 0) errors.price = "Price per amp must be more than 0.";

    if (CURRENCIES.indexOf(currency) === -1) errors.currency = "Choose USD or LBP.";

    if (isNaN(billingDay) || billingDay < 1 || billingDay > 31) {
      errors.billingDay = "Billing day must be a whole number from 1 to 31.";
    }

    var ok = Object.keys(errors).length === 0;
    return {
      ok: ok,
      errors: errors,
      value: ok ? {
        provider: provider,
        amps: amps,
        price: price,
        currency: currency,
        billingDay: billingDay
      } : null
    };
  }

  // ---------- state ----------

  function emptyState() {
    return { version: 1, subscription: null, payments: [] };
  }

  // A1, A4: save or edit. startMonth is kept from the first setup.
  function saveSubscription(state, value, today) {
    var old = state.subscription;
    var sub = {
      provider: value.provider,
      amps: value.amps,
      price: value.price,
      currency: value.currency,
      billingDay: value.billingDay,
      startMonth: old && old.startMonth ? old.startMonth : monthKey(today.y, today.m)
    };
    return { version: 1, subscription: sub, payments: state.payments.slice() };
  }

  function paidMonths(state) {
    return state.payments.map(function (p) { return p.month; });
  }

  // A12, A13, A14
  function addPayment(state, month, amountText, today) {
    if (!state.subscription) return { ok: false, error: "Set up the subscription first." };
    if (!parseMonthKey(month)) return { ok: false, error: "Choose a month." };
    if (paidMonths(state).indexOf(month) !== -1) {
      return { ok: false, error: "This month is already marked as paid." };
    }
    var currency = state.subscription.currency;
    var amount = parseNumber(amountText);
    if (isNaN(amount) || amount <= 0) return { ok: false, error: "Amount must be more than 0." };
    var payment = {
      month: month,
      amount: roundMoney(amount, currency),
      currency: currency,
      paidOn: dateKey(today)
    };
    var payments = state.payments.concat([payment]);
    return { ok: true, state: { version: 1, subscription: state.subscription, payments: payments } };
  }

  // A15
  function removePayment(state, month) {
    return {
      version: 1,
      subscription: state.subscription,
      payments: state.payments.filter(function (p) { return p.month !== month; })
    };
  }

  // A16: newest month first.
  function history(state) {
    return state.payments.slice().sort(function (a, b) {
      return a.month < b.month ? 1 : a.month > b.month ? -1 : 0;
    });
  }

  // A17: totals per currency, this calendar year and overall.
  function totals(state, year) {
    var result = { year: {}, all: {} };
    state.payments.forEach(function (p) {
      result.all[p.currency] = roundMoney((result.all[p.currency] || 0) + p.amount, p.currency);
      if (p.month.slice(0, 4) === String(year)) {
        result.year[p.currency] = roundMoney((result.year[p.currency] || 0) + p.amount, p.currency);
      }
    });
    return result;
  }

  // ---------- storage (A3, A18) ----------

  function isValidPayment(p) {
    return p && parseMonthKey(p.month) && typeof p.amount === "number" && p.amount > 0 &&
      CURRENCIES.indexOf(p.currency) !== -1 && typeof p.paidOn === "string";
  }

  // Never crash on corrupted data: start empty instead.
  function loadState(storage) {
    try {
      var raw = storage.getItem(STORAGE_KEY);
      if (!raw) return emptyState();
      var data = JSON.parse(raw);
      if (!data || data.version !== 1 || !Array.isArray(data.payments)) return emptyState();
      var sub = data.subscription;
      if (sub) {
        var check = validateSubscription({
          provider: sub.provider, amps: String(sub.amps), price: String(sub.price),
          currency: sub.currency, billingDay: String(sub.billingDay)
        });
        if (!check.ok) return emptyState();
        check.value.startMonth = parseMonthKey(sub.startMonth) ? sub.startMonth : null;
        sub = check.value;
      }
      return { version: 1, subscription: sub || null, payments: data.payments.filter(isValidPayment) };
    } catch (e) {
      return emptyState();
    }
  }

  function saveState(storage, state) {
    storage.setItem(STORAGE_KEY, JSON.stringify(state));
  }

  function clearState(storage) {
    storage.removeItem(STORAGE_KEY);
  }

  var api = {
    STORAGE_KEY: STORAGE_KEY,
    parseNumber: parseNumber,
    roundMoney: roundMoney,
    monthlyBill: monthlyBill,
    formatMoney: formatMoney,
    daysInMonth: daysInMonth,
    addMonths: addMonths,
    monthKey: monthKey,
    parseMonthKey: parseMonthKey,
    dateKey: dateKey,
    todayFrom: todayFrom,
    daysBetween: daysBetween,
    dueDateFor: dueDateFor,
    nextDue: nextDue,
    overdueMonth: overdueMonth,
    validateSubscription: validateSubscription,
    emptyState: emptyState,
    saveSubscription: saveSubscription,
    paidMonths: paidMonths,
    addPayment: addPayment,
    removePayment: removePayment,
    history: history,
    totals: totals,
    loadState: loadState,
    saveState: saveState,
    clearState: clearState
  };

  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.AmpWatch = api;
})(typeof window !== "undefined" ? window : this);
