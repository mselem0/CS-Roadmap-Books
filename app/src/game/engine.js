// The game, derived entirely from progress state: XP, level, title, streak + ❄️ saves, badges,
// unlocks and user-defined real rewards. Nothing here is stored, so it can never drift.
import { addDays, diffDays, today as todayIso } from './dates.js';
import { dayDone, plannedDate, studyWeekdays, isStudyDate } from './plan.js';
import { logEntries, mockEntries, RESULTS, problemSummary } from './practice.js';

export const XP = { read: 30, solo: 40, hint: 25, solution: 10, retrySolo: 20, recall: 5, notes: 15, quizPerPoint: 4, day: 50, video: 80, phase: 500, logFail: 10, mock: 60, story: 15, prep: 10 };
export const NOTES_MIN_WORDS = 150;
export const MAX_FREEZES = 2;

/** Total XP needed to reach `level` (level 1 = 0). Gentle quadratic curve: L25 ≈ 30k XP. */
export const xpForLevel = level => 50 * (level - 1) * (level - 1) + 50 * (level - 1);
export function levelFromXp(xp) {
  let L = 1;
  while (xpForLevel(L + 1) <= xp) L++;
  return { level: L, floor: xpForLevel(L), next: xpForLevel(L + 1) };
}

export const TITLES = [
  { from: 1, name: 'مستكشف', en: 'Explorer' },
  { from: 4, name: 'متدرّب', en: 'Apprentice' },
  { from: 8, name: 'مبرمج', en: 'Programmer' },
  { from: 13, name: 'مهندس', en: 'Engineer' },
  { from: 19, name: 'Senior', en: 'Senior' },
  { from: 25, name: 'Architect', en: 'Architect' },
];
export const titleFor = level => [...TITLES].reverse().find(t => level >= t.from);

export const UNLOCKS = [
  { id: 'sound:soft', kind: 'sound', name: 'أجراس ناعمة', level: 1 },
  { id: 'sound:wood', kind: 'sound', name: 'خشب', level: 5 },
  { id: 'map:lanterns', kind: 'map', name: 'فوانيس على الطريق', level: 9 },
];

/** Walk every plan day and retry, producing the XP ledger and raw counters. */
export function tally(plan, state) {
  const ledger = [];
  const add = (xp, why, day) => { if (xp) ledger.push({ xp, why, day }); };
  const c = { solved: 0, solo: 0, hint: 0, solution: 0, daysDone: 0, videos: 0, notesDays: 0, quizPerfect: 0, retrySolo: 0, focus3h: 0, hintFreeDays: 0, allClearDays: 0 };
  const blocks = state.settings?.blocks;
  for (const d of plan.days) {
    const s = state.days?.[d.day];
    if (!s) continue;
    if (s.read?.done) add(XP.read, 'قراءة', d.day);
    const probs = Object.entries(s.problems || {}).filter(([, p]) => p.level);
    for (const [, p] of probs) { add(XP[p.level], p.level, d.day); c[p.level]++; c.solved++; }
    if (d.kind === 'study' && probs.length && probs.length === (d.problems || []).length && probs.every(([, p]) => p.level === 'solo')) c.hintFreeDays++;
    const grades = Object.values(s.recall || {}).filter(r => r.grade);
    add(grades.length * XP.recall, 'مراجعة', d.day);
    if (grades.length && grades.length === (d.recall || []).length && grades.every(r => r.grade === 'yes')) c.allClearDays++;
    if ((s.notesWords || 0) >= NOTES_MIN_WORDS) { add(XP.notes, 'نوتس', d.day); c.notesDays++; }
    if (s.quiz?.total) { add(s.quiz.score * XP.quizPerPoint, 'كويز', d.day); if (s.quiz.score === s.quiz.total) c.quizPerfect++; }
    if (s.items?.video) { add(XP.video, 'فيديو', d.day); c.videos++; }
    if ((s.minutes || 0) >= 180) c.focus3h++;
    if (dayDone(d, s, blocks)) { add(XP.day, 'يوم كامل', d.day); c.daysDone++; }
  }
  for (const r of Object.values(state.retry || {})) {
    const n = (r.attempts || []).filter(a => a.level === 'solo').length;
    c.retrySolo += n;
    add(n * XP.retrySolo, 'إعادة', null);
  }
  // Practice layer: problems logged outside the plan, mock interviews, behavioral prep.
  for (const e of logEntries(state)) {
    const r = RESULTS[e.result];
    if (!r) continue;
    if (r.solved) { add(XP[e.result], e.result, null); c[e.result]++; c.solved++; } else add(XP.logFail, 'حاولت', null);
    const n = (e.attempts || []).filter(a => a.level === 'solo').length;
    c.retrySolo += n; add(n * XP.retrySolo, 'إعادة', null);
  }
  add(mockEntries(state).length * XP.mock, 'مقابلة تجريبية', null);
  add(Object.values(state.practice?.stories || {}).filter(x => x?.done).length * XP.story, 'قصة STAR', null);
  add(Object.values(state.practice?.prep || {}).filter(x => x?.done).length * XP.prep, 'تجهيز', null);
  const unique = problemSummary(state);
  c.solved = unique.filter(p => p.solved).length;
  c.solo = unique.filter(p => p.independent).length;
  const phaseDone = c.daysDone === plan.days.length && plan.days.length > 0;
  if (phaseDone) add(XP.phase, 'مرحلة كاملة', null);
  return { ledger, counters: c, phaseDone, xp: ledger.reduce((a, e) => a + e.xp, 0) };
}

