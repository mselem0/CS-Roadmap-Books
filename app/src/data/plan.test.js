import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { buildPlan, stageProgress } from './plan.js';
import { dayDone, weekdaySchedule } from '../game/plan.js';
const raw = readFileSync(new URL('../../../study-days-data.js', import.meta.url), 'utf8');
const archive = JSON.parse(raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1));
const plan = buildPlan(archive);
const state = { settings: { start: '2026-11-29', weekdays: [0,1,2,3,4] }, days: {}, activity: {} };
describe('v2 plan integration', () => {
  it('preserves legacy identities and PDF anchors while adding stable unique sessions', () => {
    expect(plan.curriculum.stages).toHaveLength(9);
    for (const day of archive.days) {
      const projected = plan.days.find(d => d.day === day.day);
      expect(projected.readPages).toEqual(day.readPages);
      expect(projected.read).toEqual(day.read);
    }
    const ids = [...plan.days, ...plan.optionalDays].map(d => d.day);
    expect(new Set(ids).size).toBe(ids.length);
    expect(buildPlan(archive).days.map(d => d.day)).toEqual(plan.days.map(d => d.day));
    expect(plan.days.findIndex(d => d.id === 'cpp.stl')).toBeLessThan(plan.days.findIndex(d => d.day === 5));
  });
  it('does not mutate input or state when projecting future dates', () => {
    const before = JSON.stringify(state), original = JSON.stringify(archive);
    const dates = weekdaySchedule(plan, state, '2026-12-01');
    expect(Object.keys(dates.dates)).toHaveLength(plan.days.length);
    expect(JSON.stringify(state)).toBe(before);
    expect(JSON.stringify(archive)).toBe(original);
  });
  it('keeps completed history on weekday changes and projects unfinished sessions only on selected days', () => {
    const st = structuredClone(state);
    const d = plan.days[0]; st.days[d.day] = { read: { done: true }, problems: Object.fromEntries(d.problems.map(p => [p[0]+':'+p[1], { level: 'solo' }])), items: { ex: true, extra: true }, recall: Object.fromEntries(d.recall.map((_,i) => [i,{grade:'yes'}])), doneAt: '2026-11-29' };
    expect(dayDone(d, st.days[d.day])).toBe(true);
    st.settings.weekdays = [1,2,3,4,5];
    const dates = weekdaySchedule(plan, st, '2026-12-01');
    expect(dates.dates[d.day]).toBe('2026-11-29');
    for (const day of plan.days.slice(1)) expect(st.settings.weekdays).toContain(new Date(dates.dates[day.day]+'T12:00:00Z').getUTCDay());
  });
  it('requires explicit evidence as well as every criterion for stage mastery', () => {
    const s = plan.curriculum.stages[0], st = { ...state, assessments: { [s.id]: { checks: Object.fromEntries(s.gate.map((_,i)=>[i,true])) } } };
    expect(stageProgress(plan, st, dayDone)[0].passed).toBe(false);
    st.assessments[s.id].evidence = 'repository + test run';
    expect(stageProgress(plan, st, dayDone)[0].passed).toBe(true);
  });
});
