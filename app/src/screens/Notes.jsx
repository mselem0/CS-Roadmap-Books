// نوتسي: searchable notes list grouped by week -> full-screen editor page (push) with export/help menu.
import { useEffect, useState } from 'preact/hooks';
import { useStore, ui, setUi, touch } from '../sync/store.js';
import { PLAN, act } from '../lib/game.js';
import { currentDay } from '../game/plan.js';
import { lazyView } from '../ui/index.js';
const NoteEditor = lazyView(() => import('../editor/NoteEditor.jsx').then(m => m.NoteEditor), 'panel');
import { dayTemplate, legacyTemplate } from '../editor/template.js';
import { AR, Bx, fmtDate } from '../lib/ui.jsx';
import { Page, Card, Button, ListSection, ListRow, SearchField, Sheet, SegmentedControl, EmptyState } from '../ui/index.js';
import { Field, PushPage, Menu } from '../ui/extra.jsx';
import { openAccount, goBack } from '../ui/router.js';
import '../ui/notes.css';

// Lafore chapter start pages (PDF numbering) -> which chapter a day's reading belongs to.
const LAFORE = [[55, 2], [101, 3], [157, 4], [187, 5], [241, 6], [289, 7], [345, 8], [397, 9], [455, 10], [529, 11], [707, 14], [751, 15]];
const chapterOf = d => {
  const r = d.read?.[0]; if (!r) return null;
  if (r.book !== 'lafore') return 'Modern C++';
  const ch = [...LAFORE].reverse().find(([p]) => r.from >= p);
  return ch ? `Lafore — الفصل ${ch[1]}` : null;
};
const SCOPES = [['day', 'اليوم ده'], ['week', 'الأسبوع'], ['chapter', 'فصل'], ['volume', 'المجلد كله']];
const snippetCache = new Map();
const snippet = t => { let code = false; return String(t || '').split('\n').map(l => l.trim()).filter(l => { if (l.startsWith('```')) { code = !code; return false; } return l && !code && !/^# /.test(l); }).map(l => l.replace(/^[#>\-*\s\[\]x]+/i, '').trim()).filter(Boolean).slice(0, 2).join(' · ').slice(0, 110); };

function Export({ list, day, scope: s0 }) {
  const [scope, setScope] = useState(s0 || 'week'), [busy, setBusy] = useState(false), [res, setRes] = useState(null), [err, setErr] = useState(null);
  const chapters = [...new Set(PLAN.days.map(chapterOf).filter(Boolean))];
  const [chapter, setChapter] = useState(chapterOf(day) || chapters[0]);
  const days = scope === 'day' ? [day.day] : scope === 'week' ? PLAN.days.filter(d => d.week === day.week).map(d => d.day)
    : scope === 'chapter' ? PLAN.days.filter(d => chapterOf(d) === chapter).map(d => d.day) : PLAN.days.map(d => d.day);
  const have = days.filter(n => list.some(x => x.day === n && x.words > 0));
  const title = scope === 'day' ? `نوتس يوم ${day.sequence || day.day}` : scope === 'week' ? `نوتس الأسبوع ${day.week}` : scope === 'chapter' ? `نوتس ${chapter}` : `نوتس ${PLAN.title}`;
  async function run() {
    setBusy(true); setErr(null); setRes(null);
    try {
      const r = await fetch('/api/notes/export', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ vol: PLAN.id, scope, days: have, title }) });
      const j = await r.json(); if (!r.ok || j.error) throw new Error(j.error || 'التصدير فشل'); setRes(j);
    } catch (e) { setErr(e.message); }
    setBusy(false);
  }
  return <>
    <SegmentedControl label="نطاق التصدير" items={SCOPES.map(([id, label]) => ({ id, label }))} value={scope} onChange={setScope} />
    {scope === 'chapter' && <Field label="الفصل"><select value={chapter} onChange={e => setChapter(e.currentTarget.value)}>{chapters.map(c => <option key={c}>{c}</option>)}</select></Field>}
    <p class="nb-note">{AR(have.length)} يوم فيهم نوتس من {AR(days.length)}</p>
    <Button size="lg" block disabled={busy || !have.length} onClick={run}>{busy ? 'بيجهّز الـ PDF…' : 'اعمل PDF'}</Button>
    {res?.url && <a class="btn-ui tinted block" href={res.url} target="_blank" rel="noopener noreferrer"><Bx t={"افتح الـ PDF ↗"} /></a>}
    {err && <p class="nb-err" role="alert">{err}</p>}
  </>;
}

const Help = () => <>
  <ul class="nb-keys"><li><kbd>⌘B</kbd> تقيل</li><li><kbd>⌘I</kbd> مائل</li><li><kbd>⌘E</kbd> كود في السطر</li><li><kbd>⌘⇧C</kbd> <Bx t={"بلوك C++"} /></li><li><kbd>⌘K</kbd> لينك</li><li>الصق صورة على طول</li></ul>
  <p class="nb-note">الملفات في <code dir="ltr">My-Study-Notes/Vol1/</code></p>
</>;

