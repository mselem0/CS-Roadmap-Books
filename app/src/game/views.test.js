import { describe, it, expect } from 'vitest';
import { buildPlan } from '../data/plan.js';
import { blank } from '../sync/store.js';
import {
  todaySummary, planView, streakDays, practiceInfo, applySetting, setBlocks, setWeekdays, toggleWeekday, setTheme, effectiveTheme,
  stageSessions, sessionInfo, searchPlan, editAssessment, recordedDays, clearDay, validateBackup, toggleFocusItem, startProblem, finishProblem, resetProblem, PLAN_PAGE_SIZE,
} from './views.js';

const lesson = (id, title, extra = {}) => ({ id, title, learn: 'learn ' + title, focus: 'focus', apply: 'apply', recall: 'q', problems: [['lc', id + '-p', 'Problem ' + id, 'idea']], ...extra });
const stage = (id, title, ids, extra = {}) => ({ id, title, goal: 'goal', gate: ['g1', 'g2'], sources: [{ title: 'Source ' + id, scope: 'scope', why: 'why', skip: 'skip' }], lessons: ids.map(i => lesson(i, 'Lesson ' + i)), ...extra });
const curriculum = { version: 2, stages: [stage('s1', 'Stage One', ['a1', 'a2']), stage('s2', 'Stage Two', ['b1', 'b2', 'b3'], { sources: [{ title: 'Transactions book', scope: 'ACID', why: 'x', skip: 'y' }] })] };
curriculum.stages[1].lessons.push(lesson('b-opt', 'Optional extra', { optional: true }));
const plan = buildPlan({ id: 't', days: [] }, curriculum);
const NOW = '2026-12-06'; // Sunday
const state = (over = {}) => { const s = blank(); s.settings.start = '2026-12-01'; return Object.assign(s, over); };
const finishDay = (s, d) => { s.days[d.day] = { read: { done: true }, items: { extra: true, close: true }, problems: Object.fromEntries(d.problems.map(([a, b]) => [`${a}:${b}`, { level: 'solo' }])), recall: { 0: { grade: 'yes' } }, u: 1 }; };

describe('todaySummary', () => {
  it('fresh state: first session, nothing done, no review due', () => {
    const t = todaySummary(plan, state(), NOW);
    expect(t.cur.id).toBe('a1');
    expect(t.doneTasks).toBe(0);
    expect(t.totalTasks).toBeGreaterThan(0);
    expect(t.started).toBe(false);
    expect(t.completedSessions).toBe(0);
    expect(t.remainingSessions).toBe(plan.days.length);
    expect(t.stage.id).toBe('s1');
    expect(t.gatePending).toBe(false);
    expect(t.next.id).toBe('a2');
    expect(t.reviewDue).toBe(0);
    expect(t.streak).toBe(0);
    expect(t.steps.map(s => s.id)).toEqual(['learn', 'solve', 'recall']);
  });
  it('tracks partial progress per step and the weekly minutes', () => {
    const s = state({ activity: { '2026-12-06': 30, '2026-12-01': 45, '2026-11-20': 99 } });
    s.days[plan.days[0].day] = { read: { done: true }, items: {}, problems: {}, recall: {}, u: 1 };
    const t = todaySummary(plan, s, NOW);
    expect(t.doneTasks).toBe(1);
    expect(t.started).toBe(true);
    expect(t.steps[0]).toMatchObject({ id: 'learn', done: 1, total: 1, complete: true });
    expect(t.steps[1].complete).toBe(false);
    expect(t.minutes).toBe(75); // the 99 is outside the last 7 days
    expect(t.todayMinutes).toBe(30);
    expect(t.taskFraction).toBeCloseTo(1 / t.totalTasks);
  });
  it('flags a pending mastery gate once the stage sessions are done but the gate is not passed', () => {
    const s = state();
    plan.days.filter(d => d.stageId === 's1').forEach(d => finishDay(s, d));
    const t = todaySummary(plan, s, NOW);
    expect(t.completedSessions).toBe(2);
    expect(t.stage.id).toBe('s1');
    expect(t.gatePending).toBe(true);
    s.assessments.s1 = { evidence: 'proof', checks: { 0: true, 1: true } };
    const passed = todaySummary(plan, s, NOW);
    expect(passed.gatePending).toBe(false);
    expect(passed.stage.id).toBe('s2');
    expect(passed.passedStages).toBe(1);
  });
  it('counts review-due problems', () => {
    const s = state();
    s.retry['lc:x'] = { src: 'lc', id: 'x', name: 'X', due: '2026-12-05', attempts: [], u: 1 };
    s.retry['lc:y'] = { src: 'lc', id: 'y', name: 'Y', due: '2026-12-20', attempts: [], u: 1 };
    expect(todaySummary(plan, s, NOW).reviewDue).toBe(1);
  });
  it('is finished (no current session) when everything is done', () => {
    const s = state();
    plan.days.forEach(d => finishDay(s, d));
    const t = todaySummary(plan, s, NOW);
    expect(t.cur).toBeNull();
    expect(t.totalTasks).toBe(0);
    expect(t.steps).toEqual([]);
    expect(t.next).toBeNull();
  });
});

