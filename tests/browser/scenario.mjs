// What the browser check clicks through, once per screen size.
// page: helpers from browser-check.mjs; check(ok, label) records a result.

async function fillSetup(page, v) {
  await page.fill('#provider', v.provider);
  await page.fill('#amps', v.amps);
  await page.fill('#pricePerAmp', v.pricePerAmp);
  await page.fill('#currency', v.currency);
  await page.fill('#billingDay', v.billingDay);
}

export async function scenario(page, check, size) {
  // ---- R1: set up the subscription ----
  check(await page.visible('#setup-form'), 'R1 empty app shows only the setup form');
  check(!(await page.visible('#summary')), 'R1 no summary before setup');
  check(await page.noSidewaysScroll(), 'no sideways scroll on the setup form');
  await page.screenshot(`${size}-1-setup`);

  await page.click('#save-btn');
  check(await page.visible('#provider-error'), 'A2 empty form shows a provider error');
  check(await page.visible('#billingDay-error'), 'A2 empty form shows a billing day error');
  check(await page.noSidewaysScroll(), 'no sideways scroll with errors shown');
  await page.screenshot(`${size}-2-errors`);

  await fillSetup(page, { provider: 'Test generator', amps: '0', pricePerAmp: '12', currency: 'USD', billingDay: '15.5' });
  await page.click('#save-btn');
  check((await page.text('#amps-error')).includes('Amps'), 'A2 0 amps: error names Amps');
  check((await page.text('#billingDay-error')).includes('Billing day'), 'A2 decimal day: error names Billing day');
  check(!(await page.visible('#summary')), 'A2 nothing saved after invalid input');

  await fillSetup(page, { provider: 'Test generator', amps: '5', pricePerAmp: '12', currency: 'USD', billingDay: '15' });
  await page.click('#save-btn');
  check(await page.visible('#summary'), 'A1 valid form saves and shows the subscription');
  check((await page.text('#sum-provider')) === 'Test generator', 'A1 provider shown');
  check(!(await page.visible('#setup-form')), 'A1 setup form hidden after save');

  // ---- R2: monthly bill ----
  check((await page.text('#sum-bill')) === '60.00 USD', 'A5 5 A x 12 USD shows a 60.00 USD bill');
  check((await page.text('#sum-year')) === 'About 720.00 USD per year at today\u2019s price',
    'A20 yearly cost is 12 x the bill, labelled as an estimate');

  await page.reload();
  check((await page.text('#sum-provider')) === 'Test generator', 'A3 subscription still there after reload');

  await page.click('#edit-btn');
  check((await page.value('#amps')) === '5', 'A4 edit form is filled with current values');
  await page.fill('#amps', '10');
  await page.click('#save-btn');
  check((await page.text('#sum-amps')).startsWith('10'), 'A4 edited amps shown');
  check((await page.text('#sum-bill')) === '120.00 USD', 'A4/A5 bill uses the edited amps');
  check((await page.text('#sum-year')).startsWith('About 1,440.00 USD'),
    'A21 yearly cost follows the edited amps at once');

  await page.click('#edit-btn');
  await page.fill('#amps', '2.5');
  await page.fill('#pricePerAmp', '3.33');
  await page.click('#save-btn');
  check((await page.text('#sum-bill')) === '8.33 USD', 'A6 2.5 x 3.33 USD shows 8.33 USD');
  check((await page.text('#sum-price')) === '3.33 USD', 'price per amp shown as entered');

  await page.click('#edit-btn');
  await page.fill('#amps', '60');
  await page.fill('#pricePerAmp', '9000000');
  await page.fill('#currency', 'LBP');
  await page.click('#save-btn');
  check((await page.text('#sum-bill')) === '540,000,000 LBP', 'A6 LBP bill in whole pounds');
  check((await page.text('#sum-year')).startsWith('About 6,480,000,000 LBP'),
    'A21 yearly cost follows the currency change, whole pounds');
  check((await page.text('#sum-year')).includes('at today'),
    'A22 yearly cost is marked as an estimate at today price');
  check(await page.noSidewaysScroll(), 'no sideways scroll with a large LBP bill');
  await page.screenshot(`${size}-4-lbp-bill`);

  await page.click('#edit-btn');
  await page.fill('#amps', '10');
  await page.fill('#pricePerAmp', '12');
  await page.fill('#currency', 'USD');
  await page.click('#save-btn');
  check(await page.noSidewaysScroll(), 'no sideways scroll on the summary');
  await page.screenshot(`${size}-3-summary`);

  // ---- R3: next due date ----
  check(/^\d{1,2} [A-Z][a-z]+ \d{4}$/.test(await page.text('#sum-next-due')), 'A7 next due date shown');
  check(/^(Due today|Due tomorrow|Due in \d+ days)$/.test(await page.text('#sum-days')), 'A9 days until due shown');
  check(!(await page.visible('#overdue-warning')), 'A11 no overdue warning for a new subscription');

  // A subscription created two years ago with no payments is always overdue.
  await page.eval(`(() => {
    const s = JSON.parse(localStorage.getItem('ampwatch.v1'));
    s.subscription.createdOn = { y: new Date().getFullYear() - 2, m: 0, d: 1 };
    localStorage.setItem('ampwatch.v1', JSON.stringify(s));
  })()`);
  await page.reload();
  check(await page.visible('#overdue-warning'), 'A11 overdue warning shown for an unpaid past month');
  check((await page.text('#overdue-warning')).includes('not marked as paid'), 'A11 warning names the bill');
  check(await page.noSidewaysScroll(), 'no sideways scroll with the overdue warning');
  await page.screenshot(`${size}-5-overdue`);

  // ---- R4: mark a month as paid ----
  check(await page.visible('#pay-form'), 'R4 pay form shown');
  const overdueText = await page.text('#overdue-warning');
  const defaultLabel = await page.eval(`document.querySelector('#payMonth').selectedOptions[0].textContent`);
  check(overdueText.includes(defaultLabel), `A12 default month is the overdue month (${defaultLabel})`);
  check((await page.value('#payAmount')) === '120.00', 'A12 default amount is the monthly bill');
  const optionCount = await page.eval(`document.querySelectorAll('#payMonth option').length`);
  check(optionCount === 15, 'A12 15 months to choose from (12 back to 2 ahead)');

  await page.fill('#payAmount', '0');
  await page.click('#pay-btn');
  check((await page.text('#payAmount-error')).includes('Amount'), 'A14 amount 0 is refused');
  check((await page.eval(`document.querySelectorAll('#payment-list li').length`)) === 0, 'A14 nothing saved');

  await page.fill('#payAmount', '120');
  await page.click('#pay-btn');
  check((await page.eval(`document.querySelectorAll('#payment-list li').length`)) === 1, 'A12 payment recorded');
  check((await page.text('#payment-list li')).includes(defaultLabel), 'A12 the paid month is listed');
  check(!(await page.visible('#overdue-warning')), 'A12 overdue warning gone after paying');
  const stillOffered = await page.eval(
    `[...document.querySelectorAll('#payMonth option')].some(o => o.textContent === ${JSON.stringify(defaultLabel)})`);
  check(!stillOffered, 'A13 a paid month is no longer offered');
  check(await page.noSidewaysScroll(), 'no sideways scroll with a payment listed');
  await page.screenshot(`${size}-6-paid`);

  await page.reload();
  check((await page.eval(`document.querySelectorAll('#payment-list li').length`)) === 1, 'A3 payment still there after reload');

  globalThis.__acceptDialog = false;
  await page.click('#payment-list .pay-delete');
  globalThis.__acceptDialog = true;
  check((await page.eval(`document.querySelectorAll('#payment-list li').length`)) === 1, 'A15 cancel keeps the payment');

  await page.click('#payment-list .pay-delete');
  check((await page.eval(`document.querySelectorAll('#payment-list li').length`)) === 0, 'A15 payment deleted');
  check(await page.visible('#overdue-warning'), 'A15 the month is unpaid again');
  check(await page.visible('#payments-empty'), 'A15 empty list message back');

  // Pay it again so the next steps have a payment.
  await page.click('#pay-btn');
  check((await page.eval(`document.querySelectorAll('#payment-list li').length`)) === 1, 'A12 paid again after delete');

  // ---- R5: payment history ----
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July',
    'August', 'September', 'October', 'November', 'December'];
  const monthIdx = (label) => { const [name, y] = label.split(' '); return Number(y) * 12 + MONTHS.indexOf(name); };
  const rowsInfo = () => page.eval(`[...document.querySelectorAll('#payment-list li')].map(li => ({
    month: li.querySelector('.pay-month').textContent,
    amount: li.querySelector('.pay-amount').textContent,
    date: li.querySelector('.pay-date').textContent }))`);

  check(await page.visible('#payment-totals'), 'A17 totals shown once there is a payment');
  await page.click('#pay-btn'); // pays the next default month
  let rows = await rowsInfo();
  check(rows.length === 2, 'A16 two paid months listed');
  check(monthIdx(rows[0].month) > monthIdx(rows[1].month), `A16 newest month first (${rows.map((r) => r.month).join(', ')})`);
  check(rows.every((r) => r.amount === '120.00 USD' && r.date.startsWith('Paid on ')), 'A16 each row has amount and payment date');
  check((await page.text('#totals-overall')) === '240.00 USD', 'A17 total overall');
  const year = new Date().getFullYear();
  const expectYear = rows.filter((r) => r.month.endsWith(String(year))).length * 120;
  check((await page.text('#totals-year')) === `${expectYear.toFixed(2)} USD`, `A17 total for ${year} bills by bill month`);
  check((await page.text('#totals-year-label')) === `Paid for ${year} bills`, 'A17 year label');

  // Change the currency: old payments keep USD, totals stay per currency.
  await page.click('#edit-btn');
  await page.fill('#currency', 'LBP');
  await page.fill('#pricePerAmp', '100000');
  await page.click('#save-btn');
  check((await page.value('#payAmount')) === '1000000', 'A12 default amount follows the new LBP bill');
  await page.click('#pay-btn');
  rows = await rowsInfo();
  check(rows.length === 3, 'A16 three paid months listed');
  check(rows.filter((r) => r.amount.endsWith('USD')).length === 2, 'old payments keep their USD currency');
  const overallLines = await page.eval(`[...document.querySelectorAll('#totals-overall .total-line')].map(s => s.textContent)`);
  check(JSON.stringify(overallLines) === JSON.stringify(['240.00 USD', '1,000,000 LBP']), `A17 overall per currency (${overallLines.join(' / ')})`);
  check(await page.noSidewaysScroll(), 'no sideways scroll with two currencies');
  // The amount never wraps onto a line that starts with "·": on phones it sits
  // on its own line under the month, on wider screens beside it.
  const layout = await page.eval(`[...document.querySelectorAll('#payment-list li')].map(li => {
    const m = li.querySelector('.pay-month').getBoundingClientRect();
    const a = li.querySelector('.pay-amount').getBoundingClientRect();
    return { text: li.querySelector('.pay-amount').textContent, stacked: a.top >= m.bottom - 1,
      sameLine: Math.abs(a.top - m.top) < 4, alignedLeft: Math.abs(a.left - m.left) < 1, oneLine: a.height < 40 };
  })`);
  const narrow = (await page.eval('window.innerWidth')) < 600;
  check(layout.every((r) => !r.text.trim().startsWith('·') && r.oneLine), 'payment amount text has no leading dot and does not wrap');
  check(layout.every((r) => (narrow ? r.stacked && r.alignedLeft : r.sameLine)),
    narrow ? 'phone: amount on its own line under the month' : 'laptop: amount beside the month');
  await page.screenshot(`${size}-7-history`);

  // ---- R6: privacy and reset ----
  check(await page.eval(`!!document.querySelector('meta[http-equiv="Content-Security-Policy"]')`), 'A19 content security policy present');
  await page.eval(`localStorage.setItem('other.app', 'keep')`);
  check(await page.visible('#delete-all-btn'), 'A18 delete all data button shown');

  globalThis.__acceptDialog = false;
  await page.click('#delete-all-btn');
  globalThis.__acceptDialog = true;
  check(await page.visible('#summary'), 'A18 cancel keeps everything');
  check(await page.eval(`localStorage.getItem('ampwatch.v1') !== null`), 'A18 cancel keeps the saved data');

  await page.click('#edit-btn');
  await page.fill('#amps', '0');
  await page.click('#save-btn'); // leaves an error showing
  await page.click('#delete-all-btn');
  check(await page.visible('#setup-form'), 'A18 back to the empty setup form');
  check((await page.text('#setup-title')) === 'Set up your subscription', 'A18 setup title, not edit');
  check(!(await page.visible('#summary')) && !(await page.visible('#data')) && !(await page.visible('#payments')),
    'A18 summary, payments and data cards hidden');
  check(!(await page.visible('#cancel-edit-btn')), 'A18 edit mode ended');
  check((await page.value('#provider')) === '' && (await page.value('#currency')) === 'USD', 'A18 form cleared');
  check(!(await page.visible('#amps-error')), 'A18 old errors cleared');
  check(await page.eval(`localStorage.getItem('ampwatch.v1') === null`), 'A18 saved data removed');
  check(await page.eval(`localStorage.getItem('other.app') === 'keep'`), 'A18 other sites\' data untouched');
  check(await page.noSidewaysScroll(), 'no sideways scroll after delete');
  await page.screenshot(`${size}-8-deleted`);

  await page.reload();
  check(await page.visible('#setup-form') && !(await page.visible('#summary')), 'A18 still empty after reload');

  // Another tab deletes everything while this tab is editing.
  await fillSetup(page, { provider: 'Test generator', amps: '5', pricePerAmp: '12', currency: 'USD', billingDay: '15' });
  await page.click('#save-btn');
  await page.click('#edit-btn');
  await page.eval(`(() => {
    localStorage.removeItem('ampwatch.v1');
    window.dispatchEvent(new StorageEvent('storage', { key: 'ampwatch.v1' }));
  })()`);
  check((await page.text('#setup-title')) === 'Set up your subscription', 'A18 other tab delete ends edit mode');
  check((await page.value('#provider')) === '', 'A18 other tab delete clears the old values from the form');
  check(await page.eval(`localStorage.getItem('ampwatch.v1') === null`), 'A18 old data not written back');
  await page.eval(`localStorage.removeItem('other.app')`);
}
