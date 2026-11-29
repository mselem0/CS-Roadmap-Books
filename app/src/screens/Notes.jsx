// 📝 Notes: full-screen editor for any day + gather notes into one PDF (day / week / chapter / volume).
import { useEffect, useState } from 'preact/hooks';
import { useStore, ui, setUi, touch } from '../sync/store.js';
import { PLAN, act } from '../lib/game.js';
import { currentDay } from '../game/plan.js';
import { NoteEditor } from '../editor/NoteEditor.jsx';
import { dayTemplate, legacyTemplate } from '../editor/template.js';
import { AR, Bx, Icon } from '../lib/ui.jsx';

// Lafore chapter start pages (PDF numbering) → which chapter a day's reading belongs to.
const LAFORE = [[55, 2], [101, 3], [157, 4], [187, 5], [241, 6], [289, 7], [345, 8], [397, 9], [455, 10], [529, 11], [707, 14], [751, 15]];
const chapterOf = d => {
  const r = d.read?.[0]; if (!r) return null;
  if (r.book !== 'lafore') return 'Modern C++';
  const ch = [...LAFORE].reverse().find(([p]) => r.from >= p);
  return ch ? `Lafore — الفصل ${ch[1]}` : null;
};

function Export({ list }) {
  const [scope, setScope] = useState('week'), [busy, setBusy] = useState(false), [res, setRes] = useState(null), [err, setErr] = useState(null);
  const cur = PLAN.days.find(d => d.day === ui.noteDay) || PLAN.days[0];
  const chapters = [...new Set(PLAN.days.map(chapterOf).filter(Boolean))];
  const [chapter, setChapter] = useState(chapterOf(cur) || chapters[0]);
  const days = scope === 'day' ? [cur.day] : scope === 'week' ? PLAN.days.filter(d => d.week === cur.week).map(d => d.day)
    : scope === 'chapter' ? PLAN.days.filter(d => chapterOf(d) === chapter).map(d => d.day) : PLAN.days.map(d => d.day);
  const have = days.filter(n => list.some(x => x.day === n && x.words > 0));
  const title = scope === 'day' ? `نوتس يوم ${cur.day}` : scope === 'week' ? `نوتس الأسبوع ${cur.week}` : scope === 'chapter' ? `نوتس ${chapter}` : `نوتس ${PLAN.title}`;
  async function run() {
    setBusy(true); setErr(null); setRes(null);
    try {
      const r = await fetch('/api/notes/export', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ vol: PLAN.id, scope, days: have, title }) });
      const j = await r.json(); if (!r.ok || j.error) throw new Error(j.error || 'التصدير فشل'); setRes(j);
    } catch (e) { setErr(e.message); }
    setBusy(false);
  }
  return (
    <div class="card export pop">
      <div class="seg">{[['day', 'اليوم ده'], ['week', 'الأسبوع'], ['chapter', 'فصل'], ['volume', 'المجلد كله']].map(([k, v]) => <button key={k} class={scope === k ? 'on' : ''} onClick={() => setScope(k)}>{v}</button>)}</div>
      {scope === 'chapter' && <select class="input" value={chapter} onChange={e => setChapter(e.currentTarget.value)}>{chapters.map(c => <option key={c}>{c}</option>)}</select>}
      <p class="faint">{AR(have.length)} يوم فيهم نوتس من {AR(days.length)}</p>
      <button class="btn seal wide" disabled={busy || !have.length} onClick={run}>{busy ? 'بيجهّز الـ PDF…' : 'اعمل PDF'}</button>
      {res?.url && <a class="btn wide" href={res.url} target="_blank" rel="noopener">افتح الـ PDF ↗</a>}
      {err && <p class="chat-err">{err}</p>}
    </div>
  );
}

export function Notes() {
  const state = useStore();
  const [list, setList] = useState([]);
  const cur = currentDay(PLAN, state) || PLAN.days.at(-1);
  const n = ui.noteDay || cur.day, day = PLAN.days.find(d => d.day === n) || cur;
  useEffect(() => { fetch(`/api/notes/${PLAN.id}`).then(r => r.ok ? r.json() : []).then(x => setList(Array.isArray(x) ? x : x.notes || [])).catch(() => {}); }, [n]);
  const words = d => list.find(x => x.day === d)?.words || 0;
  const [menu, setMenu] = useState(null); // 'pdf' | 'help' | null
  const toggle = k => setMenu(m => (m === k ? null : k));
  const book = PLAN.books[day.read?.[0]?.book] || '';
  return (
    <div class="notes-wrap">
    <div class="notes-bar">
      <h1 class="display">نوتسي</h1><span class="spacer" />
      <div class="pop-host">
        <button class="btn" aria-expanded={menu === 'help'} aria-label="اختصارات" onClick={() => toggle('help')}>؟</button>
        {menu === 'help' && <div class="card pop"><ul class="kbd-list"><li><kbd>⌘B</kbd> تقيل</li><li><kbd>⌘I</kbd> مائل</li><li><kbd>⌘E</kbd> كود في السطر</li><li><kbd>⌘⇧C</kbd> بلوك C++</li><li><kbd>⌘K</kbd> لينك</li><li>الصق صورة على طول</li></ul><p class="faint">الملفات في <code dir="ltr">My-Study-Notes/Vol1/</code></p></div>}
      </div>
      <div class="pop-host">
        <button class="btn seal" aria-expanded={menu === 'pdf'} onClick={() => toggle('pdf')}>تصدير PDF</button>
        {menu === 'pdf' && <Export list={list} />}
      </div>
    </div>
    <div class="notes-screen">
      <aside class="notes-list card">
        <p class="eyebrow">الأيام</p>
        {[...new Set(PLAN.days.map(d => d.week))].map(w => (
          <div key={w} class="nl-week"><span class="nl-w faint">الأسبوع {AR(w)}</span>
            {PLAN.days.filter(d => d.week === w).map(d => <button key={d.day} class={'nl-day' + (d.day === n ? ' on' : '')} onClick={() => setUi({ noteDay: d.day })}><span class="num">{AR(d.day)}</span><span class="nl-t"><Bx t={d.title} /></span>{words(d.day) > 0 && <span class="nl-wc num">{AR(words(d.day))}</span>}</button>)}
          </div>
        ))}
      </aside>
      <section class="notes-main card">
        <NoteEditor key={n} vol={PLAN.id} day={n} template={dayTemplate(day)} legacy={legacyTemplate(day, book)}
          onWords={w => { if ((state.days[n]?.notesWords || 0) !== w) act(st => { const d = st.days[n] ||= {}; d.notesWords = w; touch(d); }); setList(l => { const o = l.filter(x => x.day !== n); return [...o, { day: n, words: w }]; }); }} />
      </section>
    </div>
    </div>
  );
}
