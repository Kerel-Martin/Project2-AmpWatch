// Unit tests for js/logic.js. One describe block per requirement in SPEC.md.
// Run with: npm test   (node --test, Node built-ins only)
'use strict';

const { describe, test } = require('node:test');
const assert = require('node:assert/strict');
const AW = require('../js/logic.js');

// ---------- shared test data (no personal data) ----------

const TODAY = { y: 2026, m: 11, d: 7 }; // 7 December 2026

function validForm(overrides) {
  return Object.assign({
    provider: 'Test generator',
    amps: '5',
    pricePerAmp: '12',
    currency: 'USD',
    billingDay: '15',
  }, overrides || {});
}

function testPayment(overrides) {
  return Object.assign({
    id: 'test-pay-1',
    month: { y: 2026, m: 10 },
    amount: 60,
    currency: 'USD',
    paidOn: { y: 2026, m: 10, d: 16 },
  }, overrides || {});
}

// Builds a state with a saved subscription (from the valid form) and payments.
function savedState(payments, formOverrides, today) {
  const v = AW.validateSubscription(validForm(formOverrides));
  assert.equal(v.ok, true, 'test setup: form should be valid');
  const state = AW.saveSubscription(AW.createEmptyState(), v.value, today || TODAY);
  state.payments = (payments || []).slice();
  return state;
}

// Assert the form is rejected, nothing is returned to save, and the error for
// `field` names the field.
function assertRejected(form, field, fieldWord) {
  const r = AW.validateSubscription(form);
  assert.equal(r.ok, false, 'form should be invalid');
  assert.equal(r.value, null, 'no value to save');
  assert.ok(r.errors[field], 'expected an error for ' + field);
  assert.match(r.errors[field], fieldWord, 'error message should name the field');
  return r;
}

// =====================================================================
describe('R1 Set up the subscription', () => {

  // ---------- A1 ----------

  test('test_A1_valid_form_is_saved_into_empty_state', () => {
    // Given an empty app
    const state = AW.createEmptyState();
    // rate is null until the user sets one (R10, A29/A31)
    assert.deepEqual(state, { version: 1, subscription: null, payments: [], rate: null });

    // When the user submits a valid form
    const r = AW.validateSubscription(validForm());
    assert.equal(r.ok, true);
    assert.deepEqual(r.errors, {});
    const next = AW.saveSubscription(state, r.value, TODAY);

    // Then the subscription is saved with the parsed values
    assert.deepEqual(next.subscription, {
      provider: 'Test generator',
      amps: 5,
      pricePerAmp: 12,
      currency: 'USD',
      billingDay: 15,
      createdOn: TODAY,
      updatedOn: TODAY,
    });
    assert.deepEqual(next.payments, []);
    assert.equal(next.version, 1);
    // and the original state is not mutated (pure function)
    assert.equal(state.subscription, null);
  });

  test('test_A1_valid_form_values_are_parsed_and_trimmed', () => {
    // Given a valid form with spaces, decimals and LBP
    const form = validForm({
      provider: '  Test generator  ', amps: ' 2.5 ', pricePerAmp: '450000',
      currency: 'LBP', billingDay: '31',
    });
    // When it is validated
    const r = AW.validateSubscription(form);
    // Then the values are numbers and the nickname is trimmed
    assert.equal(r.ok, true);
    assert.deepEqual(r.value, {
      provider: 'Test generator', amps: 2.5, pricePerAmp: 450000, currency: 'LBP', billingDay: 31,
    });
  });

  test('test_A1_billing_day_boundaries_1_and_31_are_valid', () => {
    // Given billing days at the edges of the range
    // When validated / Then both are accepted
    assert.equal(AW.validateSubscription(validForm({ billingDay: '1' })).ok, true);
    assert.equal(AW.validateSubscription(validForm({ billingDay: '31' })).ok, true);
  });

  // ---------- A2 ----------

  test('test_A2_empty_form_saves_nothing_and_names_every_field', () => {
    // Given an empty form
    const empty = { provider: '', amps: '', pricePerAmp: '', currency: '', billingDay: '' };
    // When it is submitted
    const r = AW.validateSubscription(empty);
    // Then nothing is saved and each field has an error naming it
    assert.equal(r.ok, false);
    assert.equal(r.value, null);
    assert.match(r.errors.provider, /provider/i);
    assert.match(r.errors.amps, /amps/i);
    assert.match(r.errors.pricePerAmp, /price/i);
    assert.match(r.errors.currency, /currency/i);
    assert.match(r.errors.billingDay, /billing day/i);
  });

  test('test_A2_missing_input_object_does_not_throw', () => {
    // Given no input at all / When validated / Then it is rejected, not a crash
    const r = AW.validateSubscription(undefined);
    assert.equal(r.ok, false);
    assert.equal(r.value, null);
  });

  test('test_A2_empty_or_blank_provider_is_rejected', () => {
    // Given a provider that is empty or only spaces
    // When validated / Then the provider error names the field
    assertRejected(validForm({ provider: '' }), 'provider', /provider/i);
    assertRejected(validForm({ provider: '   ' }), 'provider', /provider/i);
  });

  test('test_A2_zero_amps_is_rejected', () => {
    // Given 0 amps / When validated / Then the amps error names the field
    const r = assertRejected(validForm({ amps: '0' }), 'amps', /amps/i);
    assert.equal(r.errors.amps, 'Amps must be greater than 0.');
  });

  test('test_A2_negative_amps_is_rejected', () => {
    // Given negative amps / When validated / Then the amps error names the field
    assertRejected(validForm({ amps: '-5' }), 'amps', /amps/i);
  });

  test('test_A2_non_numeric_amps_is_rejected', () => {
    // Given amps that are not a number / When validated / Then rejected
    assertRejected(validForm({ amps: 'abc' }), 'amps', /amps/i);
    assertRejected(validForm({ amps: '5abc' }), 'amps', /amps/i);
  });

  test('test_A2_zero_price_is_rejected', () => {
    // Given a price of 0 / When validated / Then the price error names the field
    assertRejected(validForm({ pricePerAmp: '0' }), 'pricePerAmp', /price/i);
  });

  test('test_A2_negative_price_is_rejected', () => {
    // Given a negative price / When validated / Then the price error names the field
    assertRejected(validForm({ pricePerAmp: '-12' }), 'pricePerAmp', /price/i);
  });

  test('test_A2_non_numeric_price_is_rejected', () => {
    // Given a price that is not a number (text, empty, NaN-like)
    // When validated / Then the price error names the field
    for (const bad of ['twelve', '', '   ', 'NaN', '12$', '1,5']) {
      assertRejected(validForm({ pricePerAmp: bad }), 'pricePerAmp', /price/i);
    }
  });

  test('test_A2_decimal_billing_day_is_rejected', () => {
    // Given a decimal billing day / When validated / Then rejected, error names the field
    assertRejected(validForm({ billingDay: '15.5' }), 'billingDay', /billing day/i);
  });

  test('test_A2_out_of_range_billing_day_is_rejected', () => {
    // Given billing days outside 1-31 or not a number
    // When validated / Then each is rejected with an error naming the field
    for (const bad of ['0', '32', '-1', 'abc', '']) {
      assertRejected(validForm({ billingDay: bad }), 'billingDay', /billing day/i);
    }
  });

  test('test_A2_unknown_currency_is_rejected', () => {
    // Given a currency that is not USD or LBP
    // When validated / Then rejected with an error naming the field
    assertRejected(validForm({ currency: 'EUR' }), 'currency', /currency/i);
    assertRejected(validForm({ currency: 'usd' }), 'currency', /currency/i);
  });

  test('test_A2_only_the_bad_field_has_an_error', () => {
    // Given a form where only amps is bad
    const r = AW.validateSubscription(validForm({ amps: '0' }));
    // When validated / Then only amps is reported
    assert.deepEqual(Object.keys(r.errors), ['amps']);
  });

  // ---------- A3 ----------

  test('test_A3_subscription_and_payments_survive_reload', () => {
    // Given a saved subscription with a payment
    const state = savedState([testPayment()]);
    // When the page is reloaded (serialize to localStorage string, then parse)
    const restored = AW.parseState(AW.serializeState(state));
    // Then the subscription and its payments are still there
    assert.deepEqual(restored, state);
    assert.equal(restored.subscription.provider, 'Test generator');
    assert.equal(restored.payments.length, 1);
  });

  test('test_A3_storage_key_is_ampwatch_v1', () => {
    // Given the app / When it stores data / Then it uses the agreed key
    assert.equal(AW.STORAGE_KEY, 'ampwatch.v1');
  });

  test('test_A3_missing_storage_starts_empty', () => {
    // Given no stored data (localStorage.getItem returns null) or an empty string
    // When parsed / Then the app starts empty
    assert.deepEqual(AW.parseState(null), AW.createEmptyState());
    assert.deepEqual(AW.parseState(undefined), AW.createEmptyState());
    assert.deepEqual(AW.parseState(''), AW.createEmptyState());
  });

  test('test_A3_corrupted_storage_starts_empty_without_throwing', () => {
    // Given corrupted stored data
    const bad = [
      '{not json', 'null', '42', '"text"', '[]', '{}',
      '{"version":2,"subscription":null,"payments":[]}',
      '{"version":1,"subscription":{"provider":"Test generator"},"payments":[]}',
      '{"version":1,"subscription":"oops","payments":[]}',
    ];
    for (const raw of bad) {
      // When parsed / Then it never throws and gives an empty state
      assert.doesNotThrow(() => AW.parseState(raw), raw);
      assert.deepEqual(AW.parseState(raw), AW.createEmptyState(), raw);
    }
  });

  test('test_A3_stored_subscription_with_invalid_values_starts_empty', () => {
    // Given a stored subscription with 0 amps (edited by hand / corrupted)
    const state = savedState([testPayment()]);
    state.subscription.amps = 0;
    // When parsed / Then the app starts empty rather than showing bad data
    assert.deepEqual(AW.parseState(AW.serializeState(state)), AW.createEmptyState());
  });

  test('test_A3_invalid_payment_entries_are_dropped', () => {
    // Given stored payments, some of them invalid
    const good = testPayment();
    const state = savedState([
      good,
      testPayment({ id: 'bad-amount', amount: 0 }),
      testPayment({ id: 'bad-negative', amount: -5 }),
      testPayment({ id: 'bad-currency', currency: 'EUR' }),
      testPayment({ id: 'bad-month', month: { y: 2026, m: 12 } }),
      testPayment({ id: 'bad-paidOn', paidOn: { y: 2026, m: 1, d: 30 } }),
      testPayment({ id: '' }),
      'not a payment',
      null,
    ]);
    // When parsed
    const restored = AW.parseState(AW.serializeState(state));
    // Then only the valid payment is kept and the subscription stays
    assert.deepEqual(restored.payments, [good]);
    assert.equal(restored.subscription.provider, 'Test generator');
  });

  test('test_A3_payments_not_an_array_gives_empty_payments', () => {
    // Given stored data where payments is not a list
    const state = savedState([]);
    const raw = JSON.stringify(Object.assign({}, state, { payments: 'oops' }));
    // When parsed / Then the subscription stays and payments is empty
    const restored = AW.parseState(raw);
    assert.deepEqual(restored.payments, []);
    assert.deepEqual(restored.subscription, state.subscription);
  });

  test('test_A3_stored_provider_not_a_string_starts_empty', () => {
    // Given a stored subscription whose provider is not a string ({} or 123)
    for (const badProvider of [{}, 123]) {
      const state = savedState([testPayment()]);
      state.subscription.provider = badProvider;
      const raw = AW.serializeState(state);
      // When parsed
      // Then it does not throw and the app starts empty
      assert.doesNotThrow(() => AW.parseState(raw), String(badProvider));
      assert.deepEqual(AW.parseState(raw), AW.createEmptyState(), JSON.stringify(badProvider));
    }
  });

  // ---------- A4 ----------

  test('test_A4_edit_uses_new_values_and_keeps_recorded_payments', () => {
    // Given a saved subscription (5 A x 12 USD) with a recorded payment of 60 USD
    const created = { y: 2026, m: 9, d: 1 };
    const payment = testPayment();
    const state = savedState([payment], {}, created);

    // When the user edits it to a new price
    const r = AW.validateSubscription(validForm({ amps: '6', pricePerAmp: '15', billingDay: '20' }));
    const next = AW.saveSubscription(state, r.value, TODAY);

    // Then the new values are used from now on
    assert.equal(next.subscription.amps, 6);
    assert.equal(next.subscription.pricePerAmp, 15);
    assert.equal(next.subscription.billingDay, 20);
    // and createdOn is kept, updatedOn is today
    assert.deepEqual(next.subscription.createdOn, created);
    assert.deepEqual(next.subscription.updatedOn, TODAY);
    // and the recorded payment keeps its amount
    assert.deepEqual(next.payments, [payment]);
    assert.equal(next.payments[0].amount, 60);
  });

  test('test_A4_changing_currency_keeps_old_payment_currency', () => {
    // Given a USD subscription with a USD payment
    const payment = testPayment({ amount: 60, currency: 'USD' });
    const state = savedState([payment]);

    // When the user switches the subscription to LBP
    const r = AW.validateSubscription(validForm({ pricePerAmp: '450000', currency: 'LBP' }));
    const next = AW.saveSubscription(state, r.value, TODAY);

    // Then the subscription is LBP but the old payment keeps its own USD amount
    assert.equal(next.subscription.currency, 'LBP');
    assert.equal(next.payments[0].currency, 'USD');
    assert.equal(next.payments[0].amount, 60);
    // and this survives a reload
    const restored = AW.parseState(AW.serializeState(next));
    assert.equal(restored.subscription.currency, 'LBP');
    assert.deepEqual(restored.payments, [payment]);
  });

  test('test_A4_edit_does_not_mutate_previous_state', () => {
    // Given a saved state with a payment
    const state = savedState([testPayment()]);
    const before = JSON.parse(JSON.stringify(state));
    // When the subscription is edited
    const r = AW.validateSubscription(validForm({ pricePerAmp: '20' }));
    const next = AW.saveSubscription(state, r.value, TODAY);
    // Then the old state is unchanged and payments are a new array
    assert.deepEqual(state, before);
    assert.notEqual(next.payments, state.payments);
  });
});