describe('streakDays', () => {
  it('counts consecutive study days, skipping rest days, tolerating an empty today', () => {
    const s = state({ activity: { '2026-12-03': 20, '2026-12-02': 20 } });
    expect(streakDays(s, '2026-12-06')).toBe(2); // Sun (today, empty) -> Fri/Sat rest -> Thu, Wed
  });
  it('breaks on a missed study day', () => {
    const s = state({ activity: { '2026-12-03': 20, '2026-12-01': 20 } });
    expect(streakDays(s, '2026-12-03')).toBe(1);
  });
  it('is zero without activity', () => expect(streakDays(state(), NOW)).toBe(0));
  it('keeps the run through a missed study day when a ❄️ save was earned', () => {
    // start 2026-11-02 (Mon): week 1 fully active earns a save, Mon 9 Nov missed, then active again
    const act = Object.fromEntries(['02', '03', '04', '05', '06', '07', '08'].map(d => [`2026-11-${d}`, 20]));
    const s = state({ activity: { ...act, '2026-11-10': 20 } }); s.settings.start = '2026-11-02';
    expect(streakDays(s, '2026-11-10')).toBe(8);
  });
  it('is the same number the Today summary and the badges use', () => {
    const s = state({ activity: { '2026-12-03': 20, '2026-12-02': 20 } });
    expect(todaySummary(plan, s, '2026-12-06').streak).toBe(streakDays(s, '2026-12-06'));
  });
  it('counts a finished-day stamp as activity', () => {
    const s = state({ days: { 1: { doneAt: '2026-12-02', items: {}, read: {}, problems: {}, recall: {} } } });
    expect(streakDays(s, '2026-12-02')).toBe(1);
  });
});

