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

  await page.reload();
  check((await page.text('#sum-provider')) === 'Test generator', 'A3 subscription still there after reload');

  await page.click('#edit-btn');
  check((await page.value('#amps')) === '5', 'A4 edit form is filled with current values');
  await page.fill('#amps', '10');
  await page.click('#save-btn');
  check((await page.text('#sum-amps')).startsWith('10'), 'A4 edited amps shown');
  check((await page.text('#sum-bill')) === '120.00 USD', 'A4/A5 bill uses the edited amps');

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
}
