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

  await page.reload();
  check((await page.text('#sum-provider')) === 'Test generator', 'A3 subscription still there after reload');

  await page.click('#edit-btn');
  check((await page.value('#amps')) === '5', 'A4 edit form is filled with current values');
  await page.fill('#amps', '10');
  await page.click('#save-btn');
  check((await page.text('#sum-amps')).startsWith('10'), 'A4 edited amps shown');
  check(await page.noSidewaysScroll(), 'no sideways scroll on the summary');
  await page.screenshot(`${size}-3-summary`);
}
