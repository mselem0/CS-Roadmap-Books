// تمرّن: problem counter + quick log, "راجع النهارده" queue, weekly mock interview, behavioral prep.
import { useState } from 'preact/hooks';
import { useStore, setUi, ui, touch } from '../sync/store.js';
import { PLAN, PHASES, act } from '../lib/game.js';
import { today, addDays } from '../game/dates.js';
import { currentDay } from '../game/plan.js';
import {
  PRACTICE, RESULTS, DIFFS, PATTERNS, MOCK_PLACES, STORIES, PREP,
  parseProblem, makeEntry, reviewQueue, logEntries, solvedTotal, solvedBetween, weekOf, weekRange,
  phaseStartWeek, weeklyTarget, practiceGates, mockEntries, mockThisWeek, storyDone, prepDone, behavioralProgress,
} from '../game/practice.js';
import { AR, Icon, fmtDate, toast } from '../lib/ui.jsx';
import { RetryCard } from '../study/Problems.jsx';

/** Everything the screen and the home tiles need, in one place. */
export function practiceInfo(state) {
  const t = today(), start = state.settings.start || t;
  const calWeek = weekOf(start, t), [from, to] = weekRange(start, calWeek);
  // Gates and labels follow study progress (same week as the home screen), so a pause doesn't
  // skip ahead; past the detailed plan, keep counting calendar weeks after its last week.
  const cur = currentDay(PLAN, state), lastWeek = PLAN.days.at(-1).week;
  const week = cur ? cur.week : Math.max(lastWeek + 1, calWeek);
  const p3 = phaseStartWeek(PHASES, 3), p4 = phaseStartWeek(PHASES, 4);
  const target = weeklyTarget(week, p3, p4);
  return {
    t, week, from, to, p3, target, gates: practiceGates(week),
    total: solvedTotal(state), goal: PRACTICE.goal, thisWeek: solvedBetween(state, from, to),
    queue: reviewQueue(state, t), mock: mockThisWeek(state, from, to),
  };
}

const Bar = ({ value, max, tone = 'moss' }) => <div class={'bar-track ' + tone} role="progressbar" aria-valuenow={value} aria-valuemax={max}><i style={{ width: Math.min(100, max ? value / max * 100 : 0) + '%' }} /></div>;

function Counter({ info }) {
  const { total, goal, thisWeek, target, week } = info;
  return (
    <section class="card counter">
      {total > 0
        ? <p class="ct-num"><span class="num">{AR(total)}</span><small> من {AR(goal)} مسألة</small></p>
        : <p class="ct-num zero"><small>لسه ما بدأتش — هدفك {AR(goal)} مسألة</small></p>}
      <Bar value={total} max={goal} />
      <p class="faint ct-cap">{total >= goal ? 'وصلت للهدف 🎉' : `باقي ${AR(goal - total)} مسألة`}</p>
      {target > 0 && <div class="ct-week">
        <p class="ct-wrow"><span>هدف الأسبوع {AR(week)}</span><b class="num">{AR(thisWeek)} / {AR(target)}</b></p>
        <Bar value={thisWeek} max={target} tone="gold" />
      </div>}
    </section>
  );
}

function ReviewList({ info }) {
  const q = info.queue;
  if (!q.length) return <p class="muted review-empty">مفيش مراجعة النهارده. اللي بتحله بمساعدة بيرجعلك هنا بعد ٣ أيام ثم ٧.</p>;
  return (
    <section class="review">
      <h2 class="sec-h">راجع النهارده <span class="chip num">{AR(q.length)}</span></h2>
      <div class="pgrid">{q.map(r => <RetryCard key={r.kind + r.key} r={r} />)}</div>
    </section>
  );
}