// =====================================================================
describe('R2 Monthly bill', () => {

  // Builds a subscription object directly (as stored), for monthlyBill.
  function sub(amps, pricePerAmp, currency) {
    return { provider: 'Test generator', amps, pricePerAmp, currency, billingDay: 15 };
  }

  // ---------- A5 ----------

  test('test_A5_bill_is_amps_times_price', () => {
    // Given a saved subscription of 5 amps at 12 USD per amp
    const state = savedState([]);
    // When the monthly bill is calculated
    const bill = AW.monthlyBill(state.subscription);
    // Then it is 60 USD and shown as "60.00 USD"
    assert.equal(bill, 60);
    assert.equal(AW.formatMoney(bill, 'USD'), '60.00 USD');
  });

  test('test_A5_decimal_amps_bill', () => {
    // Given 2.5 amps at 10 USD / When billed / Then the bill is 25
    assert.equal(AW.monthlyBill(sub(2.5, 10, 'USD')), 25);
  });

  test('test_A5_bill_uses_new_values_after_edit', () => {
    // Given a saved subscription of 5 A x 12 USD (bill 60)
    const state = savedState([]);
    assert.equal(AW.monthlyBill(state.subscription), 60);
    // When the user saves new values (6 A x 15 USD)
    const r = AW.validateSubscription(validForm({ amps: '6', pricePerAmp: '15' }));
    const next = AW.saveSubscription(state, r.value, TODAY);
    // Then the bill uses the new values
    assert.equal(AW.monthlyBill(next.subscription), 90);
    assert.equal(AW.formatMoney(AW.monthlyBill(next.subscription), 'USD'), '90.00 USD');
  });

  test('test_A5_bill_is_null_without_a_valid_subscription', () => {
    // Given no subscription or an invalid one
    const bad = [
      null, undefined, {}, 'text', 42,
      sub(0, 12, 'USD'), sub(-5, 12, 'USD'),
      sub(5, 0, 'USD'), sub(5, -1, 'USD'),
      sub(NaN, 12, 'USD'), sub(5, Infinity, 'USD'), sub('5', 12, 'USD'),
      sub(5, 12, 'EUR'), sub(5, 12, undefined),
    ];
    for (const s of bad) {
      // When billed / Then there is no bill (null), never a crash
      assert.equal(AW.monthlyBill(s), null, JSON.stringify(s));
    }
  });

  // ---------- A6 ----------

  test('test_A6_usd_bill_rounded_to_2_decimals', () => {
    // Given 2.5 amps at 3.33 USD (raw 8.325)
    // When billed / Then the bill is exactly 8.33 and shown with 2 decimals
    const bill = AW.monthlyBill(sub(2.5, 3.33, 'USD'));
    assert.equal(bill, 8.33);
    assert.equal(AW.formatMoney(bill, 'USD'), '8.33 USD');
  });

  test('test_A6_usd_float_noise_removed', () => {
    // Given 3 amps at 0.1 USD (raw 0.30000000000000004)
    // When billed / Then the bill is exactly 0.3
    const bill = AW.monthlyBill(sub(3, 0.1, 'USD'));
    assert.equal(bill, 0.3);
    assert.equal(AW.formatMoney(bill, 'USD'), '0.30 USD');
  });

  test('test_A6_lbp_bill_rounded_to_whole_pounds_half_up', () => {
    // Given LBP subscriptions whose raw bill has a fraction
    // When billed / Then they round half up to whole pounds
    const up = AW.monthlyBill(sub(2.5, 450001, 'LBP'));        // raw 1125002.5
    assert.equal(up, 1125003);
    const down = AW.monthlyBill(sub(1.5, 333333, 'LBP'));      // raw 499999.5
    assert.equal(down, 500000);
    // and formatMoney shows no decimals
    assert.equal(AW.formatMoney(up, 'LBP'), '1,125,003 LBP');
    assert.equal(AW.formatMoney(down, 'LBP'), '500,000 LBP');
  });

  test('test_A6_large_lbp_bill', () => {
    // Given 60 amps at 9,000,000 LBP / When billed / Then 540,000,000 LBP
    const bill = AW.monthlyBill(sub(60, 9000000, 'LBP'));
    assert.equal(bill, 540000000);
    assert.equal(AW.formatMoney(bill, 'LBP'), '540,000,000 LBP');
  });

  test('test_A6_price_per_amp_is_shown_unrounded', () => {
    // Given prices per amp as stored
    // When formatted / Then they are never rounded (USD at least 2 decimals, LBP 0)
    assert.equal(AW.formatPrice(0.125, 'USD'), '0.125 USD');
    assert.equal(AW.formatPrice(12, 'USD'), '12.00 USD');
    assert.equal(AW.formatPrice(4500.5, 'LBP'), '4,500.5 LBP');
    assert.equal(AW.formatPrice(450000, 'LBP'), '450,000 LBP');
  });
});

// =====================================================================
describe('R3 Next due date', () => {

  // Builds a subscription object directly (as stored).
  function sub(billingDay, createdOn) {
    return {
      provider: 'Test generator', amps: 5, pricePerAmp: 12, currency: 'USD',
      billingDay, createdOn: createdOn || { y: 2026, m: 0, d: 1 },
    };
  }

  function pay(y, m, id) {
    return {
      id: id || ('p-' + y + '-' + m), month: { y, m }, amount: 60, currency: 'USD',
      paidOn: { y, m, d: 1 },
    };
  }

  // ---------- A7 ----------

  test('test_A7_before_billing_day_due_this_month', () => {
    // Given billing day 15 and today 7 Dec 2026
    // When the next due date is calculated
    const r = AW.nextDue({ y: 2026, m: 11, d: 7 }, sub(15), []);
    // Then it is 15 Dec 2026
    assert.deepEqual(r.date, { y: 2026, m: 11, d: 15 });
    assert.deepEqual(r.month, { y: 2026, m: 11 });
    assert.equal(r.daysUntil, 8);
  });

  test('test_A7_on_billing_day_due_today', () => {
    // Given billing day 7 and today 7 Dec 2026
    // When calculated / Then it is today
    const r = AW.nextDue({ y: 2026, m: 11, d: 7 }, sub(7), []);
    assert.deepEqual(r.date, { y: 2026, m: 11, d: 7 });
    assert.equal(r.daysUntil, 0);
  });

  test('test_A7_after_billing_day_due_next_month', () => {
    // Given billing day 5 and today 7 Nov 2026
    // When calculated / Then it is 5 Dec 2026
    const r = AW.nextDue({ y: 2026, m: 10, d: 7 }, sub(5), []);
    assert.deepEqual(r.date, { y: 2026, m: 11, d: 5 });
    assert.deepEqual(r.month, { y: 2026, m: 11 });
  });

  test('test_A7_december_rolls_over_to_january_next_year', () => {
    // Given billing day 5 and today 20 Dec 2026
    // When calculated / Then it is 5 Jan 2027
    const r = AW.nextDue({ y: 2026, m: 11, d: 20 }, sub(5), []);
    assert.deepEqual(r.date, { y: 2027, m: 0, d: 5 });
    assert.deepEqual(r.month, { y: 2027, m: 0 });
    assert.equal(r.daysUntil, 16);
  });

  test('test_A7_addMonths_handles_year_boundaries', () => {
    // Given months at year edges / When moved / Then the year changes correctly
    assert.deepEqual(AW.addMonths({ y: 2026, m: 11 }, 1), { y: 2027, m: 0 });
    assert.deepEqual(AW.addMonths({ y: 2027, m: 0 }, -1), { y: 2026, m: 11 });
    assert.deepEqual(AW.addMonths({ y: 2026, m: 5 }, 0), { y: 2026, m: 5 });
    assert.deepEqual(AW.addMonths({ y: 2026, m: 0 }, 25), { y: 2028, m: 1 });
    assert.deepEqual(AW.addMonths({ y: 2026, m: 0 }, -13), { y: 2024, m: 11 });
  });

  test('test_A7_compareDates_orders_dates', () => {
    // Given pairs of dates / When compared / Then the sign shows the order
    assert.ok(AW.compareDates({ y: 2026, m: 0, d: 1 }, { y: 2026, m: 0, d: 2 }) < 0);
    assert.ok(AW.compareDates({ y: 2027, m: 0, d: 1 }, { y: 2026, m: 11, d: 31 }) > 0);
    assert.ok(AW.compareDates({ y: 2026, m: 2, d: 1 }, { y: 2026, m: 1, d: 28 }) > 0);
    assert.equal(AW.compareDates({ y: 2026, m: 4, d: 9 }, { y: 2026, m: 4, d: 9 }), 0);
  });

  // ---------- A8 ----------

  test('test_A8_day_31_in_30_day_months_is_30', () => {
    // Given billing day 31 / When April, June, September, November / Then the 30th
    for (const m of [3, 5, 8, 10]) {
      assert.deepEqual(AW.dueDateFor(2026, m, 31), { y: 2026, m, d: 30 }, 'month ' + m);
    }
  });

  test('test_A8_day_31_in_31_day_months_stays_31', () => {
    // Given billing day 31 / When January, March, December / Then the 31st
    for (const m of [0, 2, 11]) {
      assert.deepEqual(AW.dueDateFor(2026, m, 31), { y: 2026, m, d: 31 });
    }
  });

  test('test_A8_february_non_leap_is_28', () => {
    // Given billing days 29, 30, 31 / When February of 2026, 2027, 2100 / Then the 28th
    for (const y of [2026, 2027, 2100]) {
      for (const day of [29, 30, 31]) {
        assert.deepEqual(AW.dueDateFor(y, 1, day), { y, m: 1, d: 28 }, y + ' day ' + day);
      }
    }
  });

  test('test_A8_february_leap_year_is_29', () => {
    // Given February 2028 (leap) / When billing day 31 or 29 / Then the 29th
    assert.deepEqual(AW.dueDateFor(2028, 1, 31), { y: 2028, m: 1, d: 29 });
    assert.deepEqual(AW.dueDateFor(2028, 1, 29), { y: 2028, m: 1, d: 29 });
    assert.deepEqual(AW.dueDateFor(2000, 1, 30), { y: 2000, m: 1, d: 29 });
  });

  test('test_A8_short_billing_day_unchanged', () => {
    // Given billing day 28 or 1 / When February / Then unchanged
    assert.deepEqual(AW.dueDateFor(2026, 1, 28), { y: 2026, m: 1, d: 28 });
    assert.deepEqual(AW.dueDateFor(2026, 1, 1), { y: 2026, m: 1, d: 1 });
  });

  test('test_A7_A8_today_30_jan_day_31_due_31_jan', () => {
    // Given billing day 31 and today 30 Jan 2026
    // When calculated / Then 31 Jan 2026, tomorrow
    const r = AW.nextDue({ y: 2026, m: 0, d: 30 }, sub(31), []);
    assert.deepEqual(r.date, { y: 2026, m: 0, d: 31 });
    assert.equal(r.daysUntil, 1);
  });

  test('test_A7_A8_today_1_feb_2026_day_31_due_28_feb', () => {
    // Given billing day 31 and today 1 Feb 2026
    // When calculated / Then 28 Feb 2026
    const r = AW.nextDue({ y: 2026, m: 1, d: 1 }, sub(31), []);
    assert.deepEqual(r.date, { y: 2026, m: 1, d: 28 });
    assert.equal(r.daysUntil, 27);
  });

  test('test_A7_A8_after_clamped_day_moves_to_next_month', () => {
    // Given billing day 31 and today 30 Apr 2026 (due 30 Apr) / Then due today
    assert.deepEqual(AW.nextDue({ y: 2026, m: 3, d: 30 }, sub(31), []).date, { y: 2026, m: 3, d: 30 });
    // Given today 1 Mar 2026 after the 28 Feb due date / Then 31 Mar
    assert.deepEqual(AW.nextDue({ y: 2026, m: 2, d: 1 }, sub(31), []).date, { y: 2026, m: 2, d: 31 });
  });

  // ---------- A9 ----------

  test('test_A9_due_today_is_zero_days_and_label_due_today', () => {
    // Given today is the billing day
    const r = AW.nextDue({ y: 2026, m: 11, d: 5 }, sub(5), []);
    // When the days are shown / Then 0 and "Due today"
    assert.equal(r.daysUntil, 0);
    assert.equal(AW.dueLabel(r.daysUntil), 'Due today');
  });

  test('test_A9_days_between_1_jan_and_31_jan_is_30', () => {
    // Given today 1 Jan 2026 and billing day 31
    const r = AW.nextDue({ y: 2026, m: 0, d: 1 }, sub(31), []);
    // When calculated / Then 30 days
    assert.equal(r.daysUntil, 30);
    assert.equal(AW.daysBetween({ y: 2026, m: 0, d: 1 }, { y: 2026, m: 0, d: 31 }), 30);
  });

  test('test_A9_daysBetween_across_months_years_and_dst', () => {
    // Given spans across month, year, leap day and a DST change
    // When counted / Then whole days
    assert.equal(AW.daysBetween({ y: 2026, m: 11, d: 20 }, { y: 2027, m: 0, d: 5 }), 16);
    assert.equal(AW.daysBetween({ y: 2028, m: 1, d: 28 }, { y: 2028, m: 2, d: 1 }), 2);
    assert.equal(AW.daysBetween({ y: 2026, m: 2, d: 28 }, { y: 2026, m: 2, d: 30 }), 2);
    assert.equal(AW.daysBetween({ y: 2026, m: 0, d: 5 }, { y: 2026, m: 0, d: 5 }), 0);
    assert.equal(AW.daysBetween({ y: 2026, m: 0, d: 6 }, { y: 2026, m: 0, d: 5 }), -1);
  });

  test('test_A9_labels', () => {
    // Given day counts / When labelled / Then the agreed text
    assert.equal(AW.dueLabel(0), 'Due today');
    assert.equal(AW.dueLabel(1), 'Due tomorrow');
    assert.equal(AW.dueLabel(2), 'Due in 2 days');
    assert.equal(AW.dueLabel(30), 'Due in 30 days');
  });

  test('test_A9_formatDate_and_formatMonth', () => {
    // Given dates / When formatted / Then readable text without time zones
    assert.equal(AW.formatDate({ y: 2027, m: 0, d: 5 }), '5 January 2027');
    assert.equal(AW.formatDate({ y: 2028, m: 1, d: 29 }), '29 February 2028');
    assert.equal(AW.formatMonth({ y: 2027, m: 0 }), 'January 2027');
    assert.equal(AW.formatMonth({ y: 2026, m: 11 }), 'December 2026');
  });

  // ---------- A10 ----------

  test('test_A10_this_month_paid_moves_to_next_month', () => {
    // Given billing day 15, today 7 Dec 2026, December paid
    const r = AW.nextDue({ y: 2026, m: 11, d: 7 }, sub(15), [pay(2026, 11)]);
    // When calculated / Then 15 Jan 2027
    assert.deepEqual(r.date, { y: 2027, m: 0, d: 15 });
    assert.deepEqual(r.month, { y: 2027, m: 0 });
    assert.equal(r.daysUntil, 39);
  });

  test('test_A10_three_months_paid_across_year_boundary', () => {
    // Given billing day 5, today 1 Nov 2026, Nov, Dec 2026 and Jan 2027 paid
    const payments = [pay(2027, 0), pay(2026, 10), pay(2026, 11)];
    // When calculated / Then 5 Feb 2027
    const r = AW.nextDue({ y: 2026, m: 10, d: 1 }, sub(5), payments);
    assert.deepEqual(r.date, { y: 2027, m: 1, d: 5 });
  });

  test('test_A10_past_month_payment_does_not_move_due_date', () => {
    // Given billing day 15, today 7 Dec 2026, only October paid
    const r = AW.nextDue({ y: 2026, m: 11, d: 7 }, sub(15), [pay(2026, 9)]);
    // When calculated / Then still 15 Dec 2026
    assert.deepEqual(r.date, { y: 2026, m: 11, d: 15 });
  });

  test('test_A10_december_paid_on_1_dec_moves_to_5_jan', () => {
    // Given billing day 5, December 2026 paid on 1 Dec, today 1 Dec
    const p = pay(2026, 11);
    p.paidOn = { y: 2026, m: 11, d: 1 };
    const r = AW.nextDue({ y: 2026, m: 11, d: 1 }, sub(5), [p]);
    // When calculated / Then 5 Jan 2027
    assert.deepEqual(r.date, { y: 2027, m: 0, d: 5 });
    assert.equal(r.daysUntil, 35);
  });

  test('test_A10_paid_month_uses_clamped_day_in_next_month', () => {
    // Given billing day 31, today 10 Jan 2026, January paid
    // When calculated / Then 28 Feb 2026
    const r = AW.nextDue({ y: 2026, m: 0, d: 10 }, sub(31), [pay(2026, 0)]);
    assert.deepEqual(r.date, { y: 2026, m: 1, d: 28 });
  });

  test('test_A10_isMonthPaid', () => {
    // Given payments / When checked / Then only matching months are paid
    const payments = [pay(2026, 11)];
    assert.equal(AW.isMonthPaid(payments, { y: 2026, m: 11 }), true);
    assert.equal(AW.isMonthPaid(payments, { y: 2027, m: 11 }), false);
    assert.equal(AW.isMonthPaid(payments, { y: 2026, m: 10 }), false);
    // and missing or non-array payments are never paid
    for (const bad of [undefined, null, 'x', {}, 42]) {
      assert.equal(AW.isMonthPaid(bad, { y: 2026, m: 11 }), false, String(bad));
    }
    // and broken entries are ignored
    assert.equal(AW.isMonthPaid([null, {}, 'x'], { y: 2026, m: 11 }), false);
  });

  test('test_A10_non_array_payments_do_not_throw', () => {
    // Given payments that are not an array
    for (const bad of [undefined, null, 'x', {}]) {
      // When nextDue and overdue run / Then no throw and no skipping
      const r = AW.nextDue({ y: 2026, m: 11, d: 7 }, sub(15), bad);
      assert.deepEqual(r.date, { y: 2026, m: 11, d: 15 });
      assert.doesNotThrow(() => AW.overdue({ y: 2026, m: 11, d: 7 }, sub(15), bad));
    }
  });

  // ---------- A11 ----------

  test('test_A11_unpaid_previous_month_is_overdue', () => {
    // Given billing day 5, created October 2026, November unpaid, today 3 Dec
    const s = sub(5, { y: 2026, m: 9, d: 1 });
    // When overdue is checked
    const r = AW.overdue({ y: 2026, m: 11, d: 3 }, s, []);
    // Then November is overdue by 28 days
    assert.deepEqual(r.month, { y: 2026, m: 10 });
    assert.deepEqual(r.date, { y: 2026, m: 10, d: 5 });
    assert.equal(r.daysLate, 28);
  });

  test('test_A11_due_today_is_not_overdue_for_this_month', () => {
    // Given billing day 5, today 5 Dec, December unpaid, November paid
    const s = sub(5, { y: 2026, m: 9, d: 1 });
    // When checked / Then no warning (today's due date has not passed)
    assert.equal(AW.overdue({ y: 2026, m: 11, d: 5 }, s, [pay(2026, 10)]), null);
    // and if November is unpaid the warning is about November, not December
    const r = AW.overdue({ y: 2026, m: 11, d: 5 }, s, []);
    assert.deepEqual(r.month, { y: 2026, m: 10 });
  });

  test('test_A11_day_after_due_is_overdue_one_day', () => {
    // Given billing day 5, today 6 Dec, December unpaid
    const s = sub(5, { y: 2026, m: 9, d: 1 });
    // When checked / Then December is 1 day late
    const r = AW.overdue({ y: 2026, m: 11, d: 6 }, s, []);
    assert.deepEqual(r.month, { y: 2026, m: 11 });
    assert.deepEqual(r.date, { y: 2026, m: 11, d: 5 });
    assert.equal(r.daysLate, 1);
  });

  test('test_A11_created_after_due_date_no_warning', () => {
    // Given billing day 5, created 7 Dec 2026, today 7 Dec
    // When checked / Then no warning (it did not exist on 5 Dec)
    assert.equal(AW.overdue({ y: 2026, m: 11, d: 7 }, sub(5, { y: 2026, m: 11, d: 7 }), []), null);
  });

  test('test_A11_created_on_due_day_is_overdue_next_day', () => {
    // Given billing day 5, created 5 Dec 2026, today 6 Dec, unpaid
    const r = AW.overdue({ y: 2026, m: 11, d: 6 }, sub(5, { y: 2026, m: 11, d: 5 }), []);
    // When checked / Then December is overdue
    assert.ok(r);
    assert.deepEqual(r.month, { y: 2026, m: 11 });
    assert.equal(r.daysLate, 1);
  });

  test('test_A11_created_day_after_due_no_warning', () => {
    // Given billing day 5, created 6 Dec 2026, today 6 Dec
    // When checked / Then no warning
    assert.equal(AW.overdue({ y: 2026, m: 11, d: 6 }, sub(5, { y: 2026, m: 11, d: 6 }), []), null);
  });

  test('test_A11_january_looks_back_to_december_previous_year', () => {
    // Given billing day 5, created 2026, today 3 Jan 2027, December 2026 unpaid
    const r = AW.overdue({ y: 2027, m: 0, d: 3 }, sub(5, { y: 2026, m: 0, d: 1 }), []);
    // When checked / Then December 2026 is overdue by 29 days
    assert.deepEqual(r.month, { y: 2026, m: 11 });
    assert.deepEqual(r.date, { y: 2026, m: 11, d: 5 });
    assert.equal(r.daysLate, 29);
  });

  test('test_A11_paid_month_no_warning', () => {
    // Given billing day 5, today 3 Dec, November paid
    // When checked / Then no warning
    const s = sub(5, { y: 2026, m: 9, d: 1 });
    assert.equal(AW.overdue({ y: 2026, m: 11, d: 3 }, s, [pay(2026, 10)]), null);
  });

  test('test_A11_only_most_recent_due_date_counts', () => {
    // Given billing day 5, created January, October unpaid, November paid, today 3 Dec
    const s = sub(5, { y: 2026, m: 0, d: 1 });
    // When checked / Then no warning (only the most recent due date counts)
    assert.equal(AW.overdue({ y: 2026, m: 11, d: 3 }, s, [pay(2026, 10)]), null);
  });

  test('test_A11_clamped_due_date_in_february', () => {
    // Given billing day 31, created January 2026, today 1 Mar 2026, February unpaid
    const r = AW.overdue({ y: 2026, m: 2, d: 1 }, sub(31), []);
    // When checked / Then February (due 28 Feb) is 1 day late
    assert.deepEqual(r.date, { y: 2026, m: 1, d: 28 });
    assert.equal(r.daysLate, 1);
  });

  // ---------- no subscription ----------

  test('test_A7_A11_no_subscription_gives_null', () => {
    // Given no subscription
    for (const s of [null, undefined]) {
      // When nextDue and overdue run / Then both are null
      assert.equal(AW.nextDue(TODAY, s, []), null);
      assert.equal(AW.overdue(TODAY, s, []), null);
    }
  });
});

