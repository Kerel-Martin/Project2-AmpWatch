// AmpWatch page: DOM and events only. All calculations are in js/logic.js.
(function () {
  'use strict';

  var AW = window.AmpWatch;
  var FIELDS = ['provider', 'amps', 'pricePerAmp', 'currency', 'billingDay'];
  var $ = function (id) { return document.getElementById(id); };

  var PAY_FIELDS = ['payMonth', 'payAmount'];

  var state = AW.createEmptyState();
  var editing = false;
  var resetPayForm = true; // refill the pay form defaults on the next render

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
    $('pay').hidden = !sub || editing;
    $('payments').hidden = !sub || editing;
    // R8 (A24): the card stays visible so Restore is reachable with no data;
    // only the controls that need data are hidden.
    $('download-btn').hidden = !AW.hasData(state);
    $('delete-all-btn').hidden = !AW.hasData(state);
    // R15 (A46): today's date and a greeting above everything.
    $('today-date').textContent = AW.formatDate(today());
    $('greeting').textContent = AW.greeting(new Date().getHours());
    renderBillPreview();
    if (!sub) return;

    // R15 (A48): hero label, chips and the paid badge.
    $('hero-provider').textContent = sub.provider;
    $('chip-bill').textContent = AW.billChip(sub);
    var rateText = AW.rateChip(state.rate);
    $('chip-rate').textContent = rateText;
    $('chip-rate').hidden = rateText === '';
    var badge = AW.paidBadge(today(), state.payments);
    $('paid-badge-text').textContent = badge;
    $('paid-badge').hidden = badge === '';
    $('sum-currency').textContent = sub.currency;

    $('sum-provider').textContent = sub.provider;
    $('sum-amps').textContent = String(sub.amps) + ' A';
    $('sum-price').textContent = AW.formatPrice(sub.pricePerAmp, sub.currency);
    $('sum-bill').textContent = AW.formatMoney(AW.monthlyBill(sub), sub.currency);
    // R7 (A20-A22): forward-looking estimate, recomputed here so editing the
    // subscription updates it at once, and labelled so it is not read as paid.
    // yearlyCost is null when the figure would overflow; show nothing rather
    // than formatMoney(null), which would read "0.00 USD" under a huge bill.
    var year = AW.yearlyCost(sub);
    $('sum-year').textContent = year === null
      ? '' : 'About ' + AW.formatMoney(year, sub.currency) + ' per year at today\u2019s price';
    $('sum-year').hidden = year === null;
    // R13 (A37): the bill in the other currency, only when a rate is saved.
    var converted = AW.convertedBill(sub, state.rate);
    $('sum-bill-converted').textContent = converted ? converted.text : '';
    $('sum-bill-converted').hidden = !converted;
    // R13 (A39): the rate box lives in this card. Keep it in step with what
    // is saved, without fighting the user while they type.
    if (document.activeElement !== $('rate')) {
      $('rate').value = AW.rateInputValue(state.rate);
    }
    $('sum-day').textContent = 'Day ' + sub.billingDay;

    // R3: next due date and overdue warning
    var now = today();
    var next = AW.nextDue(now, sub, state.payments);
    $('sum-next-due').textContent = AW.formatDate(next.date);
    $('sum-days').textContent = AW.dueLabel(next.daysUntil);
    $('sum-days').classList.toggle('is-today', next.daysUntil === 0);
    var late = AW.overdue(now, sub, state.payments);
    // R14 (A40): never the green "on track" look next to an overdue warning.
    $('sum-days').classList.toggle('is-late', !!late);
    // R15 (A49): the countdown and the ring of the cycle left.
    $('due-count').textContent = String(next.daysUntil);
    var ring = AW.dueRing(next, sub.billingDay);
    $('due-ring').setAttribute('stroke-dasharray', (ring ? ring.percent : 0) + ' 100');
    document.querySelector('.due-card').classList.toggle('is-late', !!late);
    // A11, R15 (A50): only the text span changes, so the icon stays.
    $('overdue-warning').hidden = !late;
    $('overdue-text').textContent = late ? AW.overdueText(late) : '';

    renderYearChart(sub);

    renderPayForm(now);
    renderPayments();
  }

  // R15 (A51): one bar per month of this year. Heights come from logic.js;
  // style.height is set through the CSSOM (allowed by the CSP).
  function renderYearChart(sub) {
    var chart = AW.yearChart(today().y, sub, state.payments);
    $('year-title').textContent = chart.title;
    var list = $('year-chart');
    while (list.firstChild) list.removeChild(list.firstChild);
    chart.bars.forEach(function (b) {
      var li = document.createElement('li');
      li.className = 'bar-col';
      var bar = document.createElement('span');
      bar.className = 'bar bar-' + b.status;
      bar.style.height = b.height + '%';
      bar.setAttribute('aria-hidden', 'true');
      var label = document.createElement('span');
      label.className = 'sr-only';
      label.textContent = b.label;
      var short = document.createElement('span');
      short.className = 'bar-month';
      short.setAttribute('aria-hidden', 'true');
      short.textContent = b.short;
      li.appendChild(bar);
      li.appendChild(label);
      li.appendChild(short);
      list.appendChild(li);
    });
  }

  // R15 (A53): amps x price = bill under the setup form, while typing.
  function renderBillPreview() {
    $('bill-preview').textContent =
      AW.billPreview($('amps').value, $('pricePerAmp').value, $('currency').value);
  }

  // R15 (A48): the pay button names the month chosen.
  function renderPayButton() {
    $('pay-btn').textContent = AW.payButtonLabel($('payMonth').value);
  }

  // R15 (A46): the nav link for the section in the address bar is current.
  function markCurrentNav() {
    var links = document.querySelectorAll('.nav a');
    var hash = window.location.hash;
    var match = null;
    for (var i = 0; i < links.length; i++) {
      if (links[i].getAttribute('href') === hash) match = links[i];
    }
    if (!match) match = links[0];
    for (var j = 0; j < links.length; j++) {
      if (links[j] === match) links[j].setAttribute('aria-current', 'true');
      else links[j].removeAttribute('aria-current');
    }
  }

  // ---------- R4: mark a month as paid ----------

  function renderPayForm(now) {
    var sub = state.subscription;
    var select = $('payMonth');
    var choices = AW.paymentMonthChoices(now, state.payments, sub);
    var keep = resetPayForm ? null : select.value;
    var def = AW.defaultPaymentMonth(now, sub, state.payments);

    while (select.firstChild) select.removeChild(select.firstChild);
    choices.forEach(function (month) {
      var opt = document.createElement('option');
      opt.value = AW.monthKey(month);
      opt.textContent = AW.formatMonth(month);
      select.appendChild(opt);
    });
    var keys = choices.map(AW.monthKey);
    if (keep && keys.indexOf(keep) !== -1) select.value = keep;
    else if (def) select.value = AW.monthKey(def);
    renderPayButton();

    $('payCurrency').textContent = sub.currency;
    if (resetPayForm) {
      var bill = AW.monthlyBill(sub);
      $('payAmount').value = bill === null ? '' : AW.amountInputValue(bill, sub.currency);
      showFieldErrors(PAY_FIELDS, {});
      $('pay-form-error').hidden = true;
      resetPayForm = false;
    }

    var none = choices.length === 0;
    $('pay-form').hidden = none;
    $('pay-all-paid').hidden = !none;
    if (none) $('pay-all-paid').textContent = 'Every month you can choose is already paid.';
  }

  function onPaySubmit(ev) {
    ev.preventDefault();
    var now = today();
    var input = { month: $('payMonth').value, amount: $('payAmount').value };
    var result = AW.validatePayment(input, state.subscription, state.payments, now);
    var errors = { payMonth: result.errors.month, payAmount: result.errors.amount };
    var first = showFieldErrors(PAY_FIELDS, errors);
    $('pay-form-error').textContent = result.errors.form || '';
    $('pay-form-error').hidden = !result.errors.form;
    if (!result.ok) {
      $('pay-status').textContent = 'Not saved. Please fix the highlighted fields.';
      if (first) first.focus();
      return;
    }
    var added = AW.addPayment(state, result.value, now);
    if (!added.ok) {
      if (added.field === 'form') {
        $('pay-form-error').textContent = added.error;
        $('pay-form-error').hidden = false;
      } else {
        var errs = {};
        errs[added.field === 'amount' ? 'payAmount' : 'payMonth'] = added.error;
        showFieldErrors(PAY_FIELDS, errs).focus();
      }
      $('pay-status').textContent = 'Not saved. ' + added.error;
      return;
    }
    state = added.state;
    save();
    resetPayForm = true;
    render();
    $('pay-status').textContent = AW.formatMonth(added.payment.month) + ' marked as paid.';
  }

  // ---------- payments list (delete: A15; history: R5) ----------

  function renderPayments() {
    var list = $('payment-list');
    while (list.firstChild) list.removeChild(list.firstChild);
    var rows = AW.paymentsNewestFirst(state.payments);
    $('payments-empty').hidden = rows.length > 0;
    renderTotals();
    rows.forEach(function (p) {
      var li = document.createElement('li');
      var info = document.createElement('div');
      info.className = 'pay-info';
      var month = document.createElement('span');
      month.className = 'pay-month';
      month.textContent = AW.formatMonth(p.month);
      var amount = document.createElement('span');
      amount.className = 'pay-amount';
      // No separator in the text: CSS stacks it on phones and adds a
      // dot on wider screens, so a wrapped line never starts with "·".
      amount.textContent = AW.formatMoney(p.amount, p.currency);
      var date = document.createElement('span');
      date.className = 'pay-date';
      date.textContent = 'Paid on ' + AW.formatDate(p.paidOn);
      // R15 (A52): a status pill; LBP amounts get the teal colour.
      var pill = document.createElement('span');
      pill.className = 'pill pay-pill';
      pill.textContent = 'Paid';
      if (p.currency === 'LBP') amount.classList.add('is-lbp');
      info.appendChild(month);
      info.appendChild(document.createTextNode(' ')); // screen readers: "January 2027 120.00 USD"
      info.appendChild(amount);
      info.appendChild(date);
      info.appendChild(pill);
      var del = document.createElement('button');
      del.type = 'button';
      del.className = 'btn btn-small btn-danger pay-delete';
      del.textContent = 'Delete';
      del.setAttribute('data-id', p.id);
      del.setAttribute('aria-label', 'Delete payment for ' + AW.formatMonth(p.month));
      li.appendChild(info);
      li.appendChild(del);
      list.appendChild(li);
    });
  }

  // R5 (A17): totals per currency, this year's bills and overall.
  function renderTotals() {
    var totals = AW.paymentTotals(state.payments, today().y);
    var lines = AW.totalLines(totals.overall, totals.overall);
    $('payment-totals').hidden = lines.length === 0;
    $('totals-year-label').textContent = 'Paid for ' + totals.year + ' bills';
    fillLines($('totals-year'), AW.totalLines(totals.thisYear, totals.overall));
    fillLines($('totals-overall'), lines);

    // R10 (A30, A31): combinedTotals returns null when no rate is set, so
    // there is simply nothing to show and A17's lines are untouched.
    var combined = AW.combinedTotals(state.payments, today().y, state.rate);
    $('totals-combined').hidden = !combined;
    if (combined) {
      $('totals-combined-label').textContent = AW.combinedLabel(combined.rate);
      // R13 (A38): the same total in USD and in LBP.
      $('totals-combined-value').textContent =
        AW.formatMoney(combined.overall, 'USD') +
        (combined.overallLbp === null ? '' : ' \u00b7 ' + AW.formatMoney(combined.overallLbp, 'LBP')) +
        ' overall';
    }
  }

  // R10 (A29, A32): an empty box clears the rate; anything that is not a
  // number greater than 0 is refused and nothing is saved.
  function onRateSubmit(ev) {
    if (ev) ev.preventDefault();
    var result = AW.validateRate($('rate').value);
    var err = $('rate-error');
    if (!result.ok) {
      err.textContent = result.error;
      err.hidden = false;
      $('rate').setAttribute('aria-invalid', 'true');
      return;
    }
    err.hidden = true;
    $('rate').removeAttribute('aria-invalid');
    state = AW.setRate(state, result.value);
    save();
    render();
    $('rate-status').textContent = '';
    $('rate-status').textContent = result.value === null
      ? 'Exchange rate cleared.'
      : 'Exchange rate saved.';
  }

  function clearRate() {
    $('rate').value = '';
    onRateSubmit(null);
  }

  function fillLines(el, lines) {
    while (el.firstChild) el.removeChild(el.firstChild);
    lines.forEach(function (text) {
      var span = document.createElement('span');
      span.className = 'total-line';
      span.textContent = text;
      el.appendChild(span);
    });
  }

  function onPaymentListClick(ev) {
    var btn = ev.target.closest('button.pay-delete');
    if (!btn) return;
    var id = btn.getAttribute('data-id');
    var p = state.payments.filter(function (x) { return x.id === id; })[0];
    if (!p) return;
    if (!window.confirm('Delete the payment for ' + AW.formatMonth(p.month) + '?')) return;
    var result = AW.deletePayment(state, id);
    if (!result.ok) return;
    state = result.state;
    save();
    resetPayForm = true;
    render();
    $('pay-status').textContent = 'Payment for ' + AW.formatMonth(p.month) + ' deleted.';
  }

  // ---------- setup form ----------

  function showErrors(errors) {
    return showFieldErrors(FIELDS, errors);
  }

  function showFieldErrors(fields, errors) {
    var first = null;
    fields.forEach(function (f) {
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
    resetPayForm = true;
    $('setup-status').textContent = 'Subscription saved.';
    render();
  }

  function startEdit() {
    var sub = state.subscription;
    $('provider').value = sub.provider;
    $('amps').value = AW.numberInputValue(sub.amps);
    $('pricePerAmp').value = AW.numberInputValue(sub.pricePerAmp);
    $('currency').value = sub.currency;
    $('billingDay').value = AW.numberInputValue(sub.billingDay);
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

  // ---------- R6: delete all data (A18) ----------

  function deleteAll() {
    if (!AW.hasData(state)) return;
    if (!window.confirm(AW.deleteAllMessage(state))) return;
    try {
      // Only our own key: other apps on the same site keep their data.
      window.localStorage.removeItem(AW.STORAGE_KEY);
    } catch (e) {
      var el = $('storage-error');
      el.textContent = 'Could not delete the saved data in this browser. Nothing was deleted.';
      el.hidden = false;
      return;
    }
    $('storage-error').hidden = true;
    state = AW.createEmptyState();
    resetPage();
    // Cleared first so a second delete is announced again.
    $('app-status').textContent = '';
    $('app-status').textContent = 'All data deleted.';
    $('setup-title').focus();
  }

  // Leave edit mode and clear the setup form, its errors and messages.
  // ---------- R8: backup and restore ----------

  // A23: build the file in the browser and hand it to the download manager.
  // Blob + object URL, never a data: URL (several browsers refuse those as
  // downloads) and never a network call, so A19 is untouched.
  function downloadBackup() {
    if (!AW.hasData(state)) return;
    var text = AW.serializeBackup(state);
    var url = window.URL.createObjectURL(new window.Blob([text], { type: 'application/json' }));
    var a = document.createElement('a');
    a.href = url;
    a.download = AW.backupFileName(today());
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(function () { window.URL.revokeObjectURL(url); }, 0);
    $('app-status').textContent = '';
    $('app-status').textContent = 'Backup downloaded.';
  }

  function showRestoreError(message) {
    var el = $('restore-error');
    el.textContent = message;
    el.hidden = false;
    $('app-status').textContent = '';
    $('app-status').textContent = message;
  }

  // A24, A25: read the file locally, decide with parseBackup, and only then
  // touch localStorage. A bad file leaves everything exactly as it was.
  function onRestoreFile(ev) {
    var input = ev.target;
    var file = input.files && input.files[0];
    if (!file) return;
    $('restore-error').hidden = true;
    file.text().then(function (text) {
      var result = AW.parseBackup(text);
      if (!result.ok) {
        showRestoreError(result.error);
        return;
      }
      if (!window.confirm(AW.restoreMessage(state, result.state))) return;
      state = result.state;
      save();
      resetPage();          // also ends edit mode and clears the setup form
      $('app-status').textContent = '';
      $('app-status').textContent = 'Data restored.';
    })['catch'](function () {
      showRestoreError('Could not read this file.');
    })['finally'](function () {
      input.value = '';     // so picking the same file again still fires change
    });
  }

  function resetPage() {
    editing = false;
    resetPayForm = true;
    $('setup-form').reset();
    showErrors({});
    $('restore-error').hidden = true;
    $('setup-status').textContent = '';
    render();
  }

  // Another open tab changed or deleted the data: follow it, so this tab
  // does not write old data back.
  function onStorage(ev) {
    if (ev.key !== AW.STORAGE_KEY && ev.key !== null) return;
    load();
    resetPage();
  }

  // ---------- start ----------

  $('setup-form').addEventListener('submit', onSubmit);
  $('edit-btn').addEventListener('click', startEdit);
  $('cancel-edit-btn').addEventListener('click', cancelEdit);
  $('pay-form').addEventListener('submit', onPaySubmit);
  $('payment-list').addEventListener('click', onPaymentListClick);
  $('delete-all-btn').addEventListener('click', deleteAll);
  $('download-btn').addEventListener('click', downloadBackup);
  $('restore-file').addEventListener('change', onRestoreFile);
  $('rate-form').addEventListener('submit', onRateSubmit);
  $('clear-rate-btn').addEventListener('click', clearRate);
  // R15: display only. These never save or validate anything.
  $('payMonth').addEventListener('change', renderPayButton);
  $('amps').addEventListener('input', renderBillPreview);
  $('pricePerAmp').addEventListener('input', renderBillPreview);
  $('currency').addEventListener('change', renderBillPreview);
  window.addEventListener('hashchange', markCurrentNav);
  markCurrentNav();

  // R9 (A26, A27): open without a connection. Relative path so the scope is
  // right both at / locally and at /Project2-AmpWatch/ on GitHub Pages.
  // Guarded for file://, where registration throws, and the rejection is
  // swallowed so a failure can never log a console error.
  if ('serviceWorker' in navigator && /^https?:$/.test(window.location.protocol)) {
    navigator.serviceWorker.register('./sw.js')['catch'](function () {});
  }
  window.addEventListener('storage', onStorage);
  // A tab left open past midnight shows the new day when it comes back.
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden) render();
  });
  load();
  render();
})();