function LogForm({ onDone }) {
  const [text, setText] = useState(''), [pattern, setPattern] = useState(ui.lastPattern || PATTERNS[0]);
  const [diff, setDiff] = useState('medium'), [result, setResult] = useState('solo'), [timed, setTimed] = useState(false), [minutes, setMinutes] = useState('');
  const submit = e => {
    e.preventDefault();
    const { name, url } = parseProblem(text);
    if (!name) return;
    const entry = makeEntry({ name, url, pattern, diff, result, timed, minutes: +minutes }, today());
    act(st => { st.practice.log[crypto.randomUUID?.() || String(Date.now())] = entry; }, e.submitter || e.currentTarget);
    setUi({ lastPattern: pattern });
    toast('✓', 'اتسجلت المسألة');
    onDone();
  };
  return (
    <form class="card logform" onSubmit={submit}>
      <label class="field">اسم المسألة أو لينكها<input dir="auto" autofocus value={text} onInput={e => setText(e.currentTarget.value)} placeholder="Two Sum أو https://leetcode.com/problems/…" required /></label>
      <div class="lf-block"><span class="faint">حليتها إزاي؟</span>
        <div class="seg res" role="group">{Object.entries(RESULTS).map(([k, v]) => <button type="button" key={k} class={result === k ? 'on ' + v.c : ''} aria-pressed={result === k} onClick={() => setResult(k)}>{v.i} {v.t}</button>)}</div>
        {result !== 'solo' && <p class="faint lf-note">هترجعلك للمراجعة بعد {AR(3)} أيام وبعدها {AR(7)}.</p>}
      </div>
      <details class="more-det"><summary>تفاصيل أكتر</summary>
        <div class="lf-grid">
          <label class="field">النمط<select value={pattern} onChange={e => setPattern(e.currentTarget.value)}>{PATTERNS.map(p => <option key={p}>{p}</option>)}</select></label>
          <div class="lf-block"><span class="faint">الصعوبة</span><div class="seg" role="group">{DIFFS.map(([k, v]) => <button type="button" key={k} class={diff === k ? 'on' : ''} aria-pressed={diff === k} onClick={() => setDiff(k)}>{v}</button>)}</div></div>
        </div>
        <div class="row lf-timed">
          <label class="check"><input type="checkbox" checked={timed} onChange={e => setTimed(e.currentTarget.checked)} /><span>بتايمر</span></label>
          {timed && <label class="inline">كام دقيقة <input class="input num" type="number" min="1" max="240" value={minutes} onInput={e => setMinutes(e.currentTarget.value)} style={{ width: 80 }} /></label>}
        </div>
      </details>
      <div class="row lf-actions"><button class="btn seal lg" type="submit"><Icon name="check" size={16} />سجّل</button><button class="btn ghost" type="button" onClick={onDone}>إلغاء</button></div>
    </form>
  );
}

function RecentLog({ state }) {
  const [all, setAll] = useState(false);
  const rows = logEntries(state), list = all ? rows : rows.slice(0, 6);
  if (!rows.length) return null;
  const del = id => act(st => { const e = st.practice.log[id]; if (e) { e.deleted = true; touch(e); } });
  const byDiff = Object.fromEntries(DIFFS);
  return (
    <section class="card recent">
      <h2 class="sec-h">آخر اللي سجلته</h2>
      <ul class="lg-list">{list.map(e => (
        <li key={e.id}>
          <span class={'lvl ' + RESULTS[e.result].c}>{RESULTS[e.result].i}</span>
          <div class="lg-main">
            {e.url ? <a href={e.url} target="_blank" rel="noopener"><bdi dir="ltr">{e.name}</bdi></a> : <b><bdi dir="ltr">{e.name}</bdi></b>}
            <small class="faint"><bdi dir="ltr">{e.pattern}</bdi> · {byDiff[e.diff]}{e.minutes ? ` · ${AR(e.minutes)} د` : ''} · {fmtDate(e.at, { day: 'numeric', month: 'short' })}{e.cleared ? ' · ✓ اتراجعت' : ''}</small>
          </div>
          <button class="btn ghost sm" onClick={() => del(e.id)} aria-label={`احذف ${e.name}`}>احذف</button>
        </li>))}
      </ul>
      {rows.length > 6 && <button class="btn ghost sm" onClick={() => setAll(!all)}>{all ? 'أقل' : `كل التسجيلات (${AR(rows.length)})`}</button>}
    </section>
  );
}