// =====================================================================
describe('R2 Monthly bill (follow-up)', () => {
  test('test_A5_bill_is_null_when_not_finite', () => {
    // Given amps 1e200 and price 1e200 (product is Infinity)
    const s = { provider: 'Test generator', amps: 1e200, pricePerAmp: 1e200, currency: 'USD', billingDay: 15 };
    // When billed / Then no bill (null)
    assert.equal(AW.monthlyBill(s), null);
    assert.equal(AW.monthlyBill(Object.assign({}, s, { currency: 'LBP' })), null);
  });
});

// =====================================================================
describe('R4 Mark a month as paid', () => {
  // Today 7 December 2026: pay range is December 2025 - February 2027.
  const JAN_TODAY = { y: 2027, m: 0, d: 10 }; // 10 January 2027

  function keys(months) { return months.map(AW.monthKey); }

  function paidMonth(y, m, overrides) {
    return testPayment(Object.assign({
      id: 'test-' + AW.monthKey({ y, m }),
      month: { y, m },
      paidOn: { y: 2026, m: 11, d: 1 },
    }, overrides || {}));
  }

  // ---------- month keys ----------

  test('test_A12_month_key_round_trip', () => {
    // Given December 2026 as { y, m }
    // When converted to a key and back / Then "2026-12" and the same month
    assert.equal(AW.monthKey({ y: 2026, m: 11 }), '2026-12');
    assert.equal(AW.monthKey({ y: 2027, m: 0 }), '2027-01');
    assert.deepEqual(AW.parseMonthKey('2026-12'), { y: 2026, m: 11 });
    assert.deepEqual(AW.parseMonthKey('2027-01'), { y: 2027, m: 0 });
  });

  test('test_A12_bad_month_keys_give_null', () => {
    // Given malformed month keys
    for (const bad of ['2026-13', '2026-00', '2026-1', '', null, undefined, 'abc', '2026-12-01']) {
      // When parsed / Then null
      assert.equal(AW.parseMonthKey(bad), null, 'expected null for ' + String(bad));
    }
  });

  // ---------- A12 choices and range ----------

  test('test_A12_choices_are_12_back_to_2_ahead_crossing_the_year', () => {
    // Given today 7 December 2026 and no payments
    // When the month choices are listed
    const c = AW.paymentMonthChoices(TODAY, []);
    // Then 15 months, oldest first, December 2025 to February 2027
    assert.equal(c.length, 15);
    assert.equal(AW.monthKey(c[0]), '2025-12');
    assert.equal(AW.monthKey(c[14]), '2027-02');
    assert.deepEqual(keys(c), [
      '2025-12', '2026-01', '2026-02', '2026-03', '2026-04', '2026-05', '2026-06', '2026-07',
      '2026-08', '2026-09', '2026-10', '2026-11', '2026-12', '2027-01', '2027-02',
    ]);
  });

  test('test_A12_choices_in_january_start_january_of_previous_year', () => {
    // Given today 10 January 2027
    // When the month choices are listed
    const c = AW.paymentMonthChoices(JAN_TODAY, []);
    // Then January 2026 to March 2027
    assert.equal(c.length, 15);
    assert.equal(AW.monthKey(c[0]), '2026-01');
    assert.equal(AW.monthKey(c[14]), '2027-03');
  });

  test('test_A12_month_13_back_or_3_ahead_is_refused', () => {
    // Given a USD subscription and today 7 December 2026
    const state = savedState([]);
    for (const month of ['2025-11', '2027-03', '2020-06', '2030-01']) {
      // When paying a month outside the range
      const r = AW.validatePayment({ month, amount: '60' }, state.subscription, [], TODAY);
      // Then refused with the month error
      assert.equal(r.ok, false, month);
      assert.equal(r.value, null);
      assert.equal(r.errors.month, 'Month must be one of the listed months.');
    }
    // And the range edges are accepted
    for (const month of ['2025-12', '2027-02']) {
      assert.equal(AW.validatePayment({ month, amount: '60' }, state.subscription, [], TODAY).ok, true, month);
    }
  });

  test('test_A12_unparsable_month_is_refused', () => {
    // Given a subscription
    const state = savedState([]);
    for (const month of ['', 'abc', '2026-13', null]) {
      // When the month cannot be parsed / Then the month error is shown
      const r = AW.validatePayment({ month, amount: '60' }, state.subscription, [], TODAY);
      assert.equal(r.ok, false);
      assert.equal(r.errors.month, 'Month must be one of the listed months.');
    }
  });

  // ---------- A12 default month ----------

  test('test_A12_default_is_overdue_month', () => {
    // Given billing day 5, created October 2026, nothing paid, today 7 December 2026
    const state = savedState([], { billingDay: '5' }, { y: 2026, m: 9, d: 1 });
    // When the default month is chosen
    const d = AW.defaultPaymentMonth(TODAY, state.subscription, state.payments);
    // Then December 2026 (overdue since 5 Dec), not January (next bill)
    assert.deepEqual(AW.overdue(TODAY, state.subscription, []).month, { y: 2026, m: 11 });
    assert.deepEqual(d, { y: 2026, m: 11 });
  });

  test('test_A12_default_is_next_bill_month_when_nothing_overdue', () => {
    // Given billing day 15, created today 7 December 2026, nothing paid
    const state = savedState([]);
    // When the default month is chosen / Then December 2026 (due 15 Dec)
    assert.equal(AW.overdue(TODAY, state.subscription, []), null);
    assert.deepEqual(AW.defaultPaymentMonth(TODAY, state.subscription, []), { y: 2026, m: 11 });
    // And with December paid, the next bill month is January 2027
    const paid = [paidMonth(2026, 11)];
    assert.deepEqual(AW.defaultPaymentMonth(TODAY, state.subscription, paid), { y: 2027, m: 0 });
  });

  test('test_A12_default_falls_back_when_next_months_are_prepaid', () => {
    // Given December 2026, January and February 2027 already paid (next bill is March 2027, outside range)
    const paid = [paidMonth(2026, 11), paidMonth(2027, 0), paidMonth(2027, 1)];
    const state = savedState(paid);
    // When the default month is chosen
    const d = AW.defaultPaymentMonth(TODAY, state.subscription, paid);
    // Then the latest choice before it: November 2026
    assert.deepEqual(d, { y: 2026, m: 10 });
  });

  test('test_A12_default_is_null_when_every_month_is_paid_or_no_subscription', () => {
    // Given every month from December 2025 to February 2027 is paid
    const paid = AW.paymentMonthChoices(TODAY, []).map((mo) => paidMonth(mo.y, mo.m));
    const state = savedState(paid);
    // When choices and default are computed / Then none
    assert.deepEqual(AW.paymentMonthChoices(TODAY, paid), []);
    assert.equal(AW.defaultPaymentMonth(TODAY, state.subscription, paid), null);
    // And with no subscription the default is null
    assert.equal(AW.defaultPaymentMonth(TODAY, null, []), null);
  });

  test('test_A12_billing_day_31_on_30_april_defaults_to_april', () => {
    // Given billing day 31, created and today 30 April 2026 (April due date clamps to 30)
    const today = { y: 2026, m: 3, d: 30 };
    const state = savedState([], { billingDay: '31' }, today);
    // When the default month is chosen / Then April 2026
    assert.deepEqual(AW.defaultPaymentMonth(today, state.subscription, []), { y: 2026, m: 3 });
  });

  // ---------- A12 saving a payment ----------

  test('test_A12_payment_is_saved_with_paid_on_today', () => {
    // Given a USD subscription and no payments
    const state = savedState([]);
    const v = AW.validatePayment({ month: '2026-12', amount: '60' }, state.subscription, [], TODAY);
    assert.equal(v.ok, true);
    assert.deepEqual(v.value, { month: { y: 2026, m: 11 }, amount: 60, currency: 'USD' });
    // When the payment is added
    const r = AW.addPayment(state, v.value, TODAY);
    // Then it is saved, dated today, with a readable id, and the input state is not changed
    assert.equal(r.ok, true);
    assert.deepEqual(r.payment, {
      id: 'pay-2026-12', month: { y: 2026, m: 11 }, amount: 60, currency: 'USD', paidOn: { y: 2026, m: 11, d: 7 },
    });
    assert.equal(r.state.payments.length, 1);
    assert.deepEqual(r.state.payments[0], r.payment);
    assert.equal(r.state.subscription, state.subscription);
    assert.equal(state.payments.length, 0, 'input state not mutated');
    assert.notEqual(r.state, state);
  });

  test('test_A12_amount_is_rounded_for_currency', () => {
    // Given a USD subscription / When "8.325" is entered / Then 8.33
    const usd = savedState([]);
    const r1 = AW.validatePayment({ month: '2026-12', amount: '8.325' }, usd.subscription, [], TODAY);
    assert.equal(r1.ok, true);
    assert.equal(r1.value.amount, 8.33);
    // Given an LBP subscription / When "150000.6" is entered / Then 150001
    const lbp = savedState([], { currency: 'LBP', pricePerAmp: '100000' });
    const r2 = AW.validatePayment({ month: '2026-12', amount: '150000.6' }, lbp.subscription, [], TODAY);
    assert.equal(r2.ok, true);
    assert.equal(r2.value.amount, 150001);
    assert.equal(r2.value.currency, 'LBP');
  });

  test('test_A12_currency_comes_from_subscription_and_old_payments_keep_theirs', () => {
    // Given a USD subscription with November paid in USD
    let state = savedState([]);
    const v1 = AW.validatePayment({ month: '2026-11', amount: '60' }, state.subscription, state.payments, TODAY);
    state = AW.addPayment(state, v1.value, TODAY).state;
    // When the currency is changed to LBP and December is paid
    const changed = AW.validateSubscription(validForm({ currency: 'LBP', pricePerAmp: '100000' }));
    state = AW.saveSubscription(state, changed.value, TODAY);
    const v2 = AW.validatePayment({ month: '2026-12', amount: '500000' }, state.subscription, state.payments, TODAY);
    state = AW.addPayment(state, v2.value, TODAY).state;
    // Then the new payment is LBP and the old one stays USD
    const byId = Object.fromEntries(state.payments.map((p) => [p.id, p]));
    assert.equal(byId['pay-2026-11'].currency, 'USD');
    assert.equal(byId['pay-2026-11'].amount, 60);
    assert.equal(byId['pay-2026-12'].currency, 'LBP');
    assert.equal(byId['pay-2026-12'].amount, 500000);
  });

  test('test_A12_no_subscription_gives_form_error', () => {
    // Given no subscription
    for (const s of [null, undefined]) {
      // When a payment is validated / Then a form error and no value
      const r = AW.validatePayment({ month: '2026-12', amount: '60' }, s, [], TODAY);
      assert.equal(r.ok, false);
      assert.equal(r.value, null);
      assert.ok(r.errors.form);
    }
    // And addPayment refuses with the same state
    const empty = AW.createEmptyState();
    const r = AW.addPayment(empty, { month: { y: 2026, m: 11 }, amount: 60, currency: 'USD' }, TODAY);
    assert.equal(r.ok, false);
    assert.ok(r.error);
    assert.equal(r.state, empty);
  });

  // ---------- A13 ----------

  test('test_A13_month_cannot_be_paid_twice', () => {
    // Given December 2026 already paid
    const state = savedState([paidMonth(2026, 11)]);
    // When December is validated again / Then refused with "already paid"
    const v = AW.validatePayment({ month: '2026-12', amount: '60' }, state.subscription, state.payments, TODAY);
    assert.equal(v.ok, false);
    assert.equal(v.value, null);
    assert.equal(v.errors.month, 'That month is already paid.');
    // When addPayment is called anyway / Then refused and the state is unchanged
    const r = AW.addPayment(state, { month: { y: 2026, m: 11 }, amount: 60, currency: 'USD' }, TODAY);
    assert.equal(r.ok, false);
    assert.match(r.error, /already paid/);
    assert.equal(r.state, state);
    assert.equal(state.payments.length, 1);
  });

  test('test_A13_paid_month_is_removed_from_choices', () => {
    // Given November 2026 paid
    const paid = [paidMonth(2026, 10)];
    // When the choices are listed / Then 14 months without November 2026
    const c = keys(AW.paymentMonthChoices(TODAY, paid));
    assert.equal(c.length, 14);
    assert.ok(!c.includes('2026-11'));
    assert.ok(c.includes('2026-10') && c.includes('2026-12'));
  });

  // ---------- A14 ----------

  test('test_A14_amount_must_be_greater_than_zero', () => {
    // Given a USD subscription
    const usd = savedState([]);
    const cases = [
      ['0', 'Amount must be greater than 0.'],
      ['-5', 'Amount must be greater than 0.'],
      ['0.004', 'Amount must be greater than 0.'],
      ['', 'Amount must be a number.'],
      ['abc', 'Amount must be a number.'],
      ['12,5', 'Amount must be a number.'],
    ];
    for (const [amount, msg] of cases) {
      // When the amount is entered / Then refused with an error naming Amount
      const r = AW.validatePayment({ month: '2026-12', amount }, usd.subscription, [], TODAY);
      assert.equal(r.ok, false, 'amount ' + JSON.stringify(amount));
      assert.equal(r.value, null);
      assert.equal(r.errors.amount, msg, 'amount ' + JSON.stringify(amount));
      assert.match(r.errors.amount, /Amount/);
      assert.equal(r.errors.month, undefined, 'month is valid');
    }
    // Given an LBP subscription / When "0.4" is entered / Then it rounds to 0 and is refused
    const lbp = savedState([], { currency: 'LBP', pricePerAmp: '100000' });
    const r = AW.validatePayment({ month: '2026-12', amount: '0.4' }, lbp.subscription, [], TODAY);
    assert.equal(r.ok, false);
    assert.equal(r.errors.amount, 'Amount must be greater than 0.');
  });

  test('test_A14_empty_form_reports_month_and_amount', () => {
    // Given a subscription / When the form is empty / Then both fields have errors
    const state = savedState([]);
    const r = AW.validatePayment({}, state.subscription, [], TODAY);
    assert.equal(r.ok, false);
    assert.ok(r.errors.month);
    assert.ok(r.errors.amount);
  });

  // ---------- A15 ----------

  test('test_A15_delete_removes_only_that_payment', () => {
    // Given November and December 2026 paid
    const nov = paidMonth(2026, 10, { id: 'pay-2026-11' });
    const dec = paidMonth(2026, 11, { id: 'pay-2026-12' });
    const state = savedState([nov, dec]);
    // When December is deleted
    const r = AW.deletePayment(state, 'pay-2026-12');
    // Then only November remains (unchanged) and the input state is not mutated
    assert.equal(r.ok, true);
    assert.deepEqual(r.state.payments, [nov]);
    assert.equal(r.state.subscription, state.subscription);
    assert.equal(state.payments.length, 2);
    // And December is offered again and can be paid
    assert.ok(keys(AW.paymentMonthChoices(TODAY, r.state.payments)).includes('2026-12'));
    const v = AW.validatePayment({ month: '2026-12', amount: '60' }, r.state.subscription, r.state.payments, TODAY);
    assert.equal(v.ok, true);
  });

  test('test_A15_unknown_id_is_refused', () => {
    // Given one payment
    const state = savedState([paidMonth(2026, 10, { id: 'pay-2026-11' })]);
    // When an unknown id is deleted / Then ok is false and the state is the same
    const r = AW.deletePayment(state, 'pay-1999-01');
    assert.equal(r.ok, false);
    assert.equal(r.state, state);
    assert.equal(state.payments.length, 1);
  });

  test('test_A15_ids_stay_unique_after_pay_delete_pay', () => {
    // Given an empty subscription
    let state = savedState([]);
    const pay = (month) => {
      const v = AW.validatePayment({ month, amount: '60' }, state.subscription, state.payments, TODAY);
      assert.equal(v.ok, true, month);
      const r = AW.addPayment(state, v.value, TODAY);
      assert.equal(r.ok, true);
      state = r.state;
      return r.payment;
    };
    // When December and November are paid, December deleted, then December paid again
    const first = pay('2026-12');
    pay('2026-11');
    state = AW.deletePayment(state, first.id).state;
    pay('2026-12');
    // Then all ids are unique and December is paid once
    const ids = state.payments.map((p) => p.id);
    assert.equal(new Set(ids).size, ids.length);
    assert.equal(state.payments.filter((p) => AW.monthKey(p.month) === '2026-12').length, 1);
  });

  test('test_A15_make_payment_id_adds_suffix_when_taken', () => {
    // Given ids "pay-2026-12" and "pay-2026-12-2" exist (e.g. an older record)
    const month = { y: 2026, m: 11 };
    // When a new id is made / Then the next free suffix is used
    assert.equal(AW.makePaymentId([], month), 'pay-2026-12');
    assert.equal(AW.makePaymentId([{ id: 'pay-2026-12' }], month), 'pay-2026-12-2');
    assert.equal(AW.makePaymentId([{ id: 'pay-2026-12' }, { id: 'pay-2026-12-2' }], month), 'pay-2026-12-3');
  });

  // ---------- ordering helper (used by R5 history) ----------

  test('test_A16_payments_newest_first_sorted_copy', () => {
    // Given payments in mixed order
    const a = paidMonth(2026, 10, { id: 'b', paidOn: { y: 2026, m: 10, d: 1 } });
    const b = paidMonth(2026, 11, { id: 'a', paidOn: { y: 2026, m: 11, d: 1 } });
    const c = paidMonth(2026, 10, { id: 'c', paidOn: { y: 2026, m: 10, d: 20 } });
    const d = paidMonth(2026, 10, { id: 'a', paidOn: { y: 2026, m: 10, d: 1 } });
    const input = [a, b, c, d];
    // When sorted / Then month desc, then paidOn desc, then id; input unchanged
    const out = AW.paymentsNewestFirst(input);
    assert.deepEqual(out, [b, c, d, a]);
    assert.deepEqual(input, [a, b, c, d]);
  });
});

