// Run against the local built app with playwright-cli run-code --filename=app/e2e/acceptance.cjs.
// Every API is intercepted. This never edits the learner's real progress or notes.
async page => {
  const check = (value, message) => { if (!value) throw new Error(message); };
  let doc = { rev: 20, state: {
    version: 6, curriculumVersion: 2, assessments: {},
    settings: { start: '2026-11-30', blocks: { read: 50, solve: 80, recall: 20 }, theme: 'light', themeReset: 1, muted: true, u: 1 },
    days: { 1: { read: { done: true }, items: {}, problems: {}, recall: {}, minutes: 12, u: 2 } },
    activity: { '2026-11-30': 12 }, retry: {}, annotations: { fixture: { u: 1, strokes: ['keep'] } }, rewards: {},
    practice: { log: {}, mocks: {}, stories: {}, prep: {} },
    timer: null, seen: { init: true, badges: {}, rewards: {}, level: 1, u: 1 }
  } };
  let writes = 0, noteWrites = 0;
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.unroute('**/api/**');
  await page.route('**/api/**', async route => {
    const req = route.request(), path = new URL(req.url()).pathname;
    if (path === '/api/state') {
      if (req.method() === 'PUT') { doc = { rev: doc.rev + 1, state: req.postDataJSON().state }; writes++; }
      return route.fulfill({ json: req.method() === 'PUT' ? { rev: doc.rev } : doc });
    }
    if (path.startsWith('/api/notes/')) {
      if (req.method() !== 'GET') noteWrites++;
      return route.fulfill({ json: /\/\d+$/.test(path) ? { text: '', exists: false } : [] });
    }
    return route.fulfill({ json: { configured: false, model: '', requestsToday: 0 } });
  });
  await page.addInitScript(fixture => {
    if (!location.protocol.startsWith('http')) return;
    localStorage.setItem('rehlti-v6-local', JSON.stringify(fixture));
    localStorage.setItem('rehlti-ui', JSON.stringify({ screen: 'today', panelOpen: false }));
  }, doc.state);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const origin = page.url().startsWith('http://') ? new URL(page.url()).origin : 'http://localhost:8793';
  await page.goto('about:blank'); // force a fresh load so the init script and API mocks apply to boot
  await page.goto(origin + '/app/#/today');
  await page.getByTestId('today').waitFor();
  const cached = () => page.evaluate(() => JSON.parse(localStorage.getItem('rehlti-v6-local')));
  const noOverflow = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
  // Desktop uses the sidebar, phones use the tab bar; both are the "الشاشات" navigation landmark.
  const nav = name => page.getByRole('navigation', { name: 'الشاشات' }).getByRole('button', { name, exact: true }).click();
  const openStage = async i => { await nav('الخطة'); const root = page.getByTestId('plan-stage-nav'); if (!(await root.isVisible())) { await page.getByRole('button', { name: 'الخطة', exact: true }).first().click(); } await page.getByTestId('plan-stage-nav').getByRole('button').nth(i).click(); await page.getByTestId('stage-content').waitFor(); };
  const home = () => page.getByRole('button', { name: 'ارجع للرئيسية' }).first().click();
  const step = name => page.getByRole('navigation', { name: 'خطوات اليوم' }).getByRole('button', { name }).click();
  await nav('الخطة');
  check(await page.getByTestId('plan-stage-nav').getByRole('button').count() === 9, 'Nine stages missing');
  const initial = JSON.stringify(await cached());
  await openStage(0);
  check(await page.locator('.plan-day').count() > 0, 'Stage sessions missing');
  await page.locator('.plan-day').nth(2).click();
  await page.getByTestId('session-preview').waitFor();
  await page.getByTestId('session-next').click();
  await page.getByTestId('session-prev').click();
  check(JSON.stringify(await cached()) === initial, 'Preview mutated progress');
  check(noteWrites === 0, 'Preview wrote an empty note');
  // Study session: future-day navigation is read-only, finishing the first reading can be undone.
  await openStage(0);
  await page.locator('.plan-day').first().click();
  await page.getByRole('button', { name: /ابدأ الجلسة|كمّل الجلسة|راجع الجلسة/ }).click();
  await page.getByRole('navigation', { name: 'التنقل بين أيام الخطة' }).waitFor();
  await page.getByRole('button', { name: 'اليوم التالي' }).click();
  await page.getByRole('button', { name: 'اليوم السابق' }).click();
  await step('قراءة');
  await page.getByRole('button', { name: 'إلغاء تسجيل القراءة', exact: true }).first().click();
  check(!(await cached()).days[1].read.done, 'Reading undo failed');
  await page.getByRole('button', { name: 'خلصت', exact: true }).click();
  await page.getByRole('button', { name: 'إلغاء تسجيل القراءة', exact: true }).first().waitFor();
  await home();
  await page.getByTestId('today').waitFor();
  // v2 lesson: search by title from the Plan root.
  await nav('الخطة');
  if (!(await page.getByTestId('plan-search').isVisible())) await page.getByRole('button', { name: 'الخطة', exact: true }).first().click();
  await page.getByTestId('plan-search').fill('مدخل مبكر');
  await page.locator('.plan-day').filter({ hasText: 'مدخل مبكر إلى string وvector' }).first().click();
  await page.getByRole('button', { name: /ابدأ الجلسة|كمّل الجلسة|راجع الجلسة/ }).click();
  await step('افهم');
  await page.locator('.lesson-content, .lc-goal').first().waitFor();
  await page.getByRole('button', { name: 'سجلت الفهم وجاهز أطبّق' }).click();
  await page.getByRole('button', { name: 'إلغاء تسجيل الفهم' }).click();
  await home();
  // Account sheet: danger zone.
  await page.getByRole('button', { name: 'حسابك' }).first().click();
  const account = page.getByRole('dialog');
  await account.waitFor();
  await account.getByText('الأيام المسجّلة (1)').waitFor();
  await page.evaluate(() => { window.confirm = () => false; });
  await account.getByRole('button', { name: 'مسح تسجيلات يوم 1', exact: true }).click();
  check((await cached()).days[1].read.done, 'Cancel day deletion changed progress');
  await page.evaluate(() => { window.confirm = () => true; });
  await account.getByRole('button', { name: 'مسح تسجيلات يوم 1', exact: true }).click();
  check((await cached()).days[1].minutes === 12, 'Day deletion removed actual time');
  await page.evaluate(() => { window.confirm = () => false; });
  await account.getByText('تصفير تقدم المذاكرة كله', { exact: true }).click();
  check((await cached()).activity['2026-11-30'] === 12, 'Cancel reset changed usage');
  const backup = await cached();
  await page.evaluate(() => { window.confirm = () => true; });
  const downloaded = page.waitForEvent('download');
  await account.getByText('تصفير تقدم المذاكرة كله', { exact: true }).click();
  await downloaded;
  const reset = await cached();
  check(!Object.keys(reset.days).length && !Object.keys(reset.activity).length && reset.progressReset > 0, 'Full reset failed');
  check(reset.annotations.fixture.strokes[0] === 'keep', 'Reset removed PDF annotations');
  await page.evaluate(() => { window.confirm = () => true; });
  await page.locator('input[type=file][accept="application/json,.json"]:not([data-testid=merge-input])').setInputFiles({ name: 'backup.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(backup)) });
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('rehlti-v6-local')).days[1]?.minutes === 12);
  check((await cached()).progressReset > reset.progressReset, 'Restore did not start a fresh sync generation');
  await page.keyboard.press('Escape');
  await nav('تمرّن');
  await page.getByTestId('practice-solved').waitFor();
  await page.waitForFunction(() => window.scrollY === 0);
  await page.screenshot({ path: '/tmp/rehlti-practice-desktop.png', fullPage: false, animations: 'disabled' });
  await page.setViewportSize({ width: 390, height: 844 });
  for (const name of ['اليوم', 'الخطة', 'تمرّن', 'نوتسي']) {
    await nav(name);
    check(await page.getByRole('navigation', { name: 'الشاشات' }).getByRole('button', { name, exact: true }).getAttribute('aria-current') === 'page', 'aria-current missing on active tab: ' + name);
    check(await noOverflow(), 'Mobile overflow: ' + name);
  }
  await nav('اليوم');
  await page.waitForFunction(() => window.scrollY === 0);
  await page.screenshot({ path: '/tmp/rehlti-today-mobile.png', fullPage: false, animations: 'disabled' });
  await openStage(0);
  await page.locator('.plan-day').first().click();
  await page.getByRole('button', { name: /ابدأ الجلسة|كمّل الجلسة|راجع الجلسة/ }).click();
  await step('قراءة');
  await page.locator('canvas.v-pdf-canvas').first().waitFor({ timeout: 20000 });
  check(await noOverflow(), 'Mobile PDF overflow');
  await page.getByRole('button', { name: 'أدوات التعليم' }).click();
  await page.screenshot({ path: '/tmp/rehlti-reader-mobile.png', fullPage: false, animations: 'disabled' });
  check(!errors.length, 'Browser errors: ' + errors.join('; '));
  const report = { passed: ['nine-stage curriculum', 'future/previous preview without writes', 'manual read undo', 'v2 lesson undo', 'day deletion/cancel', 'reset/cancel/backup preserves ink', 'JSON restore generation', 'tab bar aria-current + mobile Today/Plan/Practice/Notes/PDF'], writes, noteWrites, errors };
  await page.evaluate(report => { window.__acceptanceResult = report; }, report);
  console.log(JSON.stringify(report));
  return report;
}