describe('planView', () => {
  it('falls back to the current stage for an unknown stage id', () => {
    expect(planView(plan, state(), { stageId: 'nope', now: NOW }).stage.id).toBe('s1');
    expect(planView(plan, state(), { stageId: 's2', now: NOW }).stage.id).toBe('s2');
  });
  it('totals, optional lessons and the focus session', () => {
    const v = planView(plan, state(), { stageId: 's2', now: NOW });
    expect(v.total).toBe(5);
    expect(v.completed).toBe(0);
    expect(v.selectedOptional.map(d => d.id)).toEqual(['b-opt']);
    expect(v.focusDay.id).toBe('a1');
    expect(v.focusDone).toBe(false);
  });
  it('searches lessons (incl. optional) and sources, case-insensitively', () => {
    const lessons = planView(plan, state(), { filter: 'LESSON b2', now: NOW });
    expect(lessons.searchResults.map(d => d.id)).toEqual(['b2']);
    const opt = planView(plan, state(), { filter: 'optional', now: NOW });
    expect(opt.searchResults[0]).toMatchObject({ id: 'b-opt', optional: true });
    const sources = planView(plan, state(), { filter: 'transactions', now: NOW });
    expect(sources.sourceMatches).toHaveLength(1);
    expect(sources.combinedResults[0]).toMatchObject({ type: 'source' });
    expect(planView(plan, state(), { filter: '   ', now: NOW }).combinedResults).toEqual([]);
  });
  it('filters by status and paginates', () => {
    const s = state();
    finishDay(s, plan.days.find(d => d.id === 'b1'));
    const remaining = planView(plan, s, { stageId: 's2', status: 'remaining', now: NOW });
    expect(remaining.visibleDays.map(d => d.id)).toEqual(['b2', 'b3']);
    expect(planView(plan, s, { stageId: 's2', status: 'completed', now: NOW }).visibleDays.map(d => d.id)).toEqual(['b1']);
    const lots = { ...plan, days: Array.from({ length: 20 }, (_, i) => ({ ...plan.days[0], id: 'x' + i, day: 5000 + i, stageId: 's1' })) };
    const paged = planView(lots, state(), { stageId: 's1', page: 2, now: NOW });
    expect(paged.pageCount).toBe(Math.ceil(20 / PLAN_PAGE_SIZE));
    expect(paged.pageDays).toHaveLength(20 - 2 * PLAN_PAGE_SIZE);
  });
  it('week window starts on Sunday and moves by offset', () => {
    const v = planView(plan, state(), { now: NOW });
    expect(v.weekDates[0]).toBe('2026-12-06');
    expect(v.weekDates).toHaveLength(7);
    expect(v.weekDays[0].isToday).toBe(true);
    expect(planView(plan, state(), { now: NOW, weekOffset: -1 }).weekDates[0]).toBe('2026-11-29');
  });
});

describe('editAssessment', () => {
  it('creates and stamps the stage record', () => {
    const s = blank();
    editAssessment(s, 's1', x => { x.evidence = 'e'; }, 5);
    expect(s.assessments.s1).toMatchObject({ evidence: 'e', checks: {}, version: 2, u: 5 });
    editAssessment(s, 's1', x => { x.checks[0] = true; }, 6);
    expect(s.assessments.s1.checks[0]).toBe(true);
    expect(s.assessments.s1.u).toBe(6);
  });
});

describe('practiceInfo', () => {
  it('summarises solved / independent / mastered and the due queue', () => {
    const s = state();
    s.days[1] = { problems: { 'lc:a': { level: 'solo', attempts: [{ id: '1', at: '2026-11-20', result: 'solo', accepted: true }, { id: '2', at: '2026-11-29', result: 'solo', accepted: true }] }, 'lc:b': { level: 'hint', attempts: [{ id: '3', at: '2026-11-30', result: 'hint', accepted: true }] } }, u: 1 };
    s.retry['lc:b'] = { src: 'lc', id: 'b', name: 'B', due: '2026-12-05', attempts: [], u: 1 };
    const i = practiceInfo(s, NOW);
    expect(i).toMatchObject({ solved: 2, independent: 1, mastered: 1, t: NOW });
    expect(i.queue).toHaveLength(1);
  });
});

describe('practiceInfo with a plan', () => {
  it('derives goal, stage rules and the suggestion from the curriculum', () => {
    const i = practiceInfo(state(), NOW, plan);
    expect(i.goal).toBe(5); // a1 a2 b1 b2 b3 (optional lesson excluded)
    expect(i.stage).toEqual({ id: 's1', title: 'Stage One' });
    expect(i.weekTarget).toBe(0);                       // unknown stage ids have no target
    expect(i.next).toMatchObject({ key: 'lc:a1-p', lessonTitle: 'Lesson a1', url: 'https://leetcode.com/problems/a1-p/' });
    expect(i.mocks.open).toBe(true); // this plan has no algorithms stage, so nothing to wait for
  });
  it('in-session attempts feed the totals and the review queue without double counting', () => {
    const s = state(), d = plan.days[0], p = { src: 'lc', id: 'a1-p', name: 'A1', key: 'lc:a1-p' };
    s.days[d.day] = { items: {}, read: {}, problems: { [p.key]: {} }, recall: {}, u: 1 };
    finishProblem(s, d.day, p, 'solo', { accepted: true }, { now: 5, date: '2026-12-03', id: 'x' });
    s.practice.log.l = { name: 'A1', url: 'https://leetcode.com/problems/a1-p/', result: 'solo', accepted: true, at: '2026-12-06', attempts: [], u: 1 };
    const i = practiceInfo(s, NOW, plan);
    expect(i).toMatchObject({ solved: 1, independent: 1, weekSolved: 1 });
    expect(i.queue).toHaveLength(1);
    expect(i.next.key).toBe('lc:a2-p'); // the solved one is skipped
  });
});

