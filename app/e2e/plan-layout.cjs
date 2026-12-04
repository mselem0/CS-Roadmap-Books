// playwright-cli -s=plan-layout run-code --filename=app/e2e/plan-layout.cjs
// Uses the current local origin (run against any local tracker origin, e.g. 8793).
// All API traffic is intercepted; progress and note files are never written.
async page => {
  const check = (ok, message) => { if (!ok) throw new Error(message); };
  const origin = new URL(page.url()).origin;
  const fixture = {
    version: 6, curriculumVersion: 2, assessments: {},
    settings: { start: '2026-12-01', blocks: { read: 50, solve: 80, recall: 20 }, theme: 'light', themeReset: 1, muted: true, u: 1 },
    days: {}, activity: {}, retry: {}, annotations: {}, rewards: {},
    practice: { log: {}, mocks: {}, stories: {}, prep: {} }, timer: null,
    seen: { init: true, badges: {}, rewards: {}, level: 1, u: 1 }
  };
  let writes = 0;
  let doc = { rev: 1, state: fixture };
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.unroute('**/api/**');
  await page.route('**/api/**', route => {
    const req = route.request();
    if (req.method() !== 'GET') writes++;
    if (new URL(req.url()).pathname === '/api/state') {
      if (req.method() === 'PUT') doc = { rev: doc.rev + 1, state: req.postDataJSON().state };
      return route.fulfill({ json: req.method() === 'PUT' ? { rev: doc.rev } : doc });
    }
    return route.fulfill({ json: {} });
  });
  await page.addInitScript(state => {
    if (!location.protocol.startsWith('http')) return;
    localStorage.clear();
    localStorage.setItem('rehlti-v6-local', JSON.stringify(state));
    localStorage.setItem('rehlti-ui', JSON.stringify({ screen: 'plan', panelOpen: false }));
  }, fixture);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('about:blank'); // force a fresh load so the init script and API mocks apply to boot
  await page.goto(origin + '/app/');
  const nav = page.getByTestId('plan-stage-nav');
  const stage = page.getByTestId('stage-content');
  const tab = name => page.getByRole('group', { name: 'محتوى المرحلة' }).getByRole('button', { name, exact: true });
  const noOverflow = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
  await nav.waitFor();
  check(await nav.getByRole('button').count() === 9, 'Nine stages must remain discoverable');
  check(await page.getByTestId('current-session').isVisible(), 'Current session missing');
  check(await page.locator('.plan-day').count() === 0, 'Root must list stages, not sessions');
  const initialProgress = await page.evaluate(() => localStorage.getItem('rehlti-v6-local'));
  const initialWrites = writes; // Boot may sync the upgraded fixture defaults once.
  // Root -> stage
  await nav.getByRole('button').first().click();
  await stage.waitFor();
  const ids = await page.locator('.plan-day').evaluateAll(rows => rows.map(row => row.dataset.day));
  check(ids.length > 0 && new Set(ids).size === ids.length, 'Stage sessions missing or duplicated');
  await page.getByRole('button', { name: 'تصفية الجلسات' }).click();
  await page.getByRole('menuitem', { name: 'المكتملة' }).click();
  check(await page.locator('.plan-day:not([data-optional=true])').count() === 0, 'Completed filter includes unfinished lessons');
  await page.getByRole('button', { name: 'تصفية الجلسات' }).click();
  await page.getByRole('menuitem', { name: 'كل الجلسات' }).click();
  await tab('المصادر').click();
  check((await stage.innerText()).includes('Lafore'), 'Book sources missing');
  check((await stage.innerText()).includes('الفصل'), 'Chapter scope missing');
  await tab('الإتقان').click();
  check(await stage.locator('.mastery-gate input[type=checkbox]').first().isDisabled(), 'Gate no longer requires evidence');
  await tab('الجلسات').click();
  // Back to root, then another stage
  await page.getByRole('button', { name: 'الخطة', exact: true }).first().click();
  await nav.waitFor();
  await nav.getByRole('button').nth(7).click();
  await stage.waitFor();
  check((await stage.innerText()).includes('React'), 'Stage selection failed');
  // Search (root)
  await page.getByRole('button', { name: 'الخطة', exact: true }).first().click();
  const search = page.getByTestId('plan-search');
  await search.fill('TypeScript');
  check((await page.locator('.plan-day[data-optional=true]').first().innerText()).includes('توسعة اختيارية'), 'Optional search result is not clearly labeled');
  await search.fill('مدخل مبكر');
  await page.locator('.plan-day').filter({ hasText: 'مدخل مبكر' }).first().waitFor();
  check(await page.locator('.plan-day').count() >= 1, 'Search should find a lesson in another stage');
  await search.fill('not-a-real-lesson-9472');
  check(await page.locator('.plan-day').count() === 0, 'No-result search shows unrelated lessons');
  await search.fill('');
  await nav.getByRole('button').first().click();
  await stage.waitFor();
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: '/tmp/plan-desktop.png', animations: 'disabled' });
  check(await noOverflow(), 'Desktop overflow');
  await page.setViewportSize({ width: 390, height: 844 });
  check(await noOverflow(), 'Mobile stage overflow');
  await tab('المصادر').focus();
  await page.keyboard.press('Enter');
  check((await stage.innerText()).includes('Lafore'), 'Keyboard navigation or sources missing');
  check(await noOverflow(), 'Mobile source overflow');
  await page.screenshot({ path: '/tmp/plan-mobile-sources.png', animations: 'disabled' });
  await page.setViewportSize({ width: 320, height: 740 });
  check(await noOverflow(), 'Small mobile overflow');
  await page.setViewportSize({ width: 390, height: 844 });
  await tab('الجلسات').click();
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: '/tmp/plan-mobile.png', animations: 'disabled' });
  check(await page.evaluate(() => localStorage.getItem('rehlti-v6-local')) === initialProgress, 'Browsing changed study progress');
  // Stage -> session preview, next/prev
  await page.locator('.plan-day').nth(2).click();
  const preview = page.getByTestId('session-preview');
  await preview.waitFor();
  const before = await preview.locator('h1').innerText();
  await page.getByTestId('session-next').click();
  await page.waitForFunction(t => document.querySelector('[data-testid=session-preview] h1')?.textContent !== t, before);
  await page.getByTestId('session-prev').click();
  await page.waitForFunction(t => document.querySelector('[data-testid=session-preview] h1')?.textContent === t, before);
  check(await page.evaluate(() => localStorage.getItem('rehlti-v6-local')) === initialProgress, 'Future preview changed progress');
  check(writes === initialWrites, 'Navigation wrote progress or notes');
  check(!errors.length, 'Browser errors: ' + errors.join('; '));
  const result = { passed: ['nine stages', 'root-stage-session push flow', 'stage sessions', 'source/chapter rationale', 'evidence gate preserved', 'global cross-stage search', 'empty search', 'keyboard navigation', 'responsive sources', 'future preview without writes'], navigationWrites: writes - initialWrites, errors };
  await page.evaluate(result => { window.__planLayoutResult = result; }, result);
  console.log(JSON.stringify(result));
}
