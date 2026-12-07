// AmpWatch: page logic. All calculations live in js/logic.js (window.AmpWatch).
(function () {
  "use strict";

  var A = window.AmpWatch;
  var MONTHS = ["January", "February", "March", "April", "May", "June", "July",
    "August", "September", "October", "November", "December"];
  var FIELDS = ["provider", "amps", "price", "currency", "billingDay"];

  var storage = safeStorage();
  var state = A.loadState(storage);
  var editing = false;

  function $(id) { return document.getElementById(id); }

  // localStorage can throw (private mode, blocked storage): fall back to memory.
  function safeStorage() {
    try {
      var probe = "__ampwatch_probe__";
      window.localStorage.setItem(probe, "1");
      window.localStorage.removeItem(probe);
      return window.localStorage;
    } catch (e) {
      var mem = {};
      return {
        getItem: function (k) { return Object.prototype.hasOwnProperty.call(mem, k) ? mem[k] : null; },
        setItem: function (k, v) { mem[k] = String(v); },
        removeItem: function (k) { delete mem[k]; }
      };
    }
  }

  function today() { return A.todayFrom(new Date()); }

  function persist() { A.saveState(storage, state); }

  function monthName(key) {
    var p = A.parseMonthKey(key);
    return p ? MONTHS[p.m] + " " + p.y : key;
  }

  function longDate(date) {
    return date.d + " " + MONTHS[date.m] + " " + date.y;
  }

  // ---------- setup form ----------

  function readSetupForm() {
    var input = {};
    FIELDS.forEach(function (f) { input[f] = $(f).value; });
    return input;
  }

  function showSetupErrors(errors) {
    FIELDS.forEach(function (f) {
      var msg = errors[f] || "";
      $(f + "-error").textContent = msg;
      $(f).setAttribute("aria-invalid", msg ? "true" : "false");
    });
  }

  function updatePreview() {
    var amps = A.parseNumber($("amps").value);
    var price = A.parseNumber($("price").value);
    var currency = $("currency").value;
    if (amps > 0 && price > 0) {
      $("bill-preview").textContent = "Monthly bill: " +
        A.formatMoney(A.monthlyBill(amps, price, currency), currency);
    } else {
      $("bill-preview").textContent = "";
    }
  }

  function fillSetupForm(sub) {
    $("provider").value = sub ? sub.provider : "";
    $("amps").value = sub ? String(sub.amps) : "";
    $("price").value = sub ? String(sub.price) : "";
    $("currency").value = sub ? sub.currency : "USD";
    $("billingDay").value = sub ? String(sub.billingDay) : "";
    showSetupErrors({});
    updatePreview();
  }

  function onSetupSubmit(event) {
    event.preventDefault();
    var result = A.validateSubscription(readSetupForm());
    showSetupErrors(result.errors);
    if (!result.ok) {
      var first = FIELDS.filter(function (f) { return result.errors[f]; })[0];
      if (first) $(first).focus();
      return;
    }
    state = A.saveSubscription(state, result.value, today());
    persist();
    editing = false;
    render();
  }

  // ---------- pay form ----------

  function fillMonthChoices(defaultKey) {
    var t = today();
    var paid = A.paidMonths(state);
    var select = $("pay-month");
    var keys = [];
    for (var i = -12; i <= 2; i++) {
      var mm = A.addMonths(t.y, t.m, i);
      keys.push(A.monthKey(mm.y, mm.m));
    }
    if (keys.indexOf(defaultKey) === -1) keys.push(defaultKey);
    keys = keys.filter(function (k) { return paid.indexOf(k) === -1; }).sort().reverse();

    select.innerHTML = "";
    keys.forEach(function (k) {
      var opt = document.createElement("option");
      opt.value = k;
      opt.textContent = monthName(k);
      if (k === defaultKey) opt.selected = true;
      select.appendChild(opt);
    });
  }

  function onPaySubmit(event) {
    event.preventDefault();
    var month = $("pay-month").value;
    var result = A.addPayment(state, month, $("pay-amount").value, today());
    if (!result.ok) {
      $("pay-error").textContent = result.error;
      $("pay-success").textContent = "";
      return;
    }
    state = result.state;
    persist();
    render();
    $("pay-success").textContent = monthName(month) + " marked as paid.";
  }

  // ---------- history ----------

  function renderHistory() {
    var list = $("history-list");
    var items = A.history(state);
    list.innerHTML = "";
    $("history-empty").hidden = items.length > 0;

    items.forEach(function (p) {
      var li = document.createElement("li");

      var main = document.createElement("div");
      var title = document.createElement("strong");
      title.textContent = monthName(p.month);
      var sub = document.createElement("span");
      sub.className = "muted";
      sub.textContent = "Paid on " + p.paidOn;
      main.appendChild(title);
      main.appendChild(sub);

      var amount = document.createElement("span");
      amount.className = "amount";
      amount.textContent = A.formatMoney(p.amount, p.currency);

      var del = document.createElement("button");
      del.type = "button";
      del.className = "ghost small";
      del.textContent = "Delete";
      del.setAttribute("aria-label", "Delete payment for " + monthName(p.month));
      del.addEventListener("click", function () { askDeletePayment(li, p.month); });

      li.appendChild(main);
      li.appendChild(amount);
      li.appendChild(del);
      list.appendChild(li);
    });

    var t = today();
    var tot = A.totals(state, t.y);
    $("tot-year-label").textContent = String(t.y);
    $("tot-year").textContent = formatTotals(tot.year);
    $("tot-all").textContent = formatTotals(tot.all);
  }

  function formatTotals(byCurrency) {
    var parts = Object.keys(byCurrency).sort().map(function (c) {
      return A.formatMoney(byCurrency[c], c);
    });
    return parts.length ? parts.join(" + ") : A.formatMoney(0, state.subscription.currency);
  }

  // Inline confirmation instead of window.confirm (works the same on every phone).
  function askDeletePayment(li, month) {
    if (li.querySelector(".confirm")) return;
    var box = document.createElement("div");
    box.className = "confirm inline";
    var yes = document.createElement("button");
    yes.type = "button";
    yes.className = "danger small";
    yes.textContent = "Delete " + monthName(month);
    var no = document.createElement("button");
    no.type = "button";
    no.className = "ghost small";
    no.textContent = "Keep";
    yes.addEventListener("click", function () {
      state = A.removePayment(state, month);
      persist();
      $("pay-success").textContent = "";
      render();
    });
    no.addEventListener("click", function () { box.remove(); });
    box.appendChild(yes);
    box.appendChild(no);
    li.appendChild(box);
    yes.focus();
  }

  // ---------- render ----------

  function render() {
    var sub = state.subscription;
    var showSetup = !sub || editing;

    $("setup").hidden = !showSetup;
    $("summary").hidden = !sub || editing;
    $("pay").hidden = !sub || editing;
    $("history").hidden = !sub || editing;
    $("danger").hidden = !sub;
    $("setup-title").textContent = sub ? "Edit your subscription" : "Set up your generator subscription";
    $("save-btn").textContent = sub ? "Save changes" : "Save subscription";
    $("cancel-edit").hidden = !sub;

    if (!sub) return;
    if (editing) return;

    var t = today();
    var paid = A.paidMonths(state);
    var bill = A.monthlyBill(sub.amps, sub.price, sub.currency);
    var next = A.nextDue(t, sub.billingDay, paid);
    var overdue = A.overdueMonth(t, sub.billingDay, paid, sub.startMonth);

    $("sum-provider").textContent = sub.provider;
    $("sum-detail").textContent = sub.amps + " A × " + A.formatMoney(sub.price, sub.currency) +
      " per amp · due on day " + sub.billingDay;
    $("sum-bill").textContent = A.formatMoney(bill, sub.currency);

    var due = $("sum-due");
    due.innerHTML = "";
    var big = document.createElement("p");
    big.className = "days";
    if (next.daysLeft === 0) {
      big.textContent = "Due today";
      due.className = "due today";
    } else {
      big.textContent = next.daysLeft + (next.daysLeft === 1 ? " day" : " days");
      due.className = next.daysLeft <= 3 ? "due soon" : "due";
    }
    var small = document.createElement("p");
    small.className = "muted";
    small.textContent = (next.daysLeft === 0 ? "" : "until ") + monthName(next.key) +
      " bill, due " + longDate(next);
    due.appendChild(big);
    due.appendChild(small);

    var od = $("sum-overdue");
    if (overdue) {
      od.hidden = false;
      od.textContent = monthName(overdue.key) + " bill (due " + longDate(overdue) +
        ") is not marked as paid.";
    } else {
      od.hidden = true;
      od.textContent = "";
    }

    $("pay-currency").textContent = sub.currency;
    fillMonthChoices(overdue ? overdue.key : next.key);
    $("pay-amount").value = String(bill);
    $("pay-error").textContent = "";

    renderHistory();
  }

  // ---------- events ----------

  $("setup-form").addEventListener("submit", onSetupSubmit);
  ["amps", "price", "currency"].forEach(function (f) {
    $(f).addEventListener("input", updatePreview);
  });
  $("edit-btn").addEventListener("click", function () {
    editing = true;
    fillSetupForm(state.subscription);
    render();
    $("provider").focus();
  });
  $("cancel-edit").addEventListener("click", function () {
    editing = false;
    showSetupErrors({});
    render();
  });
  $("pay-form").addEventListener("submit", onPaySubmit);
  $("pay-month").addEventListener("change", function () {
    $("pay-success").textContent = "";
    $("pay-error").textContent = "";
  });

  $("reset-btn").addEventListener("click", function () {
    $("reset-confirm").hidden = false;
    $("reset-btn").hidden = true;
    $("reset-no").focus();
  });
  $("reset-no").addEventListener("click", function () {
    $("reset-confirm").hidden = true;
    $("reset-btn").hidden = false;
  });
  $("reset-yes").addEventListener("click", function () {
    A.clearState(storage);
    state = A.emptyState();
    editing = false;
    $("reset-confirm").hidden = true;
    $("reset-btn").hidden = false;
    $("pay-success").textContent = "";
    fillSetupForm(null);
    render();
  });

  fillSetupForm(state.subscription);
  render();
})();
