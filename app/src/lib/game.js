// Glue between the store and the game engine: `act()` runs a state change, then rewards it —
// floating XP, level-up / badge / reward celebrations — exactly once per achievement.
import { computeGame, tally } from '../game/engine.js';
import { dayDone, schedule } from '../game/plan.js';
import { today } from '../game/dates.js';
import { getState, update, touch, markActive } from '../sync/store.js';
import { toast, floatXp, celebrate, play, AR } from './ui.jsx';
import { buildPlan } from '../data/plan.js';

export const PLAN = buildPlan(window.STUDY_VOLUME);
export const BY_NUM = new Map([...PLAN.days, ...PLAN.optionalDays].map(d => [d.day, d]));

// The plan is small (≈50 days), so the game is simply recomputed on every render.
export const game = (state = getState()) => computeGame(PLAN, state);
/** Adaptive dates for every plan day (see game/plan.js). */
export const sched = (state = getState()) => schedule(PLAN, state, today());

/**
 * Apply a change and celebrate what it earned.
 * @param fn mutator receiving the state
 * @param anchor optional element the "+XP" floats from
 */
export function act(fn, anchor) {
  const s = getState();
  const xpBefore = tally(PLAN, s).xp;
  update(st => {
    fn(st); markActive();
    // Stamp the calendar date a day was completed (drives "done for today") and close its timer.
    for (const d of PLAN.days) {
      const ds = st.days[d.day]; if (!ds) continue;
      const done = dayDone(d, ds, st.settings.blocks);
      if (done && !ds.doneAt) {
        ds.doneAt = today(); touch(ds);
        const t = st.timer;
        if (t && !t.stopped && t.day === d.day) {
          const ms = t.acc + (t.running ? Date.now() - t.startedAt : 0), m = Math.floor(ms / 60000);
          if (m > 0) { st.activity[today()] = (st.activity[today()] || 0) + m; ds.minutes = (ds.minutes || 0) + m; }
          st.timer = { stopped: true, u: Date.now() };
        }
      } else if (!done && ds.doneAt) { delete ds.doneAt; touch(ds); }
    }
  });
  const after = getState();
  const g = game(after);
  const delta = g.xp - xpBefore;
  // Progress is evidence, not a reason to interrupt studying with a celebration.
  if (delta > 0 && after.settings.celebrations) floatXp(delta, anchor);
}

/** Announce new level / badges / earned rewards once, remembering them in state.seen. */
export function rewardCheck(g = game()) {
  const s = getState(), seen = s.seen ||= { badges: {}, level: 1, rewards: {} };
  seen.rewards ||= {};
  const snd = s.settings.sound, muted = s.settings.muted;
  let changed = false;
  const newBadges = g.badges.filter(b => b.earned && !seen.badges[b.id]);
  for (const b of newBadges) { seen.badges[b.id] = new Date().toISOString(); changed = true; }
  const newRewards = g.rewards.filter(r => r.earned && !seen.rewards[r.id]);
  for (const r of newRewards) { seen.rewards[r.id] = new Date().toISOString(); changed = true; }
  const leveled = g.level > (seen.level || 1);
  if (leveled) { seen.level = g.level; changed = true; }
  if (!changed) return;
  update(st => touch(st.seen));
  if (g.phaseDone && newBadges.some(b => b.id === 'phase-cpp')) {
    play(snd, 'up', muted);
    return celebrate({ glyph: '🏁', title: 'وصلت قرية C++', text: 'خلّصت أول مرحلة كاملة. المرحلة الجاية (Data Structures) اتفتحت.', cta: 'يلا' });
  }
  if (newRewards.length) {
    play(snd, 'up', muted);
    const r = newRewards[0];
    return celebrate({ glyph: '🎁', title: 'كسبت مكافأة', text: `«${r.title}» — إنت تستاهلها. روح خدها.`, cta: 'هاخدها 😄' });
  }
  if (leveled) {
    play(snd, 'up', muted);
    const unlocked = g.unlocks.filter(u => u.level === g.level);
    return celebrate({ glyph: '⛰️', title: `المستوى ${AR(g.level)}`, text: `بقيت «${g.title.name}».${unlocked.length ? ' اتفتحلك: ' + unlocked.map(u => u.name).join('، ') + '.' : ''}` });
  }
  for (const b of newBadges) { play(snd, 'up', muted); toast(b.icon, `بادج جديدة: ${b.name}`, b.desc, 5000); }
}