export function Notes() {
  const state = useStore();
  const [list, setList] = useState([]), [query, setQuery] = useState(''), [sheet, setSheet] = useState(null);
  const [, bump] = useState(0);
  const editing = ui.noteDay ?? null; // route #/notes/<day>: the editor is a pushed history entry
  const cur = currentDay(PLAN, state) || PLAN.days.at(-1);
  useEffect(() => { fetch(`/api/notes/${PLAN.id}`).then(r => r.ok ? r.json() : []).then(x => setList(Array.isArray(x) ? x : x.notes || [])).catch(() => {}); }, [editing]);
  useEffect(() => {
    let dead = false;
    (async () => { for (const x of list) { if (dead) return; if (x.words > 0 && snippetCache.get(x.day)?.u !== x.updated) {
      try { const j = await fetch(`/api/notes/${PLAN.id}/${x.day}`).then(r => r.json()); snippetCache.set(x.day, { u: x.updated, s: snippet(j.text) }); bump(n => n + 1); } catch { /* ignore */ } } } })();
    return () => { dead = true; };
  }, [list]);
  const open = n => setUi({ noteDay: n });
  const back = () => goBack({ noteDay: null });
  const info = d => list.find(x => x.day === d);
  const q = query.trim().toLocaleLowerCase();
  const matches = d => !q || `${d.title} ${d.sequence || d.day} ${d.week} ${chapterOf(d) || ''}`.toLocaleLowerCase().includes(q);
  const weeks = [...new Set(PLAN.days.map(d => d.week))].filter(w => PLAN.days.some(d => d.week === w && matches(d)));
  const withNotes = list.filter(x => x.words > 0).length;
  const day = editing != null ? PLAN.days.find(d => d.day === editing) : null;
  const book = day ? PLAN.books[day.read?.[0]?.book] || '' : '';
  const exportItems = SCOPES.map(([k, l]) => ({ label: 'تصدير PDF — ' + l, icon: 'notes', onClick: () => setSheet(k) }));
  return <Page title="نوتسي" onAvatar={openAccount} data-testid="notes">
    <SearchField value={query} onInput={setQuery} placeholder="ابحث باسم الدرس أو الأسبوع" label="ابحث في الدروس" />
    {!q && <p class="nb-count">{AR(PLAN.days.length)} درس · {AR(withNotes)} فيه نوتس</p>}
    {!q && withNotes === 0 && list.length === 0 && <Card><EmptyState icon="notes" title="لسه ما كتبتش نوتس" text="افتح أي درس واكتب. الملفات بتتحفظ تلقائي." action={<Button variant="tinted" onClick={() => open(cur.day)}>ابدأ بالدرس الحالي</Button>} /></Card>}
    {weeks.map(w => <ListSection key={w} header={`الأسبوع ${AR(w)}`}>
      {PLAN.days.filter(d => d.week === w && matches(d)).map(d => { const i = info(d.day), sn = snippetCache.get(d.day)?.s; return <ListRow key={d.day} tone="plain" leading={<span class="num nb-n">{AR(d.sequence || d.day)}</span>}
        title={<Bx t={d.title} />}
        subtitle={i?.words > 0 ? <><span class="nb-snip" dir="auto">{sn || `${AR(i.words)} كلمة`}</span>{i.updated && <span class="nb-date">اتحدّث {fmtDate(i.updated.slice(0, 10), { day: 'numeric', month: 'short' })} · {AR(i.words)} كلمة</span>}</> : 'لسه فاضية'}
        aria-label={`نوتس يوم ${AR(d.sequence || d.day)} ${d.title}`} chevron onClick={() => open(d.day)} />; })}
    </ListSection>)}
    {!weeks.length && <EmptyState icon="search" title="مفيش درس مطابق" text="جرّب كلمة تانية." />}

    {day && <PushPage title={<>يوم <span class="num">{AR(day.sequence || day.day)}</span></>} onBack={back} backLabel="نوتسي" data-testid="note-editor"
      trailing={<Menu label="خيارات النوتس" items={[...exportItems, { sep: true }, { label: 'اختصارات المحرر', icon: 'info', onClick: () => setSheet('help') }]} />}>
      <div class="nb-editor">
        <p class="nb-day-title"><Bx t={day.title} /></p>
        <NoteEditor key={day.day} vol={PLAN.id} day={day.day} template={dayTemplate(day)} legacy={legacyTemplate(day, book)}
          onWords={w => { if ((state.days[day.day]?.notesWords || 0) !== w) act(st => { const d = st.days[day.day] ||= {}; d.notesWords = w; touch(d); }); setList(l => [...l.filter(x => x.day !== day.day), { day: day.day, words: w, updated: new Date().toISOString() }]); }} />
      </div>
    </PushPage>}
    <Sheet open={SCOPES.some(([k]) => k === sheet)} onClose={() => setSheet(null)} title="تصدير PDF">{day && SCOPES.some(([k]) => k === sheet) && <Export key={sheet} list={list} day={day} scope={sheet} />}</Sheet>
    <Sheet open={sheet === 'help'} onClose={() => setSheet(null)} title="اختصارات المحرر"><Help /></Sheet>
  </Page>;
}