describe('settings helpers', () => {
  it('stamps settings and validates block lengths', () => {
    const s = blank();
    expect(setBlocks(s, { read: 4, solve: 60, recall: 30 }, 5)).toBe(false);
    expect(s.settings.blocks).toEqual({ read: 90, solve: 60, recall: 30 });
    expect(setBlocks(s, { read: '50', solve: 80, recall: 20 }, 7)).toBe(true);
    expect(s.settings.blocks).toEqual({ read: 50, solve: 80, recall: 20 });
    expect(s.settings.u).toBe(7);
    applySetting(s, x => { x.muted = false; }, 9);
    expect(s.settings.u).toBe(9);
  });
  it('requires exactly five study weekdays', () => {
    const s = blank();
    expect(setWeekdays(s, [0, 1, 2, 3])).toBe(false);
    expect(setWeekdays(s, [1, 2, 3, 4, 5], 3)).toBe(true);
    expect(s.settings.weekdays).toEqual([1, 2, 3, 4, 5]);
    expect(toggleWeekday([1, 2], 2)).toEqual([1]);
    expect(toggleWeekday([1], 4)).toEqual([1, 4]);
  });
  it('accepts system | light | dark only, and resolves the effective scheme', () => {
    const s = blank();
    setTheme(s, 'dark'); expect(s.settings.theme).toBe('dark');
    setTheme(s, 'sepia'); expect(s.settings.theme).toBe('dark');
    setTheme(s, 'system'); expect(s.settings.theme).toBe('system');
    expect(effectiveTheme('system', true)).toBe('dark');
    expect(effectiveTheme('system', false)).toBe('light');
    expect(effectiveTheme('light', true)).toBe('light');
    expect(effectiveTheme('dark', false)).toBe('dark');
  });
  it('lists recorded days and clears one, resetting its gate ticks', () => {
    const s = state();
    const d = plan.days[0];
    expect(recordedDays(plan, s)).toEqual([]);
    finishDay(s, d);
    s.assessments.s1 = { evidence: 'e', checks: { 0: true }, u: 1 };
    expect(recordedDays(plan, s).map(x => x.id)).toEqual([d.id]);
    clearDay(s, d, 50);
    expect(recordedDays(plan, s)).toEqual([]);
    expect(s.assessments.s1.checks).toEqual({});
    expect(s.assessments.s1.evidence).toBe('e');
  });
  it('validates backup files', () => {
    expect(validateBackup({ version: 6, days: {}, settings: {} })).toBeTruthy();
    expect(() => validateBackup({ version: 4, days: {}, settings: {} })).toThrow(/غير مدعومة/);
    expect(() => validateBackup({ version: 6, days: [], settings: {} })).toThrow();
    expect(() => validateBackup(null)).toThrow();
    expect(() => validateBackup({ version: 6, days: {}, settings: {} }, 20_000_000)).toThrow(/كبير/);
  });
});