/**
 * The one streak implementation (badges, XP, Today, weekly report and the heatmap all read it).
 * Walks calendar dates from the start: a date with activity (or a day finished that date) extends
 * the run; a planned rest day is neutral; a missed study day spends a ❄️ save if one is available,
 * otherwise the run resets (today never breaks it). A calendar week whose study days were all
 * active earns a save (max 2). `isStudy(date, n)` says whether `date` (the n-th calendar day) is a study day.
 */
export function streakCore(state, now, isStudy, start = state.settings?.start) {
  const act = state.activity || {};
  const stamped = new Set(Object.values(state.days || {}).map(x => x?.doneAt).filter(Boolean));
  const res = { current: 0, longest: 0, freezes: 0, used: [], cleanWeeks: 0 };
  if (!start || diffDays(start, now) < 0) return res;
  let run = 0, weekActive = 0, weekStudy = 0, weekFroze = false;
  const lastDay = diffDays(start, now);
  for (let i = 0; i <= lastDay; i++) {
    const date = addDays(start, i), n = i + 1;
    const study = isStudy(date, n);
    const active = date in act || stamped.has(date);
    if (active) run++;
    else if (study && date !== now) {
      if (res.freezes > 0) { res.freezes--; res.used.push(date); weekFroze = true; }
      else run = 0;
    }
    res.longest = Math.max(res.longest, run);
    if (study) { weekStudy++; if (active) weekActive++; }
    if (n % 7 === 0) {
      if (weekStudy > 0 && weekActive === weekStudy) { res.freezes = Math.min(MAX_FREEZES, res.freezes + 1); if (!weekFroze) res.cleanWeeks++; }
      weekActive = 0; weekStudy = 0; weekFroze = false;
    }
  }
  res.current = run;
  return res;
}

/** Plan-aware streak: v2 plans follow the chosen study weekdays; legacy plans follow the planned day numbers. */
export function streakInfo(plan, state, now = todayIso()) {
  const planned = new Set(plan.days.map(d => d.day));
  const span = Math.ceil(Math.max(...planned) / 7) * 7;
  const weekdays = studyWeekdays(state.settings);
  return streakCore(state, now, (date, n) => (plan.version >= 2 ? isStudyDate(date, weekdays) : planned.has(n) || n > span)); // after the volume's weeks every day counts
}

/** Plan-less streak (weekly report, heatmap): study days are the chosen weekdays. */
export function streakFor(state, now = todayIso()) {
  const weekdays = studyWeekdays(state.settings);
  return streakCore(state, now, date => isStudyDate(date, weekdays));
}