describe('R4 Mark a month as paid (follow-up)', () => {
  const DEC = { y: 2026, m: 11 };

  test('test_A12_add_payment_refuses_zero_negative_nan_or_non_number_amount', () => {
    // Given a saved subscription for "Test generator" with no payments
    const state = savedState([]);
    const before = JSON.stringify(state);
    for (const bad of [0, -5, NaN, '60', null, undefined, Infinity]) {
      // When addPayment is called with an invalid amount
      const r = AW.addPayment(state, { month: DEC, amount: bad, currency: 'USD' }, TODAY);
      // Then it is refused with the amount error and the same state
      assert.equal(r.ok, false, 'expected refusal for ' + String(bad));
      assert.equal(r.error, 'Amount must be greater than 0.', 'error for ' + String(bad));
      assert.equal(r.state, state, 'same state object for ' + String(bad));
    }
    assert.equal(JSON.stringify(state), before);
  });

  test('test_A15_delete_payment_without_subscription_gives_null_subscription', () => {
    // Given a state with no subscription but one payment
    const state = { version: 1, subscription: undefined, payments: [testPayment({ id: 'test-del' })] };
    // When that payment is deleted
    const r = AW.deletePayment(state, 'test-del');
    // Then it succeeds and subscription is null, not undefined
    assert.equal(r.ok, true);
    assert.strictEqual(r.state.subscription, null);
    assert.deepEqual(r.state.payments, []);
  });

  test('test_A12_amount_input_value_usd_has_two_decimals', () => {
    // Given USD amounts / When formatted for the amount field / Then 2 decimals
    assert.equal(AW.amountInputValue(8.3, 'USD'), '8.30');
    assert.equal(AW.amountInputValue(120, 'USD'), '120.00');
  });

  test('test_A12_amount_input_value_lbp_whole_without_separators', () => {
    // Given 150000 LBP / When formatted for the amount field / Then no separators, no decimals
    assert.equal(AW.amountInputValue(150000, 'LBP'), '150000');
  });

  test('test_A12_amount_input_value_rounds_like_round_money', () => {
    // Given 8.325 USD (float stored as 8.32499...) / When formatted / Then "8.33"
    assert.equal(AW.amountInputValue(8.325, 'USD'), '8.33');
    assert.equal(AW.amountInputValue(8.325, 'USD'), AW.roundMoney(8.325, 'USD').toFixed(2));
  });
});

