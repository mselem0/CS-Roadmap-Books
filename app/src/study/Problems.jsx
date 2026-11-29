// Problem cards: start → live timer → finish as 💪 solo / 💡 hint / 📖 solution, with spaced retries
// and a 3-step Gemini hint ladder that never reveals the full solution.
import { useEffect, useState } from 'preact/hooks';
import { useStore, touch } from '../sync/store.js';
import { act } from '../lib/game.js';
import { AR, Bx, Icon, mmss, mins } from '../lib/ui.jsx';
import { addDays, today } from '../game/dates.js';
import { dayProblems } from '../game/plan.js';
import { REVIEW_STEPS, RESULTS, applyReview, reviewQueue } from '../game/practice.js';
import { chat, baseContext } from '../ai/api.js';
import { mdToHtml } from '../lib/md.js';

export const LEVELS = { solo: { t: 'لوحدي', i: '💪', c: 'solo' }, hint: { t: 'بـ hint', i: '💡', c: 'hint' }, solution: { t: 'شفت الحل', i: '📖', c: 'sol' } };
const RETRY = REVIEW_STEPS; // 3 then 7 days after help/failure; solved-alone plan problems come back once after 14
export const pUrl = (src, id) => src === 'lc' ? `https://leetcode.com/problems/${id}/` : `https://codeforces.com/problemset/problem/${id.slice(0, -1)}/${id.slice(-1)}`;
const pName = (src, id, name) => (src === 'cf' ? `CF ${id} — ` : '') + name;

function useTick(on) { const [, f] = useState(0); useEffect(() => { if (!on) return; const t = setInterval(() => f(x => x + 1), 1000); return () => clearInterval(t); }, [on]); }

function HintLadder({ day, p }) {
  const [hints, setHints] = useState([]), [busy, setBusy] = useState(false), [err, setErr] = useState(null);
  const next = hints.length + 1;
  async function more() {
    setBusy(true); setErr(null);
    let text = '';
    try {
      await chat({ mode: 'hint', messages: [{ role: 'user', text: `محتاج hint رقم ${next} للمسألة ${pName(p.src, p.id, p.name)}` }],
        context: baseContext({ dayNum: day.day, problem: { src: p.src, id: p.id, name: p.name, idea: p.idea, url: pUrl(p.src, p.id) }, hintLevel: next, previousHints: hints }),
        onText: (_, full) => { text = full; setHints(h => [...h.slice(0, next - 1), full]); } });
      act(st => { const d = st.days[day.day] ||= {}; d.hintsAsked = (d.hintsAsked || 0) + 1; touch(d); });
    } catch (e) { setErr(e.message); }
    setBusy(false);
  }
  return (
    <div class="hint-ladder">
      {hints.map((h, i) => <div class="hint" key={i}><span class="hint-n">{AR(i + 1)}</span><div dangerouslySetInnerHTML={{ __html: mdToHtml(h) }} /></div>)}
      {err && <p class="chat-err">{err}</p>}
      {next <= 3 && <button class="btn ghost sm" disabled={busy} onClick={more}><Icon name="spark" size={15} />{busy ? 'بيفكر…' : hints.length ? `hint أعمق (${AR(next)}/٣)` : 'hint من المرشد'}</button>}
    </div>
  );
}

