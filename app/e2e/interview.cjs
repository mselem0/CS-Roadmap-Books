// FAANG readiness walkthrough at 390x844, light then dark. Every /api call is intercepted (state, AI chat SSE, AI json); no real progress is touched.
// Run: playwright-cli -s=iv run-code --filename=app/e2e/interview.cjs   (server: python3 tracker/server.py 8798)
async page => {
  const check = (value, message) => { if (!value) throw new Error(message); };
  const OUT = '/Users/mohamedselem/Documents/GitHub/CS-Roadmap-Books/.playwright-cli/interview/';
  const errors = [], report = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !/status of 502/.test(m.text())) errors.push('console: ' + m.text()); });
  const origin = page.url().startsWith('http://') ? new URL(page.url()).origin : 'http://localhost:8798';
  let chatCalls = 0, gradeFail = false, stateWrites = 0, strayWrites = 0;
  const replies = ['Tell me about a time you took ownership of something outside your role. What was the situation?', 'Thanks. What exactly did you do, and what was the result?', 'Interesting. Any numbers to show the impact?'];
  const grade = { scores: { star: 3, ownership: 4, impact: 2, values: 3, level: 3 }, overall: 3, valuesShown: ['ownership', 'dive-deep'], strengths: ['هيكل STAR واضح', 'دورك كان محدد'], gaps: ['ناقص أرقام الأثر'], outline: ['Situation: payments outage', 'Action: I led the fix', 'Result: 40% faster'], redFlags: ['استخدمت we كتير'] };
  await page.unroute('**/api/**');
  await page.route('**/api/**', async route => {
    const req = route.request(), path = new URL(req.url()).pathname;
    if (path === '/api/state') { if (req.method() === 'PUT') stateWrites++; return route.fulfill({ json: req.method() === 'PUT' ? { rev: 21 } : { rev: 20, state: null } }); }
    if (path === '/api/ai/chat') {
      const text = replies[Math.min(chatCalls++, replies.length - 1)];
      return route.fulfill({ status: 200, headers: { 'Content-Type': 'text/event-stream' }, body: `data: ${JSON.stringify({ text: text.slice(0, 20) })}\n\ndata: ${JSON.stringify({ text: text.slice(20) })}\n\ndata: [DONE]\n\n` });
    }
    if (path === '/api/ai/json') return gradeFail ? route.fulfill({ status: 502, json: { error: 'Gemini مش متاح دلوقتي.' } }) : route.fulfill({ json: grade });
    if (req.method() !== 'GET') { strayWrites++; return route.abort(); }
    return route.fulfill({ json: { configured: true, model: 'mock', requestsToday: 0 } });
  });
  const noOverflow = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.body.scrollWidth <= innerWidth);
  const noArabicDigits = () => page.evaluate(() => !/[٠-٩۰-۹]/.test(document.body.innerText));
  const cached = () => page.evaluate(() => JSON.parse(localStorage.getItem('rehlti-v6-local')));
  const nav = name => page.getByRole('navigation', { name: 'الشاشات' }).getByRole('button', { name, exact: true }).click();
  const shot = async name => { await page.screenshot({ path: OUT + name + '.png' }); };
  const sane = async label => { check(await noOverflow(), 'Horizontal overflow at ' + label); check(await noArabicDigits(), 'Arabic-Indic digits at ' + label); };
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' });

  for (const theme of ['light', 'dark']) {
    chatCalls = 0; gradeFail = false;
    const fixture = { version: 6, curriculumVersion: 2, assessments: {}, settings: { start: '2026-11-30', blocks: { read: 50, solve: 80, recall: 20 }, theme, themeReset: 1, muted: true, u: 1 },
      days: {}, activity: {}, retry: {}, annotations: {}, rewards: {}, practice: { log: {}, mocks: {}, stories: {}, prep: {} }, timer: null, seen: { init: true, badges: {}, rewards: {}, level: 1, u: 1 } };
    await page.goto('about:blank');
    await page.evaluate(() => localStorage.clear()).catch(() => {});
    await page.addInitScript(([fx, th]) => { if (!location.protocol.startsWith('http')) return; localStorage.setItem('rehlti-v6-local', JSON.stringify(fx)); localStorage.setItem('rehlti-ui', JSON.stringify({ screen: 'today', panelOpen: false })); }, [fixture, theme]);
    await page.route('**/api/state', async route => { const req = route.request(); if (req.method() === 'PUT') { stateWrites++; return route.fulfill({ json: { rev: 21 } }); } return route.fulfill({ json: { rev: 20, state: fixture } }); });
    await page.goto(origin + '/app/#/today');
    await page.getByTestId('today').waitFor();
    check(await page.evaluate(() => document.documentElement.dataset.theme) === theme, 'theme ' + theme);

    // 1. Practice -> readiness list -> Amazon -> coverage
    await nav('تمرّن');
    await page.getByTestId('faang-card').waitFor();
    await shot(`${theme}-01-practice`); await sane(theme + ' practice');
    await page.getByTestId('faang-card').click();
    await page.getByTestId('interview-list').waitFor();
    check(page.url().endsWith('#/practice/interview'), 'list hash ' + page.url());
    check(await page.locator('[data-testid^=company-]').count() === 6, 'six companies');
    check(await page.locator('.iv-part').count() === 24, 'four part bars each');
    await shot(`${theme}-02-list`); await sane(theme + ' list');
    await page.getByTestId('company-amazon').click();
    await page.getByTestId('company-page').waitFor();
    check(page.url().endsWith('#/practice/interview/amazon'), 'company hash ' + page.url());
    await shot(`${theme}-03-company-top`); await sane(theme + ' company');
    await page.getByTestId('value-toggle').first().click();
    check(await page.getByText('أسئلة نموذجية').first().isVisible(), 'value expands');
    await page.getByTestId('value-toggle').first().click();
    const gapsBefore = await page.getByTestId('cov-gap').count();
    check(gapsBefore === 16, 'all 16 Amazon values are gaps: ' + gapsBefore);
    await page.getByTestId('cov-gap').first().scrollIntoViewIfNeeded();
    await shot(`${theme}-04-coverage-gaps`);

    // 2. Create a story from a gap; checks update live
    await page.getByTestId('link-story-btn').first().click();
    const sheet = page.getByRole('dialog', { name: 'بنك القصص' });
    await sheet.getByTestId('link-story').waitFor();
    await sheet.getByTestId('link-new').click();
    await sheet.getByTestId('story-editor').waitFor();
    const score0 = Number((await sheet.getByTestId('story-score').innerText()).match(/\d+/)[0]);
    await sheet.getByTestId('story-title').fill('Fixed the checkout outage');
    await sheet.getByTestId('story-s').fill('Our checkout service was timing out for ambiguous reasons and no team owned the problem.');
    await sheet.getByTestId('story-t').fill('I had to find the root cause and align stakeholders across teams.');
    await sheet.getByTestId('story-a').fill('I traced the slow queries, I proposed an index and a cache design, I convinced the payments team to migrate, and I led the rollout. I drove the trade-off review and I mentored a junior on the fix.');
    await sheet.getByTestId('story-r').fill('I cut p95 latency by 40% and recovered 2M dollars in orders.');
    await sheet.getByTestId('story-metrics').fill('p95 800ms to 480ms');
    const score1 = Number((await sheet.getByTestId('story-score').innerText()).match(/\d+/)[0]);
    check(score1 > score0, `score grew ${score0} -> ${score1}`);
    check(/I\/we/.test(await sheet.getByTestId('check-iwe').innerText()), 'I/we badge');
    check((await sheet.getByTestId('check-metric').innerText()).includes('فيه رقم'), 'metric badge');
    check(await sheet.getByTestId('check-missing').count() === 0, 'nothing missing');
    check(await sheet.locator('.iv-valchip[aria-pressed=true]').count() === 1, 'preset tag selected');
    await sheet.getByTestId('story-editor').scrollIntoViewIfNeeded();
    await shot(`${theme}-05-story-editor`); await sane(theme + ' editor');
    await sheet.getByTestId('story-save').click();
    check((await sheet.getByTestId('story-save').innerText()).includes('محفوظة'), 'saved state');
    check(Object.values((await cached()).practice.storyBank || {}).length === 1, 'story stored');
    await sheet.getByRole('button', { name: 'إغلاق' }).click();
    await sheet.waitFor({ state: 'detached' });
    check(await page.getByTestId('cov-gap').count() === 15, 'gap closed by linked story');
    check(await page.locator('.iv-storychip').count() === 1, 'story chip in matrix');

    // 3. Mock interview: 2 turns, then end -> grade -> saved
    await page.getByTestId('company-page').evaluate(el => el.scrollIntoView());
    await page.evaluate(() => scrollTo(0, 0));
    await page.getByTestId('start-behavioral').click();
    const mock = page.getByRole('dialog', { name: /Amazon/ });
    await mock.getByTestId('mock-setup').waitFor();
    await shot(`${theme}-06-mock-setup`); await sane(theme + ' mock setup');
    await mock.getByTestId('mock-start').click();
    await mock.getByTestId('mock-chat').waitFor();
    await mock.locator('.iv-msg.bot').first().waitFor();
    await mock.getByText('What was the situation?').waitFor();
    check(await mock.locator('.iv-msg.me').count() === 0, 'begin message hidden');
    await mock.getByTestId('mock-input').fill('At my company the checkout broke and I took ownership of the root cause.');
    await mock.getByTestId('mock-send').click();
    await mock.getByText('what was the result?').waitFor();
    await mock.getByTestId('mock-input').fill('I traced slow queries, added an index, and p95 dropped by 40 percent.');
    await mock.getByTestId('mock-send').click();
    await mock.getByText('Any numbers').waitFor();
    check(await mock.locator('.iv-msg.me').count() === 2, 'two candidate turns');
    check(await mock.getByTestId('mock-log').getAttribute('dir') === 'ltr', 'transcript LTR');
    await shot(`${theme}-07-mock-chat`); await sane(theme + ' mock chat');
    await mock.getByTestId('mock-end').click();
    await mock.getByTestId('mock-result').waitFor();
    check(await mock.getByTestId('score-card').count() === 5, 'five score cards');
    check((await mock.getByTestId('grade-overall').innerText()).startsWith('3'), 'overall 3');
    await shot(`${theme}-08-grade`); await sane(theme + ' grade');
    check(await mock.getByTestId('mock-saved').isVisible(), 'saved note');
    const mocks1 = Object.values((await cached()).practice.mocks);
    check(mocks1.length === 1 && mocks1[0].score === 3 && mocks1[0].company === 'amazon' && mocks1[0].type === 'behavioral' && mocks1[0].storyId === '', 'mock stored ' + JSON.stringify(mocks1));
    await mock.getByTestId('mock-done').click();
    await mock.waitFor({ state: 'detached' });
    await page.getByTestId('company-mock').first().scrollIntoViewIfNeeded();
    check((await page.getByTestId('company-mock').first().innerText()).includes('3'), 'recent mock visible');
    await shot(`${theme}-09-recent-mock`); await sane(theme + ' recent');

    // 4. AI offline -> manual self-score (design)
    gradeFail = true; chatCalls = 0;
    await page.evaluate(() => scrollTo(0, 0));
    await page.getByTestId('start-design').click();
    const m2 = page.getByRole('dialog', { name: /System design/ });
    await m2.getByTestId('mock-start').click();
    await m2.getByText('What was the situation?').waitFor();
    await m2.getByTestId('mock-input').fill('I would start with requirements and a simple API.');
    await m2.getByTestId('mock-send').click();
    await m2.getByText('what was the result?').waitFor();
    await m2.getByTestId('mock-end').click();
    await m2.getByTestId('mock-manual').waitFor();
    await shot(`${theme}-10-manual`); await sane(theme + ' manual');
    await m2.getByTestId('self-2').click();
    await m2.getByTestId('mock-save-manual').click();
    await m2.getByTestId('mock-saved').waitFor();
    const mocks2 = Object.values((await cached()).practice.mocks);
    check(mocks2.length === 2 && mocks2.some(m => m.type === 'design' && m.score === 2 && m.feedback.manual), 'manual mock stored');
    await m2.getByTestId('mock-done').click();
    await m2.waitFor({ state: 'detached' });

    // 5. Back, story bank from the list and from the behavioral sheet, delete with confirm
    await page.evaluate(() => scrollTo(0, 0));
    await page.getByRole('button', { name: 'الشركات' }).first().click();
    await page.getByTestId('interview-list').waitFor();
    check(page.url().endsWith('#/practice/interview'), 'back to list');
    await page.getByTestId('open-bank').click();
    const bank = page.getByRole('dialog', { name: 'بنك القصص' });
    await bank.getByTestId('story-row').first().click();
    await bank.getByTestId('story-train').waitFor();
    await bank.getByTestId('story-delete').click();
    await shot(`${theme}-11-delete-confirm`);
    await bank.getByTestId('story-delete-confirm').click();
    await bank.getByText('بنك القصص فاضي').waitFor();
    await shot(`${theme}-12-bank-empty`); await sane(theme + ' bank empty');
    await bank.getByRole('button', { name: 'إغلاق' }).click();
    await bank.waitFor({ state: 'detached' });
    await page.goBack(); // practice root
    await page.getByTestId('faang-card').waitFor();
    check(page.url().endsWith('#/practice'), 'back to practice ' + page.url());
    await page.getByTestId('practice').getByRole('button', { name: /Behavioral/ }).click();
    const beh = page.getByRole('dialog', { name: 'تحضير Behavioral' });
    check(await beh.locator('textarea').count() === 0, 'old textareas are gone');
    await beh.getByTestId('open-story-bank').click();
    await beh.getByTestId('story-bank').waitFor();
    await shot(`${theme}-13-behavioral-sheet`); await sane(theme + ' behavioral');
    await beh.getByRole('button', { name: 'إغلاق' }).click();
    report.push(theme + ' ok');
  }
  check(strayWrites === 0, 'stray writes ' + strayWrites);
  check(errors.length === 0, 'console errors: ' + errors.slice(0, 5).join(' | '));
  return report.join(', ') + `; chat/json mocked, state PUTs intercepted=${stateWrites}`;
}