describe('R5 Payment history', () => {
  function pay(y, m, overrides) {
    return testPayment(Object.assign({
      id: 'test-' + AW.monthKey({ y, m }),
      month: { y, m },
      paidOn: { y, m, d: 16 },
    }, overrides || {}));
  }

  // ---------- A16: newest month first ----------

  test('test_A16_newest_month_first_across_year_boundary', () => {
    // Given payments for December 2026 and January 2027 (stored oldest first)
    const dec = pay(2026, 11);
    const jan = pay(2027, 0);
    // When ordered for the history
    const out = AW.paymentsNewestFirst([dec, jan]);
    // Then January 2027 comes before December 2026
    assert.deepEqual(out, [jan, dec]);
  });

  test('test_A16_orders_by_bill_month_even_if_older_month_paid_later', () => {
    // Given October 2026 paid on 20 November and November 2026 paid on 1 November
    const oct = pay(2026, 9, { paidOn: { y: 2026, m: 10, d: 20 } });
    const nov = pay(2026, 10, { paidOn: { y: 2026, m: 10, d: 1 } });
    // When ordered
    const out = AW.paymentsNewestFirst([oct, nov]);
    // Then November (the newer bill month) is first
    assert.deepEqual(out, [nov, oct]);
  });

  test('test_A16_same_month_ties_broken_by_latest_payment_date', () => {
    // Given two November 2026 entries paid on different days
    const early = pay(2026, 10, { id: 'test-x', paidOn: { y: 2026, m: 10, d: 2 } });
    const late = pay(2026, 10, { id: 'test-y', paidOn: { y: 2026, m: 10, d: 25 } });
    // When ordered / Then the later payment date first
    assert.deepEqual(AW.paymentsNewestFirst([early, late]), [late, early]);
  });

  test('test_A16_history_does_not_mutate_input', () => {
    // Given an array of payments
    const input = [pay(2026, 9), pay(2027, 0), pay(2026, 11)];
    const snapshot = JSON.parse(JSON.stringify(input));
    const order = input.slice();
    // When ordered
    const out = AW.paymentsNewestFirst(input);
    // Then a new array is returned and the input is unchanged
    assert.notEqual(out, input);
    assert.deepEqual(input, order);
    assert.deepEqual(JSON.parse(JSON.stringify(input)), snapshot);
  });

  test('test_A16_each_item_keeps_amount_date_and_currency', () => {
    // Given a USD payment and a later LBP payment (after a currency change)
    const usd = pay(2026, 9, { amount: 60, currency: 'USD' });
    const lbp = pay(2026, 10, { amount: 150000, currency: 'LBP' });
    // When ordered
    const out = AW.paymentsNewestFirst([usd, lbp]);
    // Then each item keeps its own month, amount, payment date and currency
    assert.equal(out[0].currency, 'LBP');
    assert.equal(out[0].amount, 150000);
    assert.deepEqual(out[0].paidOn, { y: 2026, m: 10, d: 16 });
    assert.equal(out[1].currency, 'USD');
    assert.equal(out[1].amount, 60);
    assert.deepEqual(out[1].month, { y: 2026, m: 9 });
  });

  test('test_A16_non_array_gives_empty_history', () => {
    // Given no payments array / When ordered / Then []
    assert.deepEqual(AW.paymentsNewestFirst(undefined), []);
    assert.deepEqual(AW.paymentsNewestFirst(null), []);
  });

  // ---------- A17: totals ----------

  const ZERO = { USD: 0, LBP: 0 };

  test('test_A17_no_payments_gives_zero_totals', () => {
    // Given an empty list or a non-array
    for (const input of [[], undefined, null, 'x', {}]) {
      // When totalled for 2026 / Then all zeros
      assert.deepEqual(AW.paymentTotals(input, 2026),
        { year: 2026, thisYear: ZERO, overall: ZERO }, 'for ' + JSON.stringify(input));
    }
  });

  test('test_A17_this_year_and_overall_usd', () => {
    // Given a 60 USD payment for November 2026 and a 55 USD payment for November 2025
    const payments = [pay(2026, 10, { amount: 60 }), pay(2025, 10, { amount: 55 })];
    // When totalled for 2026
    const t = AW.paymentTotals(payments, 2026);
    // Then this year 60 USD, overall 115 USD
    assert.deepEqual(t, { year: 2026, thisYear: { USD: 60, LBP: 0 }, overall: { USD: 115, LBP: 0 } });
  });

  test('test_A17_this_year_is_by_bill_month_not_payment_date', () => {
    // Given the December 2026 bill paid on 5 January 2027
    const payments = [pay(2026, 11, { amount: 60, paidOn: { y: 2027, m: 0, d: 5 } })];
    // When totalled for 2026 / Then it counts for 2026
    assert.deepEqual(AW.paymentTotals(payments, 2026).thisYear, { USD: 60, LBP: 0 });
    // When totalled for 2027 / Then this year is 0 but overall still 60
    const t27 = AW.paymentTotals(payments, 2027);
    assert.deepEqual(t27.thisYear, ZERO);
    assert.deepEqual(t27.overall, { USD: 60, LBP: 0 });
  });

  test('test_A17_usd_and_lbp_kept_separate_after_currency_change', () => {
    // Given October 2026 paid in USD and November 2026 paid in LBP
    const payments = [
      pay(2026, 9, { amount: 60, currency: 'USD' }),
      pay(2026, 10, { amount: 150000, currency: 'LBP' }),
    ];
    // When totalled / Then each currency has its own total, never mixed
    const t = AW.paymentTotals(payments, 2026);
    assert.deepEqual(t.thisYear, { USD: 60, LBP: 150000 });
    assert.deepEqual(t.overall, { USD: 60, LBP: 150000 });
  });

  test('test_A17_usd_sum_has_no_float_noise', () => {
    // Given 0.1 USD and 0.2 USD payments
    const payments = [pay(2026, 9, { amount: 0.1 }), pay(2026, 10, { amount: 0.2 })];
    // When totalled / Then exactly 0.3
    const t = AW.paymentTotals(payments, 2026);
    assert.equal(t.thisYear.USD, 0.3);
    assert.equal(t.overall.USD, 0.3);
  });

  test('test_A17_lbp_sums_are_whole', () => {
    // Given LBP payments of 150000 and 89500
    const payments = [
      pay(2026, 9, { amount: 150000, currency: 'LBP' }),
      pay(2026, 10, { amount: 89500, currency: 'LBP' }),
    ];
    // When totalled / Then 239500, a whole number
    const t = AW.paymentTotals(payments, 2026);
    assert.equal(t.overall.LBP, 239500);
    assert.ok(Number.isInteger(t.overall.LBP));
  });

  test('test_A17_invalid_entries_are_ignored', () => {
    // Given one valid payment plus broken entries
    const payments = [
      pay(2026, 10, { amount: 60 }),
      null,
      'junk',
      pay(2026, 9, { amount: -5 }),
      pay(2026, 8, { amount: 0 }),
      pay(2026, 7, { amount: '40' }),
      pay(2026, 6, { currency: 'EUR' }),
      pay(2026, 5, { month: { y: 2026, m: 12 } }),
      pay(2026, 4, { id: '' }),
      pay(2026, 3, { paidOn: { y: 2026, m: 1, d: 30 } }),
    ];
    // When totalled / Then only the valid 60 USD counts
    assert.deepEqual(AW.paymentTotals(payments, 2026),
      { year: 2026, thisYear: { USD: 60, LBP: 0 }, overall: { USD: 60, LBP: 0 } });
  });

  test('test_A17_totals_do_not_mutate_input', () => {
    // Given payments
    const input = [pay(2026, 10, { amount: 60 }), pay(2025, 10, { amount: 0.1 })];
    const snapshot = JSON.parse(JSON.stringify(input));
    // When totalled / Then input unchanged
    AW.paymentTotals(input, 2026);
    assert.deepEqual(JSON.parse(JSON.stringify(input)), snapshot);
    assert.equal(input.length, 2);
  });

  // ---------- A17: display lines ----------

  test('test_A17_total_lines_usd_then_lbp', () => {
    // Given totals with both currencies
    const t = AW.paymentTotals([
      pay(2026, 9, { amount: 1234.5, currency: 'USD' }),
      pay(2026, 10, { amount: 1500000, currency: 'LBP' }),
    ], 2026);
    // When turned into lines / Then USD first, then LBP, via formatMoney
    assert.deepEqual(AW.totalLines(t.thisYear, t.overall), ['1,234.50 USD', '1,500,000 LBP']);
    assert.deepEqual(AW.totalLines(t.overall, t.overall), ['1,234.50 USD', '1,500,000 LBP']);
  });

  test('test_A17_total_lines_only_currencies_with_payments', () => {
    // Given only USD payments
    const t = AW.paymentTotals([pay(2026, 10, { amount: 60 })], 2026);
    // When turned into lines / Then no LBP line
    assert.deepEqual(AW.totalLines(t.thisYear, t.overall), ['60.00 USD']);
  });

  test('test_A17_total_lines_show_zero_for_currency_paid_only_in_other_years', () => {
    // Given a USD payment in 2025 and an LBP payment in 2025, totalled for 2026
    const t = AW.paymentTotals([
      pay(2025, 10, { amount: 55 }),
      pay(2025, 11, { amount: 150000, currency: 'LBP' }),
    ], 2026);
    // When this year's lines are built / Then honest zeros
    assert.deepEqual(AW.totalLines(t.thisYear, t.overall), ['0.00 USD', '0 LBP']);
  });

  test('test_A17_total_lines_empty_without_payments', () => {
    // Given no payments / When lines are built / Then []
    const t = AW.paymentTotals([], 2026);
    assert.deepEqual(AW.totalLines(t.thisYear, t.overall), []);
    assert.deepEqual(AW.totalLines(t.overall, t.overall), []);
  });
});

// ---------- R6 Privacy and reset ----------

const fs = require('node:fs');
const path = require('node:path');

// Reads an app file (never a test file) relative to the repo root.
function readAppFile(rel) {
  return fs.readFileSync(path.join(__dirname, '..', rel), 'utf8');
}

function appJsFiles() {
  return fs.readdirSync(path.join(__dirname, '..', 'js'))
    .filter((f) => f.endsWith('.js'))
    .map((f) => 'js/' + f);
}

// The files A19 scans: the page, its stylesheet and its scripts, plus the
// service worker and the manifest, which the page also loads (R9). Not tests/.
function scannedFiles() {
  return ['index.html', 'css/style.css', 'sw.js', 'manifest.json'].concat(appJsFiles());
}

// True for relative paths like "css/a.css", "./x", "../x" (no scheme, no leading /).
function isRelativeUrl(u) {
  return !/^[a-z][a-z0-9+.-]*:/i.test(u) && !u.startsWith('//') && !u.startsWith('/');
}

