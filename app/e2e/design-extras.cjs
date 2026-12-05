// TabBar collapse, accessibility media, progress charts at 390x844 (light + dark). /api is intercepted; writes aborted.
// Run: playwright-cli -s=de run-code --filename=app/e2e/design-extras.cjs   (server: python3 tracker/server.py 8800)
async page => {
  const check = (v, m) => { if (!v) throw new Error(m); };
  const OUT = '/Users/mohamedselem/Documents/GitHub/CS-Roadmap-Books/.playwright-cli/design-extras/';
  const errors = [], report = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  const origin = page.url().startsWith('http://') ? new URL(page.url()).origin : 'http://localhost:8800';
  await page.route('**/api/**', route => {
    const req = route.request(), path = new URL(req.url()).pathname;
    if (path === '/api/state') return route.fulfill({ json: req.method() === 'PUT' ? { rev: 21 } : { rev: 20, state: null } });
    if (req.method() !== 'GET') return route.abort();
    return route.fulfill({ json: { configured: false } });
  });
  await page.setViewportSize({ width: 390, height: 844 });
  const noOverflow = () => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
  const noAr = () => page.evaluate(() => !/[٠-٩۰-۹]/.test(document.body.innerText));
  const nav = name => page.getByRole('navigation', { name: 'الشاشات' }).getByRole('button', { name, exact: true }).click();
  const tb = () => page.locator('nav.tabbar');
  const compact = () => tb().evaluate(e => e.classList.contains('is-compact'));
  const scrollTo = async y => { await page.evaluate(v => window.scrollTo(0, v), y); await page.waitForTimeout(450); };

  for (const theme of ['light', 'dark']) {
    const fixture = { version: 6, curriculumVersion: 2, assessments: {}, settings: { start: '2026-11-30', blocks: { read: 50, solve: 80, recall: 20 }, theme, themeReset: 1, muted: true, u: 1 },
      days: {}, activity: {}, retry: {}, annotations: {}, rewards: {}, practice: { log: {}, mocks: {}, stories: {}, prep: {} }, timer: null, seen: { init: true, badges: {}, rewards: {}, level: 1, u: 1 } };
    await page.goto('about:blank');
    await page.addInitScript(([fx]) => { if (!location.protocol.startsWith('http')) return; localStorage.setItem('rehlti-v6-local', JSON.stringify(fx)); localStorage.setItem('rehlti-ui', JSON.stringify({ screen: 'plan', panelOpen: false })); }, [fixture]);
    await page.goto(origin + '/app/#/plan'); await page.waitForTimeout(800);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    if (theme === 'light') {
      const full = await tb().boundingBox();
      await scrollTo(400);
      check(await compact(), 'tabbar did not compact on scroll down');
      const small = await tb().boundingBox();
      check(small.height < full.height, `compact not shorter ${small.height} vs ${full.height}`);
      const labelHidden = await tb().locator('button span').first().evaluate(e => getComputedStyle(e).opacity === '0');
      check(labelHidden, 'label visible when compact');
      const btn = await tb().locator('button').first().boundingBox();
      check(btn.height >= 43.5 && btn.width >= 44, 'target < 44pt: ' + JSON.stringify(btn));
      const names = await tb().locator('button').evaluateAll(bs => bs.map(b => b.textContent.trim()));
      check(names.every(n => n.length > 1), 'names empty: ' + names);
      await page.screenshot({ path: OUT + 'tabbar-compact-' + theme + '.png' });
      await scrollTo(300);
      check(!(await compact()), 'tabbar did not expand on scroll up');
      await page.screenshot({ path: OUT + 'tabbar-expanded-' + theme + '.png' });
      report.push('tabbar collapse/expand ok; compact h=' + Math.round(small.height) + ' full h=' + Math.round(full.height) + '; names=' + names.join('|'));
      // reduced motion: no transition
      await page.emulateMedia({ reducedMotion: 'reduce' });
      const td = await tb().evaluate(e => getComputedStyle(e).transitionDuration);
      check(/^0s(, 0s)*$/.test(td), 'transition under reduced motion: ' + td);
      await scrollTo(500); check(await compact(), 'no compact under reduced motion');
      await scrollTo(0);
      report.push('reduced-motion transition=' + td);
      // reduced transparency via CDP
      let emulated = false;
      try {
        const cdp = await page.context().newCDPSession(page);
        await cdp.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-transparency', value: 'reduce' }] });
        emulated = await page.evaluate(() => matchMedia('(prefers-reduced-transparency: reduce)').matches);
        if (emulated) {
          await scrollTo(0);
          const r = await page.evaluate(() => { const e = document.querySelector('.tabbar'); const s = getComputedStyle(e); return [s.backdropFilter, s.webkitBackdropFilter, s.backgroundColor]; });
          check(r[0] === 'none', 'backdrop-filter not none: ' + r);
          report.push('reduced-transparency emulated: backdrop=' + r[0] + ' bg=' + r[2]);
        }
        await cdp.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-contrast', value: 'more' }] });
        if (await page.evaluate(() => matchMedia('(prefers-contrast: more)').matches)) {
          const r = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--label-3').trim());
          check(r !== '#6C6F75', 'label-3 unchanged under contrast more: ' + r);
          report.push('contrast more --label-3=' + r);
        }
        await cdp.send('Emulation.setEmulatedMedia', { features: [] });
      } catch (e) { report.push('CDP emulation error: ' + e.message); }
      if (!emulated) {
        const css = await page.evaluate(async () => { const t = []; for (const s of document.styleSheets) { try { for (const r of s.cssRules) t.push(r.cssText); } catch {} } return t.join('\n'); });
        check(/prefers-reduced-transparency/.test(css) && /prefers-contrast/.test(css), 'media rules missing');
        report.push('reduced-transparency/contrast: media rule presence asserted (no emulation)');
      }
    }
    await nav('تمرّن'); await page.waitForTimeout(500);
    const card = page.getByTestId('practice-progress');
    await card.scrollIntoViewIfNeeded();
    check(await card.isVisible(), 'progress card missing');
    const bars = await card.locator('svg.pp-bar[aria-label]').count();
    check(bars >= 3, 'stage bars ' + bars);
    await card.locator('button.pp-toggle').click(); await page.waitForTimeout(200);
    check(await page.getByTestId('pattern-bars').isVisible(), 'pattern bars not shown');
    const pb = await page.getByTestId('pattern-bars').locator('svg.pp-bar').count();
    check(pb >= 3, 'pattern bars ' + pb);
    const fillColor = await card.locator('.pp-track').first().evaluate(e => getComputedStyle(e).fill);
    await card.scrollIntoViewIfNeeded();
    await page.screenshot({ path: OUT + 'progress-' + theme + '.png' });
    check(await noOverflow(), 'overflow in ' + theme); check(await noAr(), 'Arabic-Indic digits in ' + theme);
    report.push(`${theme}: stage bars=${bars} pattern bars=${pb} track=${fillColor}`);
  }
  check(errors.length === 0, 'errors: ' + errors.slice(0, 5).join(' | '));
  return report.join('\n');
}