describe('study mutators', () => {
  const p = { src: 'lc', id: 'two-sum', name: 'Two Sum', key: 'lc:two-sum' };
  it('toggles a focus item on and off, creating the day', () => {
    const s = blank();
    toggleFocusItem(s, 9, 'f0', 10);
    expect(s.days[9].items.f0).toBe('focus');
    expect(s.days[9].u).toBe(10);
    toggleFocusItem(s, 9, 'f0', 11);
    expect(s.days[9].items.f0).toBeUndefined();
  });
  it('start -> finish records the attempt, minutes and its FSRS retry card', () => {
    const s = blank();
    startProblem(s, 3, p, 1_000_000);
    expect(s.days[3].problems[p.key].startedAt).toBe(1_000_000);
    const a = finishProblem(s, 3, p, 'solo', { accepted: true, aiHelp: false, complexity: ' O(n) ', submission: 'https://leetcode.com/submissions/1' }, { now: 1_000_000 + 12 * 60000, date: '2026-12-06', id: 'att1' });
    const q = s.days[3].problems[p.key];
    expect(a).toMatchObject({ id: 'att1', result: 'solo', accepted: true, minutes: 12, complexity: 'O(n)' });
    expect(q.level).toBe('solo');
    expect(q.startedAt).toBeUndefined();
    expect(q.attempts).toHaveLength(1);
    expect(s.retry[p.key]).toMatchObject({ due: '2026-12-09', level: 'solo', card: { reps: 1, lapses: 0, due: '2026-12-09' } }); // Good on a first attempt: ~3 days
  });
  it('a non-accepted or failed attempt keeps history but does not set a level', () => {
    const s = blank();
    startProblem(s, 3, p, 0);
    finishProblem(s, 3, p, 'solo', { accepted: false }, { now: 60000, date: '2026-12-06' });
    expect(s.days[3].problems[p.key].level).toBeUndefined();
    startProblem(s, 3, p, 0);
    finishProblem(s, 3, p, 'fail', { accepted: true }, { now: 60000, date: '2026-12-06' });
    const q = s.days[3].problems[p.key];
    expect(q.accepted).toBe(false);
    expect(q.attempts).toHaveLength(2);
  });
  it('drops an untrusted submission url', () => {
    const s = blank();
    startProblem(s, 3, p, 0);
    const a = finishProblem(s, 3, p, 'solo', { accepted: true, submission: 'https://evil.example/x' }, { now: 60000, date: '2026-12-06' });
    expect(a.submission).toBe('');
  });
  it('reset clears the running clock and level but keeps attempts', () => {
    const s = blank();
    startProblem(s, 3, p, 0);
    finishProblem(s, 3, p, 'solo', { accepted: true }, { now: 60000, date: '2026-12-06' });
    resetProblem(s, 3, p.key, 99);
    const q = s.days[3].problems[p.key];
    expect(q.level).toBeUndefined();
    expect(q.attempts).toHaveLength(1);
    expect(q.u).toBe(99);
    expect(() => resetProblem(s, 44, 'nope')).not.toThrow();
  });
});

describe('stageSessions / sessionInfo / searchPlan', () => {
  it('groups a stage by week with dates and filters', () => {
    const r = stageSessions(plan, state(), { stageId: 's2', now: NOW });
    expect(r.stage.id).toBe('s2');
    expect(r.total).toBe(3);
    expect(r.groups.flatMap(g => g.rows).map(x => x.day.id)).toEqual(['b1', 'b2', 'b3']);
    expect(r.groups.every(g => g.week > 0 && g.rows.length > 0)).toBe(true);
    expect(r.optional.map(o => o.day.id)).toEqual(['b-opt']);
    expect(stageSessions(plan, state(), { stageId: 's2', status: 'completed', now: NOW }).shown).toBe(0);
    expect(stageSessions(plan, state(), { stageId: 'nope', now: NOW })).toBeNull();
    const s = state(); finishDay(s, plan.days.find(d => d.id === 'b1'));
    expect(stageSessions(plan, s, { stageId: 's2', status: 'completed', now: NOW }).shown).toBe(1);
  });
  it('builds a session preview', () => {
    const i = sessionInfo(plan, state(), 'b2', NOW);
    expect(i.stage.id).toBe('s2');
    expect(i.prev.id).toBe('b1');
    expect(i.next.id).toBe('b3');
    expect(i.problems[0].url).toContain('leetcode.com/problems/b2-p');
    expect(sessionInfo(plan, state(), 'b-opt', NOW).optional).toBe(true);
    expect(sessionInfo(plan, state(), 'missing', NOW)).toBeNull();
  });
  it('groups search results by stage', () => {
    const r = searchPlan(plan, state(), 'transactions', NOW);
    expect(r.count).toBeGreaterThan(0);
    expect(r.groups.every(g => g.stage.id === 's2')).toBe(true);
    expect(searchPlan(plan, state(), '', NOW).count).toBe(0);
  });
});
