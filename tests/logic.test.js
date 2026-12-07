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
    assert.deepEqual(state, { version: 1, subscription: null, payments: [] });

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