export function ProblemCard({ day, p }) {
  const state = useStore();
  const s = state.days[day.day]?.problems?.[p.key] || {};
  const running = s.startedAt && !s.level;
  useTick(running);
  const [hint, setHint] = useState(false);
  const elapsed = running ? Date.now() - s.startedAt : 0;
  const start = () => act(st => { const d = st.days[day.day] ||= { items: {}, read: {}, problems: {}, recall: {} }; d.problems ||= {}; d.problems[p.key] = { startedAt: Date.now() }; touch(d); });
  const finish = (level, el) => act(st => {
    const d = st.days[day.day], q = d.problems[p.key];
    q.level = level; q.minutes = q.startedAt ? Math.max(1, Math.round((Date.now() - q.startedAt) / 60000)) : null; q.at = today(); delete q.startedAt;
    const plan = [...RETRY[level]];
    st.retry[p.key] = { src: p.src, id: p.id, name: p.name, level, due: addDays(today(), plan.shift()), rest: plan, attempts: st.retry[p.key]?.attempts || [], u: Date.now() };
    touch(d);
  }, el);
  const reset = () => act(st => { delete st.days[day.day].problems[p.key]; touch(st.days[day.day]); });
  return (
    <article class={'pcard' + (s.level ? ' done' : '') + (running ? ' running' : '') + (elapsed > 40 * 60000 ? ' hint-ok' : '')}>
      <div class="p-top"><a class="p-name" href={pUrl(p.src, p.id)} target="_blank" rel="noopener"><bdi dir="ltr">{pName(p.src, p.id, p.name)}</bdi> <span aria-hidden="true">↗</span></a><span class={'src ' + p.src}>{p.src === 'lc' ? 'LeetCode' : 'Codeforces'}</span></div>
      {p.idea && <p class="p-idea"><Bx t={p.idea} /></p>}
      <div class="p-act">
        {s.level ? <><span class={'lvl ' + LEVELS[s.level].c}>{LEVELS[s.level].i} {LEVELS[s.level].t}{s.minutes ? ' · ' + mins(s.minutes) : ''}</span><span class="spacer" /><button class="btn ghost sm" onClick={reset}>تعديل</button></>
          : running ? <>
            <span class="p-clock num">{mmss(elapsed)}</span>
            {elapsed > 40 * 60000 && <span class="p-hint-ok">عدّى ٤٠ دقيقة — مسموح hint</span>}
            <div class="p-finish"><span class="faint">خلصت؟</span>{Object.entries(LEVELS).map(([k, v]) => <button key={k} class={'btn sm lv ' + v.c} onClick={e => finish(k, e.currentTarget)}>{v.i} {v.t}</button>)}</div>
            <button class="btn ghost sm" onClick={reset}>إلغاء</button>
            <button class={'btn ghost sm' + (hint ? ' on' : '')} onClick={() => setHint(!hint)}><Icon name="spark" size={15} />hint</button>
          </> : <button class="btn primary sm" onClick={start}><Icon name="play" size={14} />ابدأ</button>}
      </div>
      {running && hint && <HintLadder day={day} p={p} />}
    </article>
  );
}

/** Re-solve card for anything in the review queue: a plan problem (state.retry) or a logged one (state.practice.log). */
export function RetryCard({ r }) {
  const solve = (level, el) => act(st => {
    const bag = r.kind === 'log' ? st.practice.log : st.retry, x = bag[r.key];
    if (x) bag[r.key] = { ...applyReview(x, level, today()), u: Date.now() };
  }, el);
  const url = r.url || (r.src ? pUrl(r.src, r.id) : '');
  const title = r.src ? pName(r.src, r.id, r.name) : r.name;
  const was = LEVELS[r.level] || RESULTS[r.level] || RESULTS.fail;
  return (
    <article class="pcard retry">
      <div class="p-top">{url ? <a class="p-name" href={url} target="_blank" rel="noopener"><bdi dir="ltr">{title}</bdi> ↗</a> : <span class="p-name"><bdi dir="ltr">{title}</bdi></span>}<span class={'lvl ' + was.c}>آخر مرة: {was.t}</span></div>
      <div class="p-act"><span class="faint">حليتها تاني إزاي؟</span>{Object.entries(RESULTS).map(([k, v]) => <button key={k} class={'btn sm lv ' + v.c} onClick={e => solve(k, e.currentTarget)}>{v.i} {k === 'hint' ? 'بـ hint' : v.t}</button>)}</div>
    </article>
  );
}

export function Check({ day, id, children, sub }) {
  const state = useStore();
  const on = Boolean(state.days[day.day]?.items?.[id]);
  return (
    <label class={'check' + (on ? ' on' : '')}>
      <input type="checkbox" checked={on} onChange={e => { const el = e.currentTarget; act(st => { const d = st.days[day.day] ||= { items: {}, read: {}, problems: {}, recall: {} }; d.items ||= {}; if (el.checked) d.items[id] = today(); else delete d.items[id]; touch(d); }, el); }} />
      <span>{children}{sub && <small>{sub}</small>}</span>
    </label>
  );
}

export function SolveStep({ day }) {
  const state = useStore();
  const due = reviewQueue(state, today());
  return (
    <div class="solve">
      <p class="lede">حاول كل مسألة ٢٥–٤٠ دقيقة لوحدك. بعد ما تخلص، اقرا أحسن حل وقارن — ده نص التعلّم.</p>
      <div class="pgrid">{dayProblems(day).map(p => <ProblemCard key={p.key} day={day} p={p} />)}</div>
      {day.exercises && <Check day={day} id="ex" sub="التمارين اللي عليها * إجابتها في المجلد بعد صفحة المسائل">✍️ تمارين الكتاب: <Bx t={day.exercises} /></Check>}
      {day.extra && <Check day={day} id="extra">🛠️ كود بإيدك: <Bx t={day.extra} /></Check>}
      {due.length > 0 && <><h3 class="sec">🔁 رجعتلك — ميعادها النهارده ({AR(due.length)})</h3><div class="pgrid">{due.map(r => <RetryCard key={r.kind + r.key} r={r} />)}</div></>}
    </div>
  );
}