function MockCard({ state, info }) {
  const [where, setWhere] = useState('pramp'), [note, setNote] = useState('');
  const mocks = mockEntries(state);
  if (!info.gates.mocks) return null;
  const save = e => {
    e.preventDefault();
    act(st => { st.practice.mocks[crypto.randomUUID?.() || String(Date.now())] = { at: today(), where, note: note.trim(), u: Date.now() }; }, e.submitter);
    setNote('');
  };
  const del = id => act(st => { const m = st.practice.mocks[id]; if (m) { m.deleted = true; touch(m); } });
  const place = Object.fromEntries(MOCK_PLACES);
  return (
    <section class="card mock">
      <h2 class="sec-h">مقابلة تجريبية أسبوعية</h2>
      <p class="muted">مقابلة واحدة كل أسبوع على <bdi dir="ltr">Pramp</bdi> أو <bdi dir="ltr">interviewing.io</bdi> أو مع صاحبك — وتكلّم بالإنجليزي بصوت عالي وإنت بتحل.</p>
      {info.mock
        ? <p class="done-line">✓ عملت مقابلة الأسبوع ده ({fmtDate(info.mock.at, { weekday: 'long' })}). برافو.</p>
        : <form class="mock-form" onSubmit={save}>
          <div class="seg" role="group">{MOCK_PLACES.map(([k, v]) => <button type="button" key={k} class={where === k ? 'on' : ''} aria-pressed={where === k} onClick={() => setWhere(k)}>{v}</button>)}</div>
          <label class="field">تأمل سريع بعد المقابلة — إيه اللي مشي كويس؟ وإيه اللي هتحسّنه؟<textarea class="input" rows="3" value={note} onInput={e => setNote(e.currentTarget.value)} placeholder="مثلاً: شرحت الفكرة قبل الكود كويس، بس نسيت أحسب الـ complexity." /></label>
          <button class="btn primary" type="submit">خلصت المقابلة — سجّل</button>
        </form>}
      {mocks.length > 0 && <ul class="lg-list mocks">{mocks.slice(0, 4).map(m => (
        <li key={m.id}><span class="lvl solo">🎤</span><div class="lg-main"><b>{place[m.where] || m.where}</b><small class="faint">{fmtDate(m.at, { day: 'numeric', month: 'long' })}</small>{m.note && <p class="mock-note">{m.note}</p>}</div><button class="btn ghost sm" onClick={() => del(m.id)} aria-label="احذف">احذف</button></li>))}</ul>}
    </section>
  );
}

function Behavioral({ state, info }) {
  const [a, b] = behavioralProgress(state);
  const [openStory, setOpenStory] = useState(null);
  if (!info.gates.behavioral) return null;
  const toggleStory = (id, on) => act(st => { const x = st.practice.stories[id] ||= {}; x.done = on; touch(x); });
  const setStoryText = (id, text) => act(st => { const x = st.practice.stories[id] ||= {}; x.text = text; touch(x); });
  const togglePrep = (id, on) => act(st => { const x = st.practice.prep[id] ||= {}; x.done = on ? today() : null; touch(x); });
  return (
    <section class="card behav">
      <div class="row"><h2 class="sec-h">تحضير الـ Behavioral والتقديم</h2><span class="spacer" /><span class="chip num">{AR(a)} / {AR(b)}</span></div>
      <Bar value={a} max={b} />
      <h3 class="sub-h">٨ قصص STAR</h3>
      <p class="faint">قصة = Situation · Task · Action · Result. اكتب نقاطها وقولها بالإنجليزي بصوت عالي.</p>
      <ul class="checklist">{STORIES.map(s => {
        const on = storyDone(state, s.id), st = state.practice.stories[s.id] || {};
        return (
          <li key={s.id} class={on ? 'on' : ''}>
            <label class="check"><input type="checkbox" checked={on} onChange={e => toggleStory(s.id, e.currentTarget.checked)} /><span><bdi dir="ltr">{s.en}</bdi><small>{s.ar}</small></span></label>
            <button class="btn ghost sm" onClick={() => setOpenStory(openStory === s.id ? null : s.id)} aria-expanded={openStory === s.id}>{st.text ? 'نقاطها' : 'اكتب'}</button>
            {openStory === s.id && <textarea class="input story-text" rows="4" dir="auto" value={st.text || ''} onInput={e => setStoryText(s.id, e.currentTarget.value)} placeholder="S: …  T: …  A: …  R: …" />}
          </li>);
      })}</ul>
      <h3 class="sub-h">CV وتقديم</h3>
      <ul class="checklist">{PREP.map(p => (
        <li key={p.id} class={prepDone(state, p.id) ? 'on' : ''}><label class="check"><input type="checkbox" checked={prepDone(state, p.id)} onChange={e => togglePrep(p.id, e.currentTarget.checked)} /><span>{p.t}</span></label></li>))}</ul>
    </section>
  );
}

export function Practice() {
  const state = useStore(), info = practiceInfo(state);
  const [adding, setAdding] = useState(false);
  return (
    <div class="practice col-narrow">
      <header class="page-head"><h1 class="display">تمرّن</h1></header>
      <Counter info={info} />
      <ReviewList info={info} />
      {adding ? <LogForm onDone={() => setAdding(false)} /> : <button class="btn seal lg wide add-btn" onClick={() => setAdding(true)}><Icon name="plus" size={18} />سجّل مسألة</button>}
      <RecentLog state={state} />
      {info.gates.mocks && <MockCard state={state} info={info} />}
      {info.gates.behavioral && <Behavioral state={state} info={info} />}
    </div>
  );
}
