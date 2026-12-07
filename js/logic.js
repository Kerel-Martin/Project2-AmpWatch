// AmpWatch logic: all calculations and validation. No DOM.
// Works in the browser (window.AmpWatch) and in Node tests (module.exports).
(function () {
  'use strict';

  var STORAGE_KEY = 'ampwatch.v1';
  var CURRENCIES = ['USD', 'LBP'];
  var MAX_PROVIDER_LENGTH = 60;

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

  function formatMoney(amount, currency) {
    var dec = decimalsFor(currency);
    var n = roundMoney(amount, currency);
    return n.toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec }) +
      ' ' + currency;
  }

  // Price per amp as stored, never rounded (only bill amounts are rounded, A6).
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
    return roundMoney(amps * price, subscription.currency);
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

  var api = {
    STORAGE_KEY: STORAGE_KEY,
    CURRENCIES: CURRENCIES,
    daysInMonth: daysInMonth,
    isValidDate: isValidDate,
    todayFrom: todayFrom,
    roundMoney: roundMoney,
    formatMoney: formatMoney,
    formatPrice: formatPrice,
    monthlyBill: monthlyBill,
    createEmptyState: createEmptyState,
    validateSubscription: validateSubscription,
    saveSubscription: saveSubscription,
    parseState: parseState,
    serializeState: serializeState,
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') window.AmpWatch = api;
})();
