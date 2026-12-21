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
  // R11 (A33): the hints are static markup, so they are on screen before the
  // user types anything. That timing is the whole point of the criterion.
  check((await page.text('#amps-hint')).length > 0, 'A33 amps hint is there before anything is typed');
  check((await page.text('#pricePerAmp-hint')).length > 0, 'A33 price hint is there before anything is typed');
  check((await page.eval(`document.getElementById('amps').getAttribute('aria-describedby')`))
    .split(' ').includes('amps-hint'), 'A33 the amps hint is tied to its input');
  check((await page.eval(`document.getElementById('pricePerAmp').getAttribute('aria-describedby')`))
    .split(' ').includes('pricePerAmp-hint'), 'A33 the price hint is tied to its input');
  check(await page.noSidewaysScroll(), 'no sideways scroll on the setup form');
  await page.screenshot(`${size}-1-setup`);

  await page.click('#save-btn');
  check(await page.visible('#provider-error'), 'A2 empty form shows a provider error');
  check(await page.visible('#billingDay-error'), 'A2 empty form shows a billing day error');
  // R11 (A34): the hint must survive the error, not be replaced by it.
  check(await page.visible('#amps-hint') && await page.visible('#amps-error'),
    'A34 a refused field shows its hint and its error together');
  check((await page.eval(`document.getElementById('amps').getAttribute('aria-describedby')`)) === 'amps-hint amps-error',
    'A34 the input still points at its error as well as its hint');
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

  // ---- R13: the rate converts what the user sees (A37, A39) ----
  // No payments yet: the rate box must already be there, in the summary card.
  check(await page.visible('#rate-form'), 'A39 the rate box is shown before any payment exists');
  check(await page.eval(`!!document.querySelector('#summary #rate-form')`), 'A39 the rate box is inside the subscription card');
  check(!(await page.visible('#sum-bill-converted')), 'A37 with no rate nothing extra is shown');
  await page.fill('#rate', '89000');
  await page.click('#rate-btn');
  check(await page.visible('#sum-bill-converted'), 'A37/A39 a saved rate shows the converted bill with no payments');
  const convertedText = await page.text('#sum-bill-converted');
  check(convertedText.includes('5,340,000 LBP'), `A37 60.00 USD at 89,000 shows 5,340,000 LBP (${convertedText})`);
  check(convertedText.includes('89,000'), 'A37 the converted bill names the rate');
  await page.click('#clear-rate-btn');
  check(!(await page.visible('#sum-bill-converted')), 'A37 clearing the rate removes the converted bill');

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

  // ---- R15: UI restyle (A46-A53) ----
  // A53: the live line under the setup form follows amps and price while typing.
  await page.click('#edit-btn');
  await page.fill('#amps', '5');
  await page.fill('#pricePerAmp', '12');
  const preview1 = await page.text('#bill-preview');
  check(preview1.includes('=') && preview1.includes('60.00 USD'), `A53 the live line shows amps x price = bill (${preview1})`);
  await page.fill('#pricePerAmp', '13');
  check((await page.text('#bill-preview')).includes('65.00 USD'), 'A53 the live line updates while the price is typed');
  await page.fill('#amps', '0');
  check((await page.text('#bill-preview')) === '', 'A53 the live line is empty for 0 amps');
  check(!(await page.visible('#amps-error')), 'A53 the live line never shows an error while typing');
  check((await page.text('#sum-bill')) === '120.00 USD', 'A53 typing saves nothing: the bill is unchanged');
  await page.click('#cancel-edit-btn');
  check((await page.text('#sum-bill')) === '120.00 USD', 'A53 only Save saves: cancel keeps the old bill');

  // A49 / A51: the ring and the year chart are drawn.
  check(/^\d+(\.\d+)? 100$/.test(await page.eval(`document.getElementById('due-ring').getAttribute('stroke-dasharray') || ''`)),
    'A49 the due ring has a stroke-dasharray');
  check((await page.eval(`document.querySelectorAll('#year-chart li').length`)) === 12, 'A51 the year chart has 12 bars');

  // A46 / A47: sidebar from 900px, a 4-link bottom bar below it.
  const navInfo = await page.eval(`(() => {
    const links = [...document.querySelectorAll('.nav a')].filter(a => a.getClientRects().length > 0 && getComputedStyle(a).display !== 'none');
    const nav = document.querySelector('.nav');
    return { visible: links.length, position: getComputedStyle(nav).position, width: window.innerWidth,
      sidebar: document.querySelector('.sidebar').getBoundingClientRect().width };
  })()`);
  if (navInfo.width < 900) {
    check(navInfo.visible === 4, `A47 phone: exactly 4 nav links are shown (${navInfo.visible})`);
    check(navInfo.position === 'fixed', 'A47 phone: the nav is a fixed bottom bar');
    const cover = await page.eval(`(() => {
      window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' });
      const d = document.getElementById('data').getBoundingClientRect();
      const n = document.querySelector('.nav').getBoundingClientRect();
      const out = { dataBottom: d.bottom, navTop: n.top };
      window.scrollTo({ top: 0, behavior: 'instant' });
      return out;
    })()`);
    check(cover.dataBottom <= cover.navTop, `A47 the bottom bar does not cover the data card (${Math.round(cover.dataBottom)} <= ${Math.round(cover.navTop)})`);
  } else {
    check(navInfo.visible === 5, `A46 laptop: the sidebar shows 5 links (${navInfo.visible})`);
    check(Math.round(navInfo.sidebar) === 240, `A46 laptop: the sidebar is 240px wide (${navInfo.sidebar})`);
    check(navInfo.position !== 'fixed', 'A46 laptop: the nav sits in the sidebar, not a bottom bar');
  }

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
  check(await page.eval(`document.getElementById('sum-days').classList.contains('is-late')`),
    'A40 while overdue the next-due label has the warning class is-late');
  check(await page.eval(`getComputedStyle(document.getElementById('sum-days')).color ===
    getComputedStyle(document.getElementById('overdue-warning')).color`),
    'A40 the late label uses the warning colour');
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

  // R15 (A48): the pay button names the month chosen in the form.
  const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July',
    'August', 'September', 'October', 'November', 'December'];
  const keyLabel = (k) => { const [y, m] = k.split('-'); return `${MONTH_NAMES[Number(m) - 1]} ${y}`; };
  const defaultKey = await page.value('#payMonth');
  check((await page.text('#pay-btn')) === `Mark ${keyLabel(defaultKey)} paid`, `A48 the pay button names the default month (${await page.text('#pay-btn')})`);
  const otherKey = await page.eval(`document.querySelectorAll('#payMonth option')[1].value`);
  await page.fill('#payMonth', otherKey);
  check((await page.text('#pay-btn')) === `Mark ${keyLabel(otherKey)} paid`, 'A48 the pay button follows the chosen month');
  await page.fill('#payMonth', defaultKey);
  check((await page.text('#pay-btn')) === `Mark ${keyLabel(defaultKey)} paid`, 'A48 the pay button follows the month back');
  await page.fill('#payAmount', '120.00');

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
  // R8 (A24) changed this on purpose: the data card now stays visible so that
  // Restore is reachable on a device with no data. Only its data-dependent
  // controls are hidden, which is what A18 actually means here.
  check(!(await page.visible('#summary')) && !(await page.visible('#payments')),
    'A18 summary and payments cards hidden');
  check(!(await page.visible('#delete-all-btn')) && !(await page.visible('#download-btn')),
    'A18 delete and download hidden with no data');
  check(await page.visible('#restore-file') || await page.visible('#data'),
    'A24 restore is still reachable with no data');
  // R12 (A35): someone restoring onto a new phone meets this card with no data
  // at all, so the explanation must not depend on there being any.
  check(await page.visible('#data-help'), 'A35 the data section explains itself with no data at all');
  const dataHelp = (await page.text('#data-help')).toLowerCase();
  check(dataHelp.includes('download') && dataHelp.includes('copy'), 'A35 the text says what Download does');
  check(dataHelp.includes('restor') && dataHelp.includes('replaces'), 'A35 the text says Restore replaces');
  check(dataHelp.includes('confirm'), 'A35 the text promises a confirmation first');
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

  // ---- R8: backup and restore (A23, A24, A25) ----

  // Start from a known app with one payment, and take a backup of it.
  await fillSetup(page, { provider: 'Test generator', amps: '8', pricePerAmp: '10', currency: 'USD', billingDay: '15' });
  await page.click('#save-btn');
  await page.click('#pay-btn');
  check(await page.visible('#download-btn'), 'A23 download button shown once there is data');
  // R14 (A42): the restore label and the download button sit in one row and
  // must look like the same kind of button.
  const sizes = await page.eval(`(() => {
    const a = getComputedStyle(document.getElementById('download-btn'));
    const b = getComputedStyle(document.querySelector('label[for=restore-file]'));
    return { ah: a.height, bh: b.height, af: a.fontSize, bf: b.fontSize };
  })()`);
  check(sizes.ah === sizes.bh, `A42 restore label and download button have the same height (${sizes.ah} / ${sizes.bh})`);
  check(sizes.af === sizes.bf, `A42 restore label and download button have the same text size (${sizes.af} / ${sizes.bf})`);
  check((await page.eval(`[...document.querySelectorAll('#data p')].filter(p => !p.hidden).length`)) === 1,
    'A42 the data section explanation is one paragraph');
  const backup = await page.eval(`localStorage.getItem('ampwatch.v1')`);
  check(JSON.parse(backup).payments.length === 1, 'A23 backup carries the payment');

  // A25: a file that is not a backup changes nothing at all.
  const before = await page.eval(`localStorage.getItem('ampwatch.v1')`);
  await page.dropFile('#restore-file', 'this is my shopping list');
  check(await page.visible('#restore-error'), 'A25 a file that is not JSON shows an error');
  check((await page.text('#restore-error')).length > 0, 'A25 the error says what is wrong');
  check((await page.eval(`localStorage.getItem('ampwatch.v1')`)) === before,
    'A25 a bad file leaves the saved data byte for byte unchanged');
  check((await page.text('#sum-provider')) === 'Test generator', 'A25 the page still shows the old data');

  // A25: valid JSON of the wrong shape is refused too, and still changes nothing.
  await page.dropFile('#restore-file', '{"version":9,"subscription":null,"payments":[]}');
  check(await page.visible('#restore-error'), 'A25 a backup from a newer version is refused');
  check((await page.eval(`localStorage.getItem('ampwatch.v1')`)) === before,
    'A25 the refused newer-version file changed nothing');

  // A24: a good file restores, even from edit mode, and ends edit mode.
  const other = JSON.parse(backup);
  other.subscription.provider = 'Restored generator';
  other.subscription.amps = 3;
  await page.click('#edit-btn');
  check(await page.visible('#cancel-edit-btn'), 'edit mode is open before the restore');
  await page.dropFile('#restore-file', JSON.stringify(other));
  check(!(await page.visible('#restore-error')), 'A24 a good file shows no error');
  check((await page.text('#sum-provider')) === 'Restored generator', 'A24 restored values are shown');
  check((await page.text('#sum-amps')).startsWith('3'), 'A24 restored amps are shown');
  check(!(await page.visible('#cancel-edit-btn')), 'A24 restoring ends edit mode');
  check(!(await page.visible('#setup-form')), 'A24 the setup form is closed after a restore');
  check(await page.noSidewaysScroll(), 'no sideways scroll on the data card');

  // A3 + A24: the restored data really is saved, not just drawn.
  await page.reload();
  check((await page.text('#sum-provider')) === 'Restored generator', 'A24 restored data survives a reload');

  // A24: cancelling the confirm keeps what is already there.
  const restored = await page.eval(`localStorage.getItem('ampwatch.v1')`);
  const third = JSON.parse(backup);
  third.subscription.provider = 'Not wanted';
  globalThis.__acceptDialog = false;
  await page.dropFile('#restore-file', JSON.stringify(third));
  globalThis.__acceptDialog = true;
  check((await page.eval(`localStorage.getItem('ampwatch.v1')`)) === restored,
    'A24 cancelling the restore keeps the current data');
  check((await page.text('#sum-provider')) === 'Restored generator', 'A24 cancel leaves the page as it was');

  // A23: the download really produces a file, named with today's date.
  const named = await page.eval(`(() => {
    let name = null;
    const realClick = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function () { name = this.download; };
    document.getElementById('download-btn').click();
    HTMLAnchorElement.prototype.click = realClick;
    return name;
  })()`);
  check(/^ampwatch-backup-\d{4}-\d{2}-\d{2}\.json$/.test(named || ''),
    'A23 download is offered as a dated .json file');

  // ---- R10: one combined total, at a rate the user types (A29-A32) ----

  // Two currencies in the history, which is the whole reason R10 exists.
  await fillSetup(page, { provider: 'Test generator', amps: '10', pricePerAmp: '12', currency: 'USD', billingDay: '15' });
  await page.click('#save-btn');
  await page.click('#pay-btn');
  await page.click('#edit-btn');
  await page.fill('#currency', 'LBP');
  await page.fill('#pricePerAmp', '890000');
  await page.click('#save-btn');
  await page.fill('#payMonth', (await page.eval(`document.querySelectorAll('#payMonth option')[0].value`)));
  await page.click('#pay-btn');

  // A31: with no rate there is no combined figure at all.
  check(!(await page.visible('#totals-combined')), 'A31 no combined figure before a rate is set');
  const linesBefore = await page.text('#totals-overall');
  check(linesBefore.includes('USD') && linesBefore.includes('LBP'), 'A17 both currencies listed on their own');

  // A32: text and 0 are refused, and nothing appears.
  await page.fill('#rate', 'abc');
  await page.click('#rate-btn');
  check(await page.visible('#rate-error'), 'A32 text is refused with an error');
  check((await page.text('#rate-error')).includes('Exchange rate'), 'A32 the error names the field');
  check(!(await page.visible('#totals-combined')), 'A32 a refused rate shows no combined figure');
  await page.fill('#rate', '0');
  await page.click('#rate-btn');
  check(await page.visible('#rate-error'), 'A32 zero is refused');
  check(!(await page.visible('#totals-combined')), 'A32 zero shows no combined figure');

  // A30: a real rate produces one combined figure, labelled with the rate.
  await page.fill('#rate', '89000');
  await page.click('#rate-btn');
  check(!(await page.visible('#rate-error')), 'A29 a valid rate clears the error');
  check(await page.visible('#totals-combined'), 'A30 a combined figure appears');
  check((await page.text('#totals-combined-label')).includes('89,000'), 'A30 the label names the rate used');
  check((await page.text('#totals-combined-value')).includes('USD'), 'A30 the combined figure is in USD');
  const combinedValue = await page.text('#totals-combined-value');
  check(combinedValue.includes('USD') && combinedValue.includes('LBP'),
    `A38 the mixed-currency combined total is shown in USD and in LBP (${combinedValue})`);
  check((await page.text('#sum-bill-converted')).includes('USD'), 'A37 an LBP bill is converted to USD');
  check((await page.text('#totals-overall')) === linesBefore, 'A31 the per-currency lines are unchanged');
  check(await page.noSidewaysScroll(), 'no sideways scroll with the rate form');

  // A29: it is saved, not just drawn.
  await page.reload();
  check(await page.visible('#totals-combined'), 'A29 the rate survives a reload');
  check((await page.value('#rate')) === '89000', 'A29 the box shows the saved rate after a reload');

  // A29: clearing it puts everything back exactly as it was.
  await page.click('#clear-rate-btn');
  check(!(await page.visible('#totals-combined')), 'A29 clearing the rate removes the combined figure');
  check((await page.value('#rate')) === '', 'A29 the box is empty after clearing');
  check((await page.text('#totals-overall')) === linesBefore, 'A31 the per-currency lines are still unchanged');
  await page.reload();
  check(!(await page.visible('#totals-combined')), 'A29 the cleared rate stays cleared after a reload');

  await page.eval(`localStorage.removeItem('ampwatch.v1')`);
  await page.reload();

  // ---- R9: works without a connection (A26, A27, A28) ----

  await fillSetup(page, { provider: 'Test generator', amps: '5', pricePerAmp: '12', currency: 'USD', billingDay: '15' });
  await page.click('#save-btn');

  const controlled = await page.waitForServiceWorker();
  check(controlled, 'A26 the service worker takes control of the page');

  if (controlled) {
    try {
      // A26: pull the network out from under it and load again.
      await page.setOffline(true);
      await page.reload();
      check(await page.visible('#summary'), 'A26 the app still opens with no connection');
      check((await page.text('#sum-provider')) === 'Test generator', 'A26 saved data is there offline');
      check((await page.text('#sum-bill')) === '60.00 USD', 'A26 the bill is still calculated offline');
      check(await page.noSidewaysScroll(), 'no sideways scroll offline');

      // A26: the app has to keep working offline, not just render.
      await page.click('#pay-btn');
      check((await page.text('#payment-list')).includes('USD'), 'A26 a payment can be recorded offline');
    } finally {
      // Never leave later viewports running offline.
      await page.setOffline(false);
    }
    await page.reload();
    check(await page.visible('#summary'), 'A26 back online, the app still works');

    // A28: nothing from another site ever enters the cache.
    const cached = await page.eval(`(async () => {
      const names = await caches.keys();
      const out = [];
      for (const n of names) {
        const keys = await (await caches.open(n)).keys();
        for (const r of keys) out.push(new URL(r.url).origin);
      }
      return out;
    })()`);
    check(Array.isArray(cached) && cached.length > 0, 'A28 the cache has the app files in it');
    check((cached || []).every((o) => o === new URL(page.appUrl).origin),
      'A28 every cached file comes from this app, none from another site');
  }

  await page.eval(`localStorage.removeItem('ampwatch.v1')`);
  await page.reload();
}