describe('R6 Privacy and reset', () => {
  test('test_A18_has_data_true_with_subscription', () => {
    // Given a state with a saved subscription and no payments
    const state = savedState([]);
    // When hasData is asked / Then true
    assert.equal(AW.hasData(state), true);
  });

  test('test_A18_has_data_true_with_payments_only', () => {
    // Given a state with payments but no subscription
    const state = { version: 1, subscription: null, payments: [testPayment()] };
    // When hasData is asked / Then true
    assert.equal(AW.hasData(state), true);
  });

  test('test_A18_has_data_true_with_subscription_and_payments', () => {
    // Given a subscription and a payment / When asked / Then true
    assert.equal(AW.hasData(savedState([testPayment()])), true);
  });

  test('test_A18_has_data_false_for_empty_or_bad_state', () => {
    // Given empty or malformed states
    const cases = [AW.createEmptyState(), null, undefined, 'ampwatch', 42, [],
      {}, { subscription: null, payments: [] }, { payments: 'not an array' }];
    for (const c of cases) {
      // When hasData is asked / Then false
      assert.equal(AW.hasData(c), false, 'hasData(' + JSON.stringify(c) + ')');
    }
  });

  test('test_A18_delete_message_with_0_payments', () => {
    // Given a subscription with no payments / When the message is built
    // Then it names only the subscription
    assert.equal(AW.deleteAllMessage(savedState([])),
      'Delete your subscription from this browser? This cannot be undone.');
  });

  test('test_A18_delete_message_with_1_payment', () => {
    // Given one payment / When the message is built / Then singular "payment"
    assert.equal(AW.deleteAllMessage(savedState([testPayment()])),
      'Delete your subscription and 1 payment from this browser? This cannot be undone.');
  });

  test('test_A18_delete_message_with_3_payments', () => {
    // Given three payments / When the message is built / Then plural "payments"
    const state = savedState([
      testPayment({ id: 'p1', month: { y: 2026, m: 8 } }),
      testPayment({ id: 'p2', month: { y: 2026, m: 9 } }),
      testPayment({ id: 'p3', month: { y: 2026, m: 10 } }),
    ]);
    assert.equal(AW.deleteAllMessage(state),
      'Delete your subscription and 3 payments from this browser? This cannot be undone.');
  });

  test('test_A18_new_subscription_after_reset_starts_today_and_is_not_overdue', () => {
    // Given an old subscription created long ago, then all data deleted (empty state)
    const old = savedState([], { billingDay: '1' }, { y: 2025, m: 0, d: 1 });
    assert.equal(AW.hasData(old), true);
    const reset = AW.createEmptyState();
    assert.equal(AW.hasData(reset), false);
    // When a new subscription is saved today (billing day 1, already past this month)
    const v = AW.validateSubscription(validForm({ billingDay: '1' }));
    const fresh = AW.saveSubscription(reset, v.value, TODAY);
    // Then createdOn is today, there are no payments, and nothing is overdue
    assert.deepEqual(fresh.subscription.createdOn, TODAY);
    assert.deepEqual(fresh.payments, []);
    assert.equal(AW.overdue(TODAY, fresh.subscription, fresh.payments), null);
  });

  test('test_A18_app_removes_only_its_own_key', () => {
    // Given the app script
    const src = readAppFile('js/app.js');
    // When scanned / Then it uses removeItem and never clears the whole origin's storage
    assert.ok(src.includes('removeItem('), 'js/app.js should call removeItem(');
    assert.ok(!src.includes('localStorage.clear('), 'js/app.js must not call localStorage.clear(');
  });

  test('test_A19_no_absolute_urls_in_app_files', () => {
    // Given the page, stylesheet and scripts
    for (const f of scannedFiles()) {
      const src = readAppFile(f);
      // When scanned / Then no http:// or https:// appears
      assert.ok(!src.includes('http://'), f + ' contains "http://"');
      assert.ok(!src.includes('https://'), f + ' contains "https://"');
    }
  });

  test('test_A19_scripts_and_links_are_relative', () => {
    // Given index.html
    const html = readAppFile('index.html');
    const scripts = [...html.matchAll(/<script\b[^>]*\bsrc\s*=\s*["']([^"']*)["']/gi)].map((m) => m[1]);
    const links = [...html.matchAll(/<link\b[^>]*\bhref\s*=\s*["']([^"']*)["']/gi)].map((m) => m[1]);
    assert.ok(scripts.length >= 2, 'expected the two app scripts');
    assert.ok(links.length >= 1, 'expected the stylesheet link');
    // When each src/href is checked / Then it is relative (only "data:," allowed otherwise)
    for (const u of scripts.concat(links)) {
      assert.ok(isRelativeUrl(u) || u === 'data:,', 'non-relative URL in index.html: ' + u);
    }
  });

  test('test_A19_no_embedding_tags_in_page', () => {
    // Given index.html / When scanned / Then no iframe, object, embed or base tags
    const html = readAppFile('index.html');
    for (const tag of ['iframe', 'object', 'embed', 'base']) {
      assert.ok(!new RegExp('<' + tag + '\\b', 'i').test(html), 'index.html contains <' + tag + '>');
    }
  });

  test('test_A19_css_loads_nothing_external', () => {
    // Given the stylesheet
    const css = readAppFile('css/style.css');
    // When scanned / Then no @import and every url() is relative or data:
    assert.ok(!/@import/i.test(css), 'css/style.css contains @import');
    const urls = [...css.matchAll(/url\(\s*["']?([^"')]*)["']?\s*\)/gi)].map((m) => m[1].trim());
    for (const u of urls) {
      assert.ok(isRelativeUrl(u) || /^data:/i.test(u), 'non-relative url() in css: ' + u);
    }
  });

  test('test_A19_js_makes_no_network_calls', () => {
    // Given every script in js/
    const banned = ['fetch(', 'XMLHttpRequest', 'sendBeacon', 'WebSocket', 'EventSource',
      'importScripts', 'new Image', 'import('];
    for (const f of appJsFiles()) {
      const src = readAppFile(f);
      // When scanned / Then none of the network APIs appear
      for (const b of banned) {
        assert.ok(!src.includes(b), f + ' contains "' + b + '"');
      }
    }
  });

  test('test_A19_content_security_policy_blocks_network', () => {
    // Given index.html
    const html = readAppFile('index.html');
    // When the CSP meta tag is found
    const m = html.match(/<meta\b[^>]*http-equiv\s*=\s*["']Content-Security-Policy["'][^>]*>/i);
    assert.ok(m, 'index.html has no Content-Security-Policy meta tag');
    const content = (m[0].match(/\bcontent\s*=\s*"([^"]*)"/i) || [])[1] || '';
    // Then it restricts loading to self and blocks connections and form posts
    for (const d of ["default-src 'self'", "connect-src 'none'", "form-action 'none'"]) {
      assert.ok(content.includes(d), 'CSP is missing ' + d);
    }
  });

  test('test_A19_no_innerHTML_in_js', () => {
    // Given every script in js/ / When scanned / Then no innerHTML (CLAUDE.md rule 3)
    for (const f of appJsFiles()) {
      assert.ok(!readAppFile(f).includes('innerHTML'), f + ' uses innerHTML');
    }
  });
});

describe('R5 Payment history (follow-up)', () => {
  test('test_A12_add_payment_without_subscription_fails_on_form', () => {
    // Given an empty state
    const r = AW.addPayment(AW.createEmptyState(),
      { month: { y: 2026, m: 11 }, amount: 60, currency: 'USD' }, TODAY);
    // When addPayment is called / Then it fails with field 'form'
    assert.equal(r.ok, false);
    assert.equal(r.field, 'form');
  });

  test('test_A13_add_payment_twice_fails_on_month', () => {
    // Given November 2026 already paid
    const state = savedState([testPayment()]);
    // When November is paid again
    const r = AW.addPayment(state, { month: { y: 2026, m: 10 }, amount: 60, currency: 'USD' }, TODAY);
    // Then it fails with field 'month' and the state is unchanged
    assert.equal(r.ok, false);
    assert.equal(r.field, 'month');
    assert.equal(r.state.payments.length, 1);
  });

  test('test_A12_amount_that_rounds_to_zero_is_refused', () => {
    // Given a subscription and an amount of 0.004 USD (rounds to 0.00)
    const state = savedState([]);
    // When added
    const r = AW.addPayment(state, { month: { y: 2026, m: 11 }, amount: 0.004, currency: 'USD' }, TODAY);
    // Then it is refused on the amount field and nothing is stored
    assert.equal(r.ok, false);
    assert.equal(r.field, 'amount');
    assert.equal(r.state.payments.length, 0);
  });

  test('test_A12_zero_and_negative_amounts_fail_on_amount', () => {
    // Given a subscription / When 0, negative or NaN amounts are added / Then field 'amount'
    for (const amount of [0, -5, NaN, Infinity]) {
      const r = AW.addPayment(savedState([]), { month: { y: 2026, m: 11 }, amount, currency: 'USD' }, TODAY);
      assert.equal(r.ok, false, 'amount ' + amount);
      assert.equal(r.field, 'amount', 'amount ' + amount);
    }
  });

  test('test_A12_stored_amount_is_rounded_usd', () => {
    // Given a subscription / When 8.325 USD is paid
    const r = AW.addPayment(savedState([]), { month: { y: 2026, m: 11 }, amount: 8.325, currency: 'USD' }, TODAY);
    // Then the stored amount is 8.33
    assert.equal(r.ok, true);
    assert.equal(r.payment.amount, 8.33);
    assert.equal(r.state.payments[0].amount, 8.33);
  });

  test('test_A12_stored_amount_is_rounded_lbp', () => {
    // Given an LBP subscription / When 150000.6 LBP is paid
    const state = savedState([], { currency: 'LBP', pricePerAmp: '30000' });
    const r = AW.addPayment(state, { month: { y: 2026, m: 11 }, amount: 150000.6, currency: 'LBP' }, TODAY);
    // Then the stored amount is a whole number
    assert.equal(r.ok, true);
    assert.equal(r.payment.amount, 150001);
  });
});

describe('R7 Yearly cost', () => {
  test('test_A20_yearly_cost_is_bill_times_twelve_usd', () => {
    // Given a saved subscription of 5 amps at 12 USD per amp (bill 60 USD)
    const state = savedState([]);
    assert.equal(AW.monthlyBill(state.subscription), 60);
    // When the yearly cost is calculated
    const year = AW.yearlyCost(state.subscription);
    // Then it is 12 monthly bills, shown with 2 decimals
    assert.equal(year, 720);
    assert.equal(AW.formatMoney(year, 'USD'), '720.00 USD');
  });

  test('test_A20_yearly_cost_rounds_like_the_bill_usd', () => {
    // Given 2.5 amps at 3.33 USD: the bill rounds to 8.33 USD (A6)
    const state = savedState([], { amps: '2.5', pricePerAmp: '3.33' });
    assert.equal(AW.monthlyBill(state.subscription), 8.33);
    // When the yearly cost is calculated
    // Then it is the rounded bill x 12, still at 2 decimals (not 99.9)
    assert.equal(AW.yearlyCost(state.subscription), 99.96);
    assert.equal(AW.formatMoney(AW.yearlyCost(state.subscription), 'USD'), '99.96 USD');
  });

  test('test_A20_yearly_cost_is_whole_pounds_lbp', () => {
    // Given 10 amps at 100000 LBP per amp (bill 1,000,000 LBP)
    const state = savedState([], { amps: '10', pricePerAmp: '100000', currency: 'LBP' });
    // When the yearly cost is calculated
    const year = AW.yearlyCost(state.subscription);
    // Then it is whole pounds, with no decimals (A6)
    assert.equal(year, 12000000);
    assert.equal(AW.formatMoney(year, 'LBP'), '12,000,000 LBP');
  });

  test('test_A20_yearly_cost_rounds_to_whole_pounds_lbp', () => {
    // Given a bill that is not a whole number of pounds before rounding
    const state = savedState([], { amps: '3', pricePerAmp: '0.5', currency: 'LBP' });
    // When the bill is rounded to whole pounds first (1.5 -> 2)
    assert.equal(AW.monthlyBill(state.subscription), 2);
    // Then the year is 12 of those whole pounds
    assert.equal(AW.yearlyCost(state.subscription), 24);
  });

  test('test_A21_yearly_cost_uses_new_values_after_edit', () => {
    // Given a saved subscription of 5 A x 12 USD (720 USD per year)
    const state = savedState([]);
    assert.equal(AW.yearlyCost(state.subscription), 720);
    // When the user edits it to 6 A x 15 USD
    const r = AW.validateSubscription(validForm({ amps: '6', pricePerAmp: '15' }));
    const next = AW.saveSubscription(state, r.value, TODAY);
    // Then the yearly cost uses the new values at once
    assert.equal(AW.yearlyCost(next.subscription), 1080);
  });

  test('test_A21_yearly_cost_follows_a_currency_change', () => {
    // Given a USD subscription
    const state = savedState([]);
    assert.equal(AW.formatMoney(AW.yearlyCost(state.subscription), 'USD'), '720.00 USD');
    // When the user switches it to LBP
    const r = AW.validateSubscription(validForm({ currency: 'LBP' }));
    const next = AW.saveSubscription(state, r.value, TODAY);
    // Then the estimate is shown in the new currency, with no decimals
    assert.equal(next.subscription.currency, 'LBP');
    assert.equal(AW.formatMoney(AW.yearlyCost(next.subscription), 'LBP'), '720 LBP');
  });

  test('test_A22_yearly_cost_is_independent_of_payments', () => {
    // Given a subscription with one payment already recorded
    const state = savedState([testPayment()]);
    // When the yearly cost is calculated
    // Then it is the estimate from the price, not money already paid (A22)
    assert.equal(AW.yearlyCost(state.subscription), 720);
    // And it is there before any payment exists at all
    assert.equal(AW.yearlyCost(savedState([]).subscription), 720);
  });

  test('test_A20_no_subscription_has_no_yearly_cost', () => {
    // Given there is no subscription yet (edge case in SPEC.md)
    // When the yearly cost is asked for
    // Then it is null, like the monthly bill, and nothing is shown
    assert.equal(AW.yearlyCost(null), null);
    assert.equal(AW.yearlyCost(undefined), null);
    assert.equal(AW.yearlyCost({}), null);
    assert.equal(AW.yearlyCost(AW.createEmptyState().subscription), null);
  });

  test('test_A20_absurd_values_give_null_not_infinity', () => {
    // Given an absurdly large amps x price (edge case: a very large yearly cost)
    const sub = {
      provider: 'Test generator', amps: 1e308, pricePerAmp: 1e308,
      currency: 'USD', billingDay: 15, createdOn: TODAY,
    };
    // When the yearly cost is calculated
    // Then it is null rather than Infinity, so the page never shows "Infinity"
    assert.equal(AW.yearlyCost(sub), null);
  });

  test('test_A2_a_number_too_large_to_hold_is_refused', () => {
    // Given a price of 400 digits: all digits, so it looks like a number,
    // but Number() turns it into Infinity
    const huge = '9'.repeat(400);
    // When the form is submitted
    // Then it is refused and the error names the field. It used to validate,
    // and the monthly bill then showed "0.00 USD" for an enormous price.
    assertRejected(validForm({ pricePerAmp: huge }), 'pricePerAmp', /Price per amp/);
    assertRejected(validForm({ amps: huge }), 'amps', /Amps/);
    assertRejected(validForm({ billingDay: huge }), 'billingDay', /Billing day/);
    // And an ordinary large-but-real price is still fine
    const ok = AW.validateSubscription(validForm({ pricePerAmp: '900000' }));
    assert.equal(ok.ok, true);
    assert.equal(ok.value.pricePerAmp, 900000);
  });

  test('test_A5_a_saved_subscription_can_never_hold_infinity', () => {
    // Given the guard is in parseNumber, every field that goes through it is
    // covered / When each is checked / Then none can become Infinity
    for (const field of ['amps', 'pricePerAmp', 'billingDay']) {
      const r = AW.validateSubscription(validForm({ [field]: '9'.repeat(400) }));
      assert.equal(r.ok, false, `${field} should be refused`);
      assert.equal(r.value, null);
    }
    // And the exchange rate, which shares parseNumber (R10)
    assert.equal(AW.validateRate('9'.repeat(400)).ok, false);
    // And the payment amount (R4)
    const state = savedState([]);
    const pay = AW.validatePayment({ month: '2026-11', amount: '9'.repeat(400) }, state.subscription, [], TODAY);
    assert.equal(pay.ok, false);
  });

  test('test_A20_null_year_must_not_be_formatted_as_zero', () => {
    // Given a price so large that the bill is finite but the year overflows
    const sub = {
      provider: 'Test generator', amps: 1, pricePerAmp: 1e306,
      currency: 'USD', billingDay: 15, createdOn: TODAY,
    };
    // When the bill and the yearly cost are calculated
    const bill = AW.monthlyBill(sub);
    const year = AW.yearlyCost(sub);
    // Then there is a real bill but no yearly estimate
    assert.equal(typeof bill, 'number');
    assert.equal(year, null);
    // And formatMoney would turn that null into a misleading "0.00 USD", so
    // app.js must check for null before formatting. This test pins down why.
    assert.equal(AW.formatMoney(null, 'USD'), '0.00 USD');
  });

  test('test_A20_invalid_subscription_values_give_null', () => {
    // Given subscriptions that the bill itself refuses (0 amps, negative price)
    const base = { provider: 'Test generator', currency: 'USD', billingDay: 15, createdOn: TODAY };
    // When the yearly cost is asked for
    // Then it is null in each case
    assert.equal(AW.yearlyCost(Object.assign({}, base, { amps: 0, pricePerAmp: 12 })), null);
    assert.equal(AW.yearlyCost(Object.assign({}, base, { amps: -5, pricePerAmp: 12 })), null);
    assert.equal(AW.yearlyCost(Object.assign({}, base, { amps: 5, pricePerAmp: -1 })), null);
    assert.equal(AW.yearlyCost(Object.assign({}, base, { amps: 5, pricePerAmp: 12, currency: 'EUR' })), null);
  });
});

describe('R8 Backup and restore', () => {
  function backupText(state) {
    return JSON.stringify(state, null, 2);
  }

  test('test_A23_A24_backup_round_trip_keeps_everything', () => {
    // Given a subscription with two payments
    const state = savedState([
      testPayment(),
      testPayment({ id: 'test-pay-2', month: { y: 2026, m: 9 }, amount: 55, paidOn: { y: 2026, m: 9, d: 3 } }),
    ]);
    // When it is written to a backup and read back
    const r = AW.parseBackup(backupText(state));
    // Then the file is accepted and nothing is lost
    assert.equal(r.ok, true);
    assert.equal(r.error, null);
    assert.equal(r.state.subscription.provider, 'Test generator');
    assert.equal(r.state.subscription.amps, 5);
    assert.equal(r.state.payments.length, 2);
    assert.deepEqual(r.state, AW.parseState(AW.serializeState(state)));
  });

  test('test_A23_backup_file_name_is_dated', () => {
    // Given today is 19 December 2026
    // When the backup file is named
    // Then the name carries the date, zero padded
    assert.equal(AW.backupFileName({ y: 2026, m: 11, d: 19 }), 'ampwatch-backup-2026-12-19.json');
    assert.equal(AW.backupFileName({ y: 2027, m: 0, d: 5 }), 'ampwatch-backup-2027-01-05.json');
    // And a missing date still gives a usable name instead of throwing
    assert.equal(AW.backupFileName(null), 'ampwatch-backup.json');
  });

  test('test_A25_empty_file_is_refused', () => {
    // Given an empty file (edge case in SPEC.md)
    for (const bad of ['', '   ', '\n']) {
      // When it is restored
      const r = AW.parseBackup(bad);
      // Then it is refused with a message, and no state comes back
      assert.equal(r.ok, false);
      assert.equal(r.state, null);
      assert.match(r.error, /empty/i);
    }
    assert.equal(AW.parseBackup(null).ok, false);
    assert.equal(AW.parseBackup(undefined).ok, false);
  });

  test('test_A25_file_that_is_not_json_is_refused', () => {
    // Given a file that is not JSON at all
    const r = AW.parseBackup('this is my shopping list');
    // Then it is refused and says so
    assert.equal(r.ok, false);
    assert.equal(r.state, null);
    assert.match(r.error, /not JSON/i);
  });

  test('test_A25_json_of_the_wrong_shape_is_refused', () => {
    // Given JSON that is not an AmpWatch backup (edge case: wrong shape)
    for (const bad of ['[]', 'null', '42', '"text"', '{}', '{"hello":"world"}']) {
      const r = AW.parseBackup(bad);
      assert.equal(r.ok, false, 'should refuse ' + bad);
      assert.equal(r.state, null);
    }
  });

  test('test_A25_backup_from_a_newer_version_is_refused_by_name', () => {
    // Given a backup written by a later version of the app (edge case)
    const r = AW.parseBackup(JSON.stringify({ version: 2, subscription: null, payments: [] }));
    // Then it is refused, and the message says why rather than "not a backup"
    assert.equal(r.ok, false);
    assert.match(r.error, /newer version/i);
  });

  test('test_A25_invalid_subscription_is_refused_not_emptied', () => {
    // Given a file whose subscription is not valid (0 amps)
    const bad = { version: 1, subscription: { provider: 'Test generator', amps: 0, pricePerAmp: 12, currency: 'USD', billingDay: 15, createdOn: TODAY }, payments: [] };
    // When it is restored
    const r = AW.parseBackup(JSON.stringify(bad));
    // Then it is refused. parseState would have returned an EMPTY state here,
    // which is the A25 hazard: a "successful" restore that wipes good data.
    assert.equal(r.ok, false);
    assert.equal(r.state, null);
    assert.match(r.error, /subscription/i);
    assert.deepEqual(AW.parseState(JSON.stringify(bad)), AW.createEmptyState());
  });

  test('test_A25_one_bad_payment_refuses_the_whole_file', () => {
    // Given a file with one good payment and one broken one
    const state = savedState([testPayment()]);
    const data = JSON.parse(AW.serializeState(state));
    data.payments.push({ id: 'broken', month: { y: 2026, m: 9 }, amount: -5, currency: 'USD', paidOn: { y: 2026, m: 9, d: 1 } });
    // When it is restored
    const r = AW.parseBackup(JSON.stringify(data));
    // Then the file is refused rather than silently losing the bad entry
    assert.equal(r.ok, false);
    assert.match(r.error, /payments/i);
    // And parseState, by contrast, would have dropped it without telling anyone
    assert.equal(AW.parseState(JSON.stringify(data)).payments.length, 1);
  });

  test('test_A25_duplicate_month_is_refused_so_A13_still_holds', () => {
    // Given a file that pays the same month twice (A13 must survive a restore)
    const state = savedState([
      testPayment(),
      testPayment({ id: 'test-pay-2' }),
    ]);
    const r = AW.parseBackup(AW.serializeState(state));
    assert.equal(r.ok, false);
    assert.match(r.error, /same month twice/i);
  });

  test('test_A25_duplicate_id_is_refused', () => {
    // Given two payments sharing an id (delete would remove both)
    const state = savedState([
      testPayment(),
      testPayment({ month: { y: 2026, m: 9 }, paidOn: { y: 2026, m: 9, d: 2 } }),
    ]);
    const r = AW.parseBackup(AW.serializeState(state));
    assert.equal(r.ok, false);
    assert.match(r.error, /same id/i);
  });

  test('test_A25_payments_without_a_subscription_are_refused', () => {
    // Given payments but no subscription (an impossible state in the app)
    const data = { version: 1, subscription: null, payments: [testPayment()] };
    const r = AW.parseBackup(JSON.stringify(data));
    assert.equal(r.ok, false);
    assert.match(r.error, /no subscription/i);
  });

  test('test_A24_an_empty_but_valid_backup_restores', () => {
    // Given a backup taken before anything was entered
    const r = AW.parseBackup(JSON.stringify(AW.createEmptyState()));
    // Then it is valid: restoring "nothing" is a real choice
    assert.equal(r.ok, true);
    assert.equal(r.state.subscription, null);
    assert.deepEqual(r.state.payments, []);
  });

  test('test_A25_unknown_keys_are_ignored_not_refused', () => {
    // Given a backup from a later version carrying a field we do not know
    const data = JSON.parse(AW.serializeState(savedState([])));
    data.somethingNew = { hello: 'world' };
    // When it is restored
    const r = AW.parseBackup(JSON.stringify(data));
    // Then it still restores, and the unknown field is simply dropped
    assert.equal(r.ok, true);
    assert.equal(r.state.subscription.provider, 'Test generator');
    assert.equal(r.state.somethingNew, undefined);
  });

  test('test_A25_a_payment_id_named_after_a_prototype_member_is_fine', () => {
    // Given a backup with ONE payment whose id happens to be "toString"
    // (a bare {} lookup table would call that a duplicate of nothing)
    for (const id of ['toString', '__proto__', 'constructor', 'valueOf', 'hasOwnProperty']) {
      const data = {
        version: 1,
        subscription: savedState([]).subscription,
        payments: [{ id, month: { y: 2026, m: 10 }, amount: 60, currency: 'USD', paidOn: { y: 2026, m: 10, d: 1 } }],
      };
      // When it is restored / Then it is accepted, not refused as a duplicate
      const r = AW.parseBackup(JSON.stringify(data));
      assert.equal(r.ok, true, `id "${id}" should be accepted, got: ${r.error}`);
      assert.equal(r.state.payments.length, 1);
    }
  });

  test('test_A25_a_deeply_nested_file_is_refused_not_thrown', () => {
    // Given a file with a legal subscription carrying a 60000-deep unknown
    // field: JSON.parse copes, but serializing it again blows the stack
    const deep = '['.repeat(60000) + ']'.repeat(60000);
    const sub = savedState([]).subscription;
    const text = '{"version":1,"subscription":' +
      JSON.stringify(sub).replace(/}$/, ',"junk":' + deep + '}') +
      ',"payments":[]}';
    // When it is restored
    // Then it comes back as a refusal. parseBackup promises to return a
    // result, never to throw, so a caller cannot be caught out by it.
    let r;
    assert.doesNotThrow(() => { r = AW.parseBackup(text); });
    assert.equal(r.ok, false);
    assert.equal(r.state, null);
    assert.ok(r.error.length > 0);
  });

  test('test_A25_a_billing_day_stored_as_text_is_refused', () => {
    // Given a hand-edited file whose billingDay is the string "15"
    const sub = Object.assign({}, savedState([]).subscription, { billingDay: '15' });
    const r = AW.parseBackup(JSON.stringify({ version: 1, subscription: sub, payments: [] }));
    // Then it does not match the stored shape, so it is refused (A25)
    assert.equal(r.ok, false);
    assert.match(r.error, /subscription/i);
  });

  test('test_A23_the_downloaded_text_is_what_restore_accepts', () => {
    // Given a subscription with a payment
    const state = savedState([testPayment()]);
    // When the file is produced the way the Download button produces it
    const text = AW.serializeBackup(state);
    // Then it is readable, indented, and restores to the same thing
    assert.ok(text.includes('\n  '), 'the backup should be indented for a human');
    const r = AW.parseBackup(text);
    assert.equal(r.ok, true);
    assert.equal(r.state.subscription.provider, 'Test generator');
    assert.equal(r.state.payments.length, 1);
    assert.deepEqual(r.state, AW.parseState(AW.serializeState(state)));
  });

  test('test_A24_restore_message_says_when_a_file_is_empty', () => {
    // Given data in the browser and a backup that holds nothing
    const current = savedState([testPayment()]);
    const msg = AW.restoreMessage(current, AW.createEmptyState());
    // Then the question says the subscription goes too, which is the larger
    // half of what is lost, instead of only counting payments
    assert.match(msg, /subscription/i);
    assert.match(msg, /empty app/i);
    assert.match(msg, /cannot be undone/i);
  });

  test('test_A24_restore_message_names_what_is_replaced', () => {
    // Given data in the browser and a file with fewer payments
    const current = savedState([testPayment(), testPayment({ id: 'p2', month: { y: 2026, m: 9 } })]);
    const incoming = AW.parseBackup(AW.serializeState(savedState([testPayment()]))).state;
    // When the user is asked to confirm
    const msg = AW.restoreMessage(current, incoming);
    // Then the question names both sides and warns it cannot be undone
    assert.match(msg, /2 payments/);
    assert.match(msg, /1 payment\b/);
    assert.match(msg, /cannot be undone/i);
  });

  test('test_A24_restore_message_when_the_browser_is_empty', () => {
    // Given nothing saved yet (a new phone)
    const incoming = AW.parseBackup(AW.serializeState(savedState([testPayment()]))).state;
    const msg = AW.restoreMessage(AW.createEmptyState(), incoming);
    // Then nothing is said about replacing, because nothing is being replaced
    assert.doesNotMatch(msg, /replace/i);
    assert.match(msg, /1 payment\b/);
  });
});

describe('R9 Works without a connection', () => {
  const REPO = path.join(__dirname, '..');

  function swSource() {
    return readAppFile('sw.js');
  }

  function precacheList() {
    // The array literal assigned to PRECACHE in sw.js.
    const m = swSource().match(/var PRECACHE = \[([\s\S]*?)\];/);
    assert.ok(m, 'sw.js has no PRECACHE list');
    return m[1].split(',')
      .map((s) => s.trim().replace(/^['"]|['"]$/g, ''))
      .filter((s) => s.length > 0 && !s.startsWith('//'));
  }

  test('test_A26_service_worker_exists_and_is_registered', () => {
    // Given the app / When the page's script is read
    const app = readAppFile('js/app.js');
    // Then it registers the worker by a relative path, so the scope is right
    // both at / locally and at /Project2-AmpWatch/ on GitHub Pages
    assert.match(app, /navigator\.serviceWorker\.register\(\s*'\.\/sw\.js'\s*\)/);
    // And the registration cannot throw on file:// or log a console error
    assert.match(app, /'serviceWorker' in navigator/);
    assert.match(app, /\[?'?catch'?\]?\(/);
  });

  test('test_A28_every_precached_file_is_our_own_and_relative', () => {
    // Given the precache list in sw.js
    const list = precacheList();
    assert.ok(list.length > 0, 'the precache list is empty');
    for (const entry of list) {
      // When each entry is checked
      // Then it is a relative path to one of our files, never another site
      assert.ok(isRelativeUrl(entry), `precached "${entry}" is not a relative path`);
      assert.ok(!entry.includes('//'), `precached "${entry}" looks like another site`);
    }
  });

  test('test_A28_every_precached_file_exists_on_disk', () => {
    // Given the precache list / When each entry is looked for
    for (const entry of precacheList()) {
      if (entry === './') continue; // the directory itself, served as index.html
      // Then the file is really there, so a rename cannot silently drop a
      // file out of the offline cache
      assert.ok(fs.existsSync(path.join(REPO, entry)), `precached "${entry}" is missing from the repo`);
    }
  });

  test('test_A28_the_page_files_are_all_precached', () => {
    // Given the files the page needs to run
    const list = precacheList();
    // When the list is checked
    // Then every one of them is cached, or the app breaks offline
    for (const needed of ['index.html', 'css/style.css', 'js/logic.js', 'js/app.js']) {
      assert.ok(list.includes(needed), `${needed} is not in the precache list`);
    }
  });

  test('test_A28_worker_never_caches_another_site', () => {
    // Given the service worker
    const sw = swSource();
    // When its fetch handler is read
    // Then it leaves anything cross-origin alone, and only stores basic
    // (same-origin, non-opaque) responses
    assert.match(sw, /url\.origin !== self\.location\.origin/);
    assert.match(sw, /response\.type === 'basic'/);
    // And it never names another site
    assert.ok(!/https?:\/\//.test(sw.replace(/\/\/[^\n]*/g, '')), 'sw.js names an absolute URL');
  });

  test('test_A28_cache_name_is_versioned_and_old_caches_are_deleted', () => {
    // Given the service worker / When the cache handling is read
    const sw = swSource();
    // Then the cache has a version in its name and others are purged, so a
    // stale copy cannot outlive a change
    assert.match(sw, /var CACHE = 'ampwatch-v\d+'/);
    assert.match(sw, /caches\.delete/);
    assert.match(sw, /skipWaiting/);
    assert.match(sw, /clients\.claim/);
  });

  test('test_A26_respondWith_is_never_given_a_non_response', () => {
    // Given the fetch handler's offline path
    const sw = swSource();
    // caches.match resolves with undefined on a miss, and respondWith throws
    // on a non-Response: that would replace the app with the browser's error
    // page and log an error, in exactly the case A26 exists to cover.
    assert.match(sw, /hit \|\| Response\.error\(\)/,
      'the offline path can still resolve respondWith with undefined');
  });

  test('test_A26_the_cache_write_cannot_log_an_unhandled_rejection', () => {
    // Given the fetch handler stores a copy of what it serves
    const sw = swSource();
    // Then the write is kept alive past the response and its failure is
    // swallowed: a full quota must not surface as a console error, and the
    // worker must not be killed mid-write
    assert.match(sw, /event\.waitUntil\(\s*\n?\s*caches\.open\(CACHE\)/,
      'the cache write is not inside event.waitUntil');
    const put = sw.slice(sw.indexOf('cache.put'));
    assert.match(put.slice(0, 200), /catch\(function \(\) \{\}\)/,
      'the cache write has no catch');
  });

  test('test_A26_a_redirected_response_is_not_cached_or_returned', () => {
    // Given returning a redirected response from respondWith throws for a
    // navigation, and caching one is no use
    assert.match(swSource(), /!response\.redirected/);
  });

  test('test_A29_a_saved_rate_comes_back_in_a_form_that_still_validates', () => {
    // Given rates that String() would turn into exponent notation
    for (const rate of [1e21, 1e30, 89000, 0.0001, 1.5]) {
      // When the box is refilled from the saved state
      const shown = AW.rateInputValue(rate);
      // Then it is plain digits, and pressing Save again is accepted
      assert.ok(!/e/i.test(shown), `rateInputValue(${rate}) gave "${shown}"`);
      const again = AW.validateRate(shown);
      assert.equal(again.ok, true, `"${shown}" should still validate`);
      assert.equal(again.value, rate);
    }
    // And no rate shows an empty box
    assert.equal(AW.rateInputValue(null), '');
    assert.equal(AW.rateInputValue(0), '');
  });

  test('test_A27_manifest_is_valid_and_installable', () => {
    // Given manifest.json
    const manifest = JSON.parse(readAppFile('manifest.json'));
    // When it is read
    // Then it has what a phone needs to add the app to the home screen
    assert.equal(manifest.name, 'AmpWatch: Generator Bill Tracker');
    assert.equal(manifest.short_name, 'AmpWatch');
    assert.equal(manifest.display, 'standalone');
    // And its paths are relative, so it works under /Project2-AmpWatch/ too
    assert.ok(isRelativeUrl(manifest.start_url), 'start_url is not relative');
    assert.ok(isRelativeUrl(manifest.scope), 'scope is not relative');
    // And every icon is one of our own files that really exists
    assert.ok(manifest.icons.length >= 2, 'fewer than two icons');
    for (const icon of manifest.icons) {
      assert.ok(isRelativeUrl(icon.src), `icon ${icon.src} is not relative`);
      assert.ok(fs.existsSync(path.join(REPO, icon.src)), `icon ${icon.src} is missing`);
    }
    // And the sizes a phone actually asks for are present
    const sizes = manifest.icons.map((i) => i.sizes);
    assert.ok(sizes.includes('192x192'), 'no 192x192 icon');
    assert.ok(sizes.includes('512x512'), 'no 512x512 icon');
  });

  test('test_A27_page_links_the_manifest_and_the_icon', () => {
    // Given index.html / When its head is read
    const html = readAppFile('index.html');
    // Then the manifest is linked, named .json so python's http.server serves
    // it as application/json (a .webmanifest would be octet-stream and log a
    // console error), and the icon is one of our own files
    assert.match(html, /<link\s+rel="manifest"\s+href="manifest\.json">/);
    assert.match(html, /<meta\s+name="theme-color"/);
    assert.match(html, /<link\s+rel="icon"\s+href="icons\/icon\.svg">/);
  });

  test('test_A19_csp_still_blocks_connections_after_R9', () => {
    // Given the CSP had to keep working when the service worker arrived
    const html = readAppFile('index.html');
    const m = html.match(/<meta\b[^>]*http-equiv\s*=\s*["']Content-Security-Policy["'][^>]*>/i);
    const content = (m[0].match(/\bcontent\s*=\s*"([^"]*)"/i) || [])[1] || '';
    // When the policy is read
    // Then connect-src is still 'none': a meta CSP is not inherited by the
    // worker's scope, so R9 never needed it loosened (A19 still holds)
    assert.ok(content.includes("connect-src 'none'"), 'connect-src was loosened for R9');
    assert.ok(content.includes("worker-src 'self'"), 'worker-src is not spelled out');
    assert.ok(content.includes("manifest-src 'self'"), 'manifest-src is not spelled out');
  });
});

describe('R10 One combined total at a rate the user types', () => {
  const USD_PAYMENT = { id: 'p-usd', month: { y: 2026, m: 10 }, amount: 120, currency: 'USD', paidOn: { y: 2026, m: 10, d: 5 } };
  const LBP_PAYMENT = { id: 'p-lbp', month: { y: 2026, m: 9 }, amount: 8900000, currency: 'LBP', paidOn: { y: 2026, m: 9, d: 5 } };

  test('test_A29_valid_rates_are_accepted', () => {
    // Given rates a user might type / When validated / Then accepted
    assert.deepEqual(AW.validateRate('89000'), { ok: true, value: 89000, error: null });
    assert.equal(AW.validateRate(' 89000 ').value, 89000);
    assert.equal(AW.validateRate('1.5').value, 1.5);
    assert.equal(AW.validateRate('0.0001').value, 0.0001);
  });

  test('test_A29_an_empty_box_clears_the_rate_and_is_not_an_error', () => {
    // Given an empty box (edge case: "left empty")
    for (const raw of ['', '   ', null, undefined]) {
      const r = AW.validateRate(raw);
      // Then that is the "clear it" action, not a refusal
      assert.equal(r.ok, true, `"${raw}" should clear, not fail`);
      assert.equal(r.value, null);
      assert.equal(r.error, null);
    }
  });

  test('test_A32_zero_negative_and_text_are_refused_naming_the_field', () => {
    // Given rates that cannot work (edge case: 0, negative, text)
    for (const raw of ['0', '-5', '-0.01', 'abc', '89,000', '1e']) {
      const r = AW.validateRate(raw);
      // Then each is refused with a message that names the field (A2 style)
      assert.equal(r.ok, false, `"${raw}" should be refused`);
      assert.equal(r.value, null);
      assert.match(r.error, /Exchange rate/);
      assert.match(r.error, /greater than 0/);
    }
  });

  test('test_A31_no_rate_means_no_combined_figure', () => {
    // Given payments in both currencies but no rate set
    const state = savedState([USD_PAYMENT, LBP_PAYMENT]);
    assert.equal(state.rate, null);
    // When the combined total is asked for
    // Then there is nothing to show at all
    assert.equal(AW.combinedTotals(state.payments, 2026, state.rate), null);
    assert.equal(AW.combinedTotals(state.payments, 2026, 0), null);
    assert.equal(AW.combinedTotals(state.payments, 2026, -1), null);
    assert.equal(AW.combinedTotals(state.payments, 2026, 'abc'), null);
    assert.equal(AW.combinedLabel(null), '');
  });

  test('test_A31_the_per_currency_lines_are_untouched_by_a_rate', () => {
    // Given the same payments, with and without a rate
    const payments = [USD_PAYMENT, LBP_PAYMENT];
    const totals = AW.paymentTotals(payments, 2026);
    const linesBefore = AW.totalLines(totals.overall, totals.overall);
    // When a rate is set
    const withRate = AW.setRate(savedState(payments), 89000);
    const totalsAfter = AW.paymentTotals(withRate.payments, 2026);
    // Then A17's lines are exactly the same: the rate only ever adds a row
    assert.deepEqual(AW.totalLines(totalsAfter.overall, totalsAfter.overall), linesBefore);
    assert.deepEqual(linesBefore, ['120.00 USD', '8,900,000 LBP']);
  });

  test('test_A30_the_combined_figure_converts_lbp_at_the_rate', () => {
    // Given 120 USD and 8,900,000 LBP, at 1 USD = 89,000 LBP
    const state = AW.setRate(savedState([USD_PAYMENT, LBP_PAYMENT]), 89000);
    // When the combined total is calculated
    const c = AW.combinedTotals(state.payments, 2026, state.rate);
    // Then the LBP is worth 100 USD, so the total is 220.00 USD
    assert.equal(c.overall, 220);
    assert.equal(AW.formatMoney(c.overall, 'USD'), '220.00 USD');
    assert.equal(c.rate, 89000);
  });

  test('test_A30_the_label_names_the_rate_that_was_used', () => {
    // Given a rate / When the label is built / Then it says whose rate it is
    const label = AW.combinedLabel(89000);
    assert.match(label, /89,000/);
    assert.match(label, /your rate/i);
    assert.match(label, /1 USD/);
  });

  test('test_A30_one_currency_only_still_combines_honestly', () => {
    // Given payments in USD only and a rate set (edge case)
    const state = AW.setRate(savedState([USD_PAYMENT]), 89000);
    const c = AW.combinedTotals(state.payments, 2026, state.rate);
    // Then the combined figure simply equals the single-currency total
    assert.equal(c.overall, 120);
  });

  test('test_A32_an_absurd_rate_gives_null_not_infinity', () => {
    // Given a rate so small the conversion overflows (edge case)
    const state = savedState([{ id: 'big', month: { y: 2026, m: 10 }, amount: 1e308, currency: 'LBP', paidOn: { y: 2026, m: 10, d: 1 } }]);
    assert.equal(AW.combinedTotals(state.payments, 2026, 1e-308), null);
  });

  test('test_A29_the_rate_survives_every_change_to_the_state', () => {
    // Given a saved rate
    let state = AW.setRate(savedState([]), 89000);
    assert.equal(state.rate, 89000);
    // When the subscription is edited
    const v = AW.validateSubscription(validForm({ amps: '9' }));
    state = AW.saveSubscription(state, v.value, TODAY);
    assert.equal(state.rate, 89000, 'editing the subscription lost the rate');
    // And when a payment is added
    const added = AW.addPayment(state, { month: { y: 2026, m: 10 }, amount: 60, currency: 'USD' }, TODAY);
    assert.equal(added.ok, true);
    state = added.state;
    assert.equal(state.rate, 89000, 'adding a payment lost the rate');
    // And when a payment is deleted
    state = AW.deletePayment(state, state.payments[0].id).state;
    assert.equal(state.rate, 89000, 'deleting a payment lost the rate');
  });

  test('test_A29_the_rate_is_saved_and_read_back', () => {
    // Given a saved rate / When written and read like localStorage does
    const state = AW.setRate(savedState([]), 89000);
    const back = AW.parseState(AW.serializeState(state));
    // Then it is still there
    assert.equal(back.rate, 89000);
  });

  test('test_A29_data_saved_before_R10_still_loads', () => {
    // Given a record written before the rate existed (no rate key at all)
    const old = { version: 1, subscription: savedState([]).subscription, payments: [] };
    // When it is read
    const back = AW.parseState(JSON.stringify(old));
    // Then the subscription survives and the rate is simply not set. The
    // version stays 1 for exactly this reason: bumping it would have made
    // parseState wipe every existing user's data on first load.
    assert.equal(back.subscription.provider, 'Test generator');
    assert.equal(back.rate, null);
  });

  test('test_A32_a_bad_rate_in_storage_does_not_wipe_the_data', () => {
    // Given stored data whose rate is corrupt (edge case)
    for (const bad of [0, -5, 'abc', NaN, null, {}, []]) {
      const raw = JSON.stringify({ version: 1, subscription: savedState([]).subscription, payments: [], rate: bad });
      const back = AW.parseState(raw);
      // Then the rate degrades to null and everything else is kept
      assert.equal(back.rate, null, `rate ${JSON.stringify(bad)} should degrade to null`);
      assert.equal(back.subscription.provider, 'Test generator', 'the subscription must survive a bad rate');
    }
  });

  test('test_A29_a_backup_carries_the_rate_and_refuses_a_bad_one', () => {
    // Given a backup taken with a rate set
    const state = AW.setRate(savedState([]), 89000);
    const r = AW.parseBackup(AW.serializeBackup(state));
    // Then it restores with the rate
    assert.equal(r.ok, true);
    assert.equal(r.state.rate, 89000);
    // And a backup with a nonsense rate is refused outright
    const bad = JSON.parse(AW.serializeBackup(state));
    bad.rate = -5;
    const r2 = AW.parseBackup(JSON.stringify(bad));
    assert.equal(r2.ok, false);
    assert.match(r2.error, /exchange rate/i);
    // And a backup from before R10 restores with no rate
    const older = JSON.parse(AW.serializeBackup(state));
    delete older.rate;
    assert.equal(AW.parseBackup(JSON.stringify(older)).state.rate, null);
  });

  test('test_A18_deleting_all_data_clears_the_rate_too', () => {
    // Given a rate is set / When all data is deleted (the key is removed)
    const back = AW.parseState(null);
    // Then nothing survives, the rate included
    assert.equal(back.rate, null);
    assert.equal(back.subscription, null);
  });
});
