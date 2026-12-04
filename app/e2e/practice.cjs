// Run after acceptance.cjs in the same isolated, API-intercepted session (`playwright-cli -s=<name> run-code --filename=app/e2e/practice.cjs`).
async page => {
  const check = (value, message) => { if (!value) throw new Error(message); };
  const cached = () => page.evaluate(() => JSON.parse(localStorage.getItem('rehlti-v6-local')));
  await page.setViewportSize({ width: 1440, height: 1000 });
  const nav = name => page.getByRole('navigation', { name: 'الشاشات' }).getByRole('button', { name, exact: true }).click();
  if (await page.getByRole('button', { name: 'ارجع للرئيسية' }).count()) await page.getByRole('button', { name: 'ارجع للرئيسية' }).first().click();
  await nav('تمرّن');
  const num = async id => Number((await page.getByTestId(id).innerText()).match(/^\d+/)[0]);
  const setSwitch = async (name, on) => {
    const sw = page.getByRole('switch', { name });
    if ((await sw.getAttribute('aria-checked') === 'true') !== on) await sw.click();
  };
  const add = async ({ accepted, ai }) => {
    await page.getByRole('button', { name: 'سجّل مسألة', exact: true }).click();
    const sheet = page.getByRole('dialog', { name: 'سجّل مسألة' });
    await sheet.getByLabel('اسم المسألة أو لينكها').fill('https://leetcode.com/problems/two-sum/');
    await setSwitch('وصلت لحل مقبول بحسب تسجيلك', accepted);
    await setSwitch('استخدمت مساعدة AI', ai);
    await sheet.getByRole('button', { name: 'سجّل', exact: true }).click();
    await sheet.waitFor({ state: 'detached' });
  };
  await add({ accepted: false, ai: false });
  check(await num('practice-solved') === 0, 'An unaccepted attempt counted as solved');
  await add({ accepted: true, ai: true });
  check(await num('practice-solved') === 1, 'Accepted attempt missing');
  check(await num('practice-independent') === 0, 'AI attempt counted as independent');
  await add({ accepted: true, ai: false });
  check(await num('practice-solved') === 1, 'Duplicate problem counted twice');
  check(await num('practice-independent') === 1, 'Independent acceptance missing');
  check(await num('practice-mastered') === 0, 'Same-day attempt counted as mastery');
  const logs = Object.values((await cached()).practice.log);
  check(logs.length === 3, 'Attempt history missing');
  // Open the newest recent row, delete it from the detail sheet.
  await page.getByRole('button', { name: /two-sum|Two Sum/i }).first().click();
  const detail = page.getByRole('dialog', { name: 'تفاصيل المحاولة' });
  await detail.getByRole('button', { name: /^احذف/ }).click();
  await detail.waitFor({ state: 'detached' });
  check(Object.values((await cached()).practice.log).filter(x => x.deleted).length === 1, 'Attempt deletion missing');
  check(await num('practice-independent') === 0, 'Deleted attempt still contributes evidence');
  await page.screenshot({ path: '/tmp/rehlti-practice-desktop.png', animations: 'disabled' });
  // Mastery gate lives on the stage page, "الإتقان" tab.
  await nav('الخطة');
  if (!(await page.getByTestId('plan-stage-nav').isVisible())) await page.getByRole('button', { name: 'الخطة', exact: true }).first().click();
  await page.getByTestId('plan-stage-nav').getByRole('button').first().click();
  await page.getByRole('group', { name: 'محتوى المرحلة' }).getByRole('button', { name: 'الإتقان', exact: true }).click();
  const gate = page.locator('.mastery-gate').first();
  check(await gate.locator('input[type=checkbox]').first().isDisabled(), 'Gate enabled without evidence');
  await gate.locator('textarea').fill('Fixture only: independent assessment and test evidence');
  await gate.locator('input[type=checkbox]').first().check();
  check(Object.values((await cached()).assessments)[0].checks[0], 'Gate evidence not saved');
  await gate.locator('textarea').fill('');
  check(await gate.locator('input[type=checkbox]').first().isDisabled(), 'Cleared evidence retained gate');
  await nav('اليوم');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: '/tmp/rehlti-today-mobile.png', animations: 'disabled' });
  const report = { passed: ['unaccepted attempts excluded', 'AI evidence separated', 'canonical deduplication', 'same-day mastery excluded', 'attempt deletion updates totals', 'assessment evidence required'] };
  await page.evaluate(report => { window.__practiceResult = report; }, report);
  return report;
}