export const BADGES = [
  { id: 'first-step', icon: '👣', name: 'أول خطوة', desc: 'خلّصت أول يوم', test: g => g.c.daysDone >= 1 },
  { id: 'week-one', icon: '🗓️', name: 'أسبوع كامل', desc: 'خلّصت أول 6 أيام', test: g => g.c.daysDone >= 6 },
  { id: 'streak-7', icon: '🔥', name: 'نار هادية', desc: '7 أيام ورا بعض', test: g => g.s.longest >= 7 },
  { id: 'streak-30', icon: '🌋', name: 'نار ما بتطفاش', desc: '30 يوم ورا بعض', test: g => g.s.longest >= 30 },
  { id: 'clean-week', icon: '🧊', name: 'من غير إنقاذ', desc: 'أسبوع كامل من غير ما تصرف ❄️', test: g => g.s.cleanWeeks >= 1 },
  { id: 'solved-10', icon: '🧩', name: 'عشرة', desc: '10 مسائل اتحلت', test: g => g.c.solved >= 10 },
  { id: 'solved-50', icon: '🏔️', name: 'خمسين', desc: '50 مسألة اتحلت', test: g => g.c.solved >= 50 },
  { id: 'solved-100', icon: '💯', name: 'المية', desc: '100 مسألة اتحلت', test: g => g.c.solved >= 100 },
  { id: 'solo-10', icon: '💪', name: 'لوحدي', desc: '10 مسائل من غير hint', test: g => g.c.solo >= 10 },
  { id: 'solo-50', icon: '🦾', name: 'دماغ مستقلة', desc: '50 مسألة من غير hint', test: g => g.c.solo >= 50 },
  { id: 'hint-free', icon: '🎯', name: 'يوم نضيف', desc: 'كل مسائل يوم لوحدك', test: g => g.c.hintFreeDays >= 1 },
  { id: 'retry-10', icon: '🔁', name: 'بيرجع أقوى', desc: '10 إعادات اتحلت لوحدك', test: g => g.c.retrySolo >= 10 },
  { id: 'first-pointer', icon: '👉', name: 'أول pointer', desc: 'خلّصت يوم الـ pointers الأول', test: g => g.done(23) },
  { id: 'linked-list', icon: '🔗', name: 'Linked List من الصفر', desc: 'Reverse Linked List لوحدك', test: g => g.level('lc:reverse-linked-list') === 'solo' },
  { id: 'clear-mind', icon: '🧠', name: 'دماغ صافية', desc: 'كل أسئلة مراجعة يوم «فاهم»', test: g => g.c.allClearDays >= 1 },
  { id: 'quiz-100', icon: '🏅', name: 'كويز كامل', desc: 'جبت الدرجة النهائية في كويز', test: g => g.c.quizPerfect >= 1 },
  { id: 'notes-10', icon: '📓', name: 'كشكول', desc: '10 أيام نوتس محترمة', test: g => g.c.notesDays >= 10 },
  { id: 'deep-focus', icon: '⏳', name: 'تركيز عميق', desc: '3 ساعات متسجلة في يوم', test: g => g.c.focus3h >= 1 },
  { id: 'first-video', icon: '🎥', name: 'على الهوا', desc: 'سجّلت أول فيديو', test: g => g.c.videos >= 1 },
  { id: 'builder', icon: '🛠️', name: 'بنّاء', desc: 'خلّصت يوم المشروع', test: g => g.done(46) },
  { id: 'phase-cpp', icon: '🏁', name: 'قرية C++', desc: 'خلّصت مرحلة C++ كلها', test: g => g.phaseDone },
];

export const REWARD_RULES = {
  level: { label: 'توصل لمستوى', unit: '' },
  solved: { label: 'تحل', unit: 'مسألة' },
  streak: { label: 'Streak', unit: 'يوم' },
  days: { label: 'تخلّص', unit: 'يوم' },
  phase: { label: 'تخلّص المرحلة', unit: '' },
};

export function computeGame(plan, state, now = todayIso()) {
  const t = tally(plan, state);
  const s = streakInfo(plan, state, now);
  const lv = levelFromXp(t.xp);
  const blocks = state.settings?.blocks;
  const ctx = {
    c: t.counters, s, phaseDone: t.phaseDone,
    done: n => { const d = plan.days.find(x => x.day === n); return Boolean(d && dayDone(d, state.days?.[n], blocks)); },
    level: key => { for (const ds of Object.values(state.days || {})) { const p = ds.problems?.[key]; if (p?.level) return p.level; } return null; },
  };
  const badges = BADGES.map(b => ({ ...b, earned: Boolean(b.test(ctx)) }));
  const unlocks = UNLOCKS.map(u => ({ ...u, open: lv.level >= u.level }));
  const metric = { level: lv.level, solved: t.counters.solved, streak: s.longest, days: t.counters.daysDone, phase: t.phaseDone ? 1 : 0 };
  const rewards = Object.entries(state.rewards || {}).filter(([, r]) => r && !r.deleted).map(([id, r]) => {
    const target = r.rule.type === 'phase' ? 1 : r.rule.value;
    const have = metric[r.rule.type] || 0;
    return { id, ...r, have, target, earned: have >= target };
  });
  return {
    xp: t.xp, ledger: t.ledger, counters: t.counters, phaseDone: t.phaseDone,
    level: lv.level, levelFloor: lv.floor, levelNext: lv.next, title: titleFor(lv.level),
    streak: s, badges, unlocks, rewards,
  };
}

/** XP gained by an action, computed as a diff of two states (used for the floating "+40"). */
export function xpDelta(plan, before, after) {
  return tally(plan, after).xp - tally(plan, before).xp;
}

export { plannedDate };
