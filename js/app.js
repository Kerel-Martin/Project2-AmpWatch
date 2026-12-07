// AmpWatch page: DOM and events only. All calculations are in js/logic.js.
(function () {
  'use strict';

  var AW = window.AmpWatch;
  var FIELDS = ['provider', 'amps', 'pricePerAmp', 'currency', 'billingDay'];
  var $ = function (id) { return document.getElementById(id); };

  var state = AW.createEmptyState();
  var editing = false;

  // ---------- storage (never crashes: blocked storage shows a message) ----------

  function load() {
    var raw = null;
    try { raw = window.localStorage.getItem(AW.STORAGE_KEY); } catch (e) { showStorageError(); }
    state = AW.parseState(raw);
  }

  function save() {
    try {
      window.localStorage.setItem(AW.STORAGE_KEY, AW.serializeState(state));
      $('storage-error').hidden = true;
    } catch (e) {
      showStorageError();
    }
  }

  function showStorageError() {
    var el = $('storage-error');
    el.textContent = 'Could not save in this browser. Your changes will be lost when you close the page.';
    el.hidden = false;
  }

  function today() { return AW.todayFrom(new Date()); }

  // ---------- render ----------

  function render() {
    var sub = state.subscription;
    $('setup').hidden = !!sub && !editing;
    $('summary').hidden = !sub || editing;
    $('cancel-edit-btn').hidden = !editing;
    $('setup-title').textContent = editing ? 'Edit your subscription' : 'Set up your subscription';
    $('save-btn').textContent = editing ? 'Save changes' : 'Save subscription';
    if (!sub) return;

    $('sum-provider').textContent = sub.provider;
    $('sum-amps').textContent = String(sub.amps) + ' A';
    $('sum-price').textContent = AW.formatPrice(sub.pricePerAmp, sub.currency);
    $('sum-bill').textContent = AW.formatMoney(AW.monthlyBill(sub), sub.currency);
    $('sum-day').textContent = 'Day ' + sub.billingDay;

    // R3: next due date and overdue warning
    var now = today();
    var next = AW.nextDue(now, sub, state.payments);
    $('sum-next-due').textContent = AW.formatDate(next.date);
    $('sum-days').textContent = AW.dueLabel(next.daysUntil);
    $('sum-days').classList.toggle('is-today', next.daysUntil === 0);
    var late = AW.overdue(now, sub, state.payments);
    $('overdue-warning').hidden = !late;
    if (late) {
      $('overdue-warning').textContent = 'Overdue: the ' + AW.formatMonth(late.month) +
        ' bill was due on ' + AW.formatDate(late.date) + ' and is not marked as paid.';
    }
  }

  // ---------- setup form ----------

  function showErrors(errors) {
    var first = null;
    FIELDS.forEach(function (f) {
      var msg = errors[f];
      var input = $(f);
      var p = $(f + '-error');
      p.textContent = msg || '';
      p.hidden = !msg;
      if (msg) input.setAttribute('aria-invalid', 'true');
      else input.removeAttribute('aria-invalid');
      if (msg && !first) first = input;
    });
    return first;
  }

  function onSubmit(ev) {
    ev.preventDefault();
    var input = {};
    FIELDS.forEach(function (f) { input[f] = $(f).value; });
    var result = AW.validateSubscription(input);
    var first = showErrors(result.errors);
    if (!result.ok) {
      $('setup-status').textContent = 'Not saved. Please fix the highlighted fields.';
      first.focus();
      return;
    }
    state = AW.saveSubscription(state, result.value, today());
    save();
    editing = false;
    $('setup-status').textContent = 'Subscription saved.';
    render();
  }

  function startEdit() {
    var sub = state.subscription;
    $('provider').value = sub.provider;
    $('amps').value = String(sub.amps);
    $('pricePerAmp').value = String(sub.pricePerAmp);
    $('currency').value = sub.currency;
    $('billingDay').value = String(sub.billingDay);
    showErrors({});
    editing = true;
    render();
    $('provider').focus();
  }

  function cancelEdit() {
    showErrors({});
    editing = false;
    render();
  }

  // ---------- start ----------

  $('setup-form').addEventListener('submit', onSubmit);
  $('edit-btn').addEventListener('click', startEdit);
  $('cancel-edit-btn').addEventListener('click', cancelEdit);
  // A tab left open past midnight shows the new day when it comes back.
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden) render();
  });
  load();
  render();
})();
