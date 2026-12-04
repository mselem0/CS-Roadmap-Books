// تمرّن: solved/goal summary, "راجع النهارده" queue, suggested problem, recent log (detail sheet), mocks + STAR prep as sheets.
import { useState } from 'preact/hooks';
import { useStore, setUi, ui, touch } from '../sync/store.js';
import { act } from '../lib/game.js';
import { addDays, today } from '../game/dates.js';
import {
  RESULTS, DIFFS, PATTERNS, MOCK_PLACES, STORIES, PREP,
  parseProblem, makeEntry, applyReview, logEntries, mockEntries, storyDone, prepDone, behavioralProgress,
} from '../game/practice.js';
import { AR, Bx, Icon, fmtDate, toast } from '../lib/ui.jsx';
import { PLAN } from '../lib/game.js';
import { LEVELS, pUrl } from '../study/Problems.jsx';
import { practiceInfo } from '../game/views.js';
import { Page, Card, Button, ListSection, ListRow, ProgressRing, Badge, Sheet, SegmentedControl, EmptyState } from '../ui/index.js';
import { Field, FieldGroup, IconButton } from '../ui/extra.jsx';
import { openAccount } from '../ui/router.js';
import '../ui/practice.css';
export { practiceInfo };

const byDiff = Object.fromEntries(DIFFS);
const newId = () => crypto.randomUUID?.() || String(Date.now());
const Latin = ({ children }) => <bdi dir="ltr">{children}</bdi>;
const probName = r => (r.src === 'cf' ? `CF ${r.id} — ` : '') + r.name;

/* ---------- summary ---------- */
function Summary({ info }) {
  const goal = info.goal || 1, target = info.weekTarget;
  return <Card class="pz-summary" aria-label="ملخص المسائل المسجلة" data-testid="practice-summary">
    <ProgressRing value={Math.min(1, info.solved / goal)} size={96} stroke={10} label="المسائل المحلولة من الهدف">
      <span class="pz-ring num" data-testid="practice-solved">{AR(info.solved)}<small>/{AR(goal)}</small></span>
    </ProgressRing>
    <div class="pz-metrics">
      <p class="pz-lead">مسألة مختلفة اتدرّبت عليها</p>
      <dl>
        <div><dt>مستقل</dt><dd class="num" data-testid="practice-independent">{AR(info.independent)}</dd></div>
        <div><dt>إتقان</dt><dd class="num" data-testid="practice-mastered">{AR(info.mastered)}</dd></div>
        <div><dt>الأسبوع ده</dt><dd class="num" data-testid="practice-week">{AR(info.weekSolved)}{target > 0 && <small data-testid="practice-target">/{AR(target)}</small>}</dd></div>
      </dl>
      {target === 0 && info.targetFrom && <p class="pz-sub" data-testid="practice-target-note">الهدف الأسبوعي يبدأ من مرحلة <Bx t={info.targetFrom} /></p>}
    </div>
  </Card>;
}

/* ---------- review queue ---------- */
function ReviewRow({ r }) {
  const [accepted, setAccepted] = useState(true), [aiHelp, setAiHelp] = useState(false); // accepted defaults ON (solo/hint); fail never counts
  const bag = st => (r.kind === 'log' ? st.practice.log : st.retry);
  const solve = (level, el) => act(st => {
    const x = bag(st)[r.key];
    if (x) bag(st)[r.key] = { ...applyReview(x, level, today(), Date.now(), { accepted: accepted && level !== 'fail', aiHelp }), u: Date.now() };
  }, el);
  const defer = el => act(st => { const x = bag(st)[r.key]; if (x) { x.due = addDays(today(), 1); x.u = Date.now(); touch(x); } }, el);
  const url = r.url || (r.src ? pUrl(r.src, r.id) : ''), was = LEVELS[r.level] || RESULTS[r.level] || RESULTS.fail;
  return <li class="pz-review">
    <div class="pz-review-top">
      {url ? <a class="pz-name" href={url} target="_blank" rel="noopener noreferrer"><Latin>{probName(r)}</Latin> ↗</a> : <span class="pz-name"><Latin>{probName(r)}</Latin></span>}
      <Badge>{`آخر مرة: ${was.t}`}</Badge>
    </div>
    <div class="pz-chips" role="group" aria-label="تفاصيل المراجعة">
      <button class="chip-btn" aria-pressed={accepted} onClick={() => setAccepted(!accepted)}>اتقبلت على المنصة</button>
      <button class="chip-btn" aria-pressed={aiHelp} onClick={() => setAiHelp(!aiHelp)}><Bx t={"استخدمت AI"} /></button>
    </div>
    <div class="pz-answers" role="group" aria-label="حليتها تاني إزاي؟">
      {Object.entries(RESULTS).map(([k, v]) => <Button key={k} variant="tinted" size="sm" onClick={e => solve(k, e.currentTarget)}>{v.i} {k === 'hint' ? 'بـ hint' : v.t}</Button>)}
      <Button variant="plain" size="sm" onClick={e => defer(e.currentTarget)}>بكرة</Button>
    </div>
  </li>;
}

function ReviewList({ info }) {
  const [all, setAll] = useState(false), q = info.queue;
  if (!q.length) return <ListSection header="راجع النهارده" footer="مفيش مراجعة مستحقة النهارده."><ListRow icon="check" tone="green" title="خلّصت مراجعات النهارده" /></ListSection>;
  return <ListSection header={<>راجع النهارده <Badge tone="orange">{AR(q.length)}</Badge></>} footer={q.length > 3 && !all ? 'ابدأ بثلاث مراجعات، والباقي محفوظ. أجّله بدل ما تزود حمل اليوم.' : null}>
    {(all ? q : q.slice(0, 3)).map(r => <ReviewRow key={r.kind + r.key} r={r} />)}
    {q.length > 3 && <ListRow icon="redo" tone="plain" title={all ? 'اعرض أول ثلاث مراجعات' : `اعرض بقية المراجعات (${AR(q.length - 3)})`} onClick={() => setAll(!all)} />}
  </ListSection>;
}

/* ---------- suggested ---------- */
function Suggested({ info, state, onLog }) {
  const n = info.next;
  if (n) return <Card class="pz-suggest" aria-label="الخطوة الجاية" data-testid="practice-suggest">
    <p class="pz-kicker">{n.reached ? 'الخطوة الجاية — من دروس وصلتلها' : 'الخطوة الجاية — من الدرس اللي بعده'}</p>
    <h2 class="pz-h"><Latin>{probName(n)}</Latin></h2>
    <p class="pz-sub">من درس: <Bx t={n.lessonTitle} />{n.idea ? <> — <Bx t={n.idea} /></> : null}</p>
    <div class="pz-actions">
      <a class="btn-ui filled" href={n.url} target="_blank" rel="noopener noreferrer">افتح المسألة ↗</a>
      <Button variant="tinted" onClick={() => onLog(n.url)}>سجّل محاولتي</Button>
    </div>
  </Card>;
  const pattern = logEntries(state)[0]?.pattern || PATTERNS[0];
  return <Card class="pz-suggest" aria-label="الخطوة الجاية">
    <p class="pz-kicker">الخطوة الجاية</p>
    <h2 class="pz-h">مسألة جديدة على <Latin>{pattern}</Latin></h2>
    <p class="pz-sub">اختار مسألة ماحليتهاش قبل كده، جرّبها من غير تلميح، وبعدها سجّل دليل محاولتك.</p>
    <div class="pz-actions">
      <a class="btn-ui filled" href="https://neetcode.io/practice" target="_blank" rel="noopener noreferrer">افتح مسائل <Latin>NeetCode</Latin> ↗</a>
      <Button variant="tinted" onClick={() => onLog('')}>سجّل محاولتي</Button>
    </div>
  </Card>;
}

/* ---------- log sheet ---------- */
function ResultPicker({ value, onChange }) {
  return <div class="pz-opts" role="group" aria-label="حليتها إزاي؟">{Object.entries(RESULTS).map(([k, v]) =>
    <button type="button" key={k} class={'pz-opt' + (value === k ? ' on' : '')} aria-pressed={value === k} onClick={() => onChange(k)}><span aria-hidden="true">{v.i}</span> {v.t}</button>)}</div>;
}

function LogForm({ onDone, initial = '' }) {
  const [text, setText] = useState(initial), [pattern, setPattern] = useState(ui.lastPattern || PATTERNS[0]);
  const [diff, setDiff] = useState('medium'), [result, setResult] = useState('solo'), [timed, setTimed] = useState(false), [minutes, setMinutes] = useState('');
  const [acceptedPick, setAccepted] = useState(null), [aiHelp, setAiHelp] = useState(false), [submission, setSubmission] = useState(''), [complexity, setComplexity] = useState('');
  const accepted = acceptedPick ?? result !== 'fail'; // follows the result until the user flips it
  const submit = e => {
    e.preventDefault();
    const { name, url } = parseProblem(text);
    if (!name) return;
    const entry = makeEntry({ name, url, pattern, diff, result, accepted, aiHelp, submission, complexity, timed, minutes: +minutes }, today());
    act(st => { st.practice.log[newId()] = entry; }, e.submitter || e.currentTarget);
    setUi({ lastPattern: pattern });
    toast('✓', 'اتسجلت المسألة');
    onDone();
  };
  return <form class="logform pz-form" onSubmit={submit}>
    <Field label="اسم المسألة أو لينكها"><input dir="auto" autofocus value={text} onInput={e => setText(e.currentTarget.value)} placeholder="Two Sum أو https://leetcode.com/problems/…" required /></Field>
    <FieldGroup label="حليتها إزاي؟" hint={result !== 'solo' ? 'تظهر المراجعة بعد يوم، ثم بعد 7 و21 يومًا.' : null}><ResultPicker value={result} onChange={setResult} /></FieldGroup>
    <Field label="النمط"><select value={pattern} onChange={e => setPattern(e.currentTarget.value)}>{PATTERNS.map(p => <option key={p}>{p}</option>)}</select></Field>
    <FieldGroup label="الصعوبة"><SegmentedControl label="الصعوبة" items={DIFFS.map(([id, label]) => ({ id, label }))} value={diff} onChange={setDiff} /></FieldGroup>
    <ListSection>
      <ListRow title="وصلت لحل مقبول بحسب تسجيلك" aria-label="وصلت لحل مقبول بحسب تسجيلك" toggle={{ checked: accepted, onChange: setAccepted }} />
      <ListRow title="استخدمت مساعدة AI" aria-label="استخدمت مساعدة AI" toggle={{ checked: aiHelp, onChange: setAiHelp }} />
      <ListRow title="بتايمر" aria-label="بتايمر" toggle={{ checked: timed, onChange: setTimed }} />
    </ListSection>
    {timed && <Field label="كام دقيقة"><input class="num" type="number" min="1" max="240" inputMode="numeric" value={minutes} onInput={e => setMinutes(e.currentTarget.value)} /></Field>}
    <Field label="رابط الإرسال (اختياري)"><input dir="ltr" type="url" value={submission} onInput={e => setSubmission(e.currentTarget.value)} placeholder="https://leetcode.com/submissions/..." /></Field>
    <Field label="التعقيد الذي كتبته (اختياري)"><input dir="auto" value={complexity} onInput={e => setComplexity(e.currentTarget.value)} placeholder="O(n) time · O(1) space" /></Field>
    <Button type="submit" size="lg" block icon="check">سجّل</Button>
  </form>;
}

/* ---------- recent log + detail ---------- */
function EntryDetail({ id, onClose }) {
  const state = useStore(), e = logEntries(state).find(x => x.id === id);
  const [edit, setEdit] = useState(false);
  if (!e) return null;
  const patch = fn => act(st => { const x = st.practice.log[id]; if (x) { fn(x); touch(x); } });
  const del = () => { patch(x => { x.deleted = true; }); onClose(); };
  const res = RESULTS[e.result] || RESULTS.solo;
  if (edit) return <div class="pz-form">
    <Field label="النمط"><select value={e.pattern} onChange={ev => patch(x => { x.pattern = ev.currentTarget.value; })}>{[...new Set([e.pattern, ...PATTERNS])].map(p => <option key={p}>{p}</option>)}</select></Field>
    <FieldGroup label="الصعوبة"><SegmentedControl label="الصعوبة" items={DIFFS.map(([k, label]) => ({ id: k, label }))} value={e.diff} onChange={k => patch(x => { x.diff = k; })} /></FieldGroup>
    <ListSection>
      <ListRow title="وصلت لحل مقبول بحسب تسجيلك" aria-label="وصلت لحل مقبول بحسب تسجيلك" toggle={{ checked: Boolean(e.accepted), onChange: v => patch(x => { x.accepted = v; }) }} />
      <ListRow title="استخدمت مساعدة AI" aria-label="استخدمت مساعدة AI" toggle={{ checked: Boolean(e.aiHelp), onChange: v => patch(x => { x.aiHelp = v; }) }} />
    </ListSection>
    <Field label="التعقيد"><input dir="auto" value={e.complexity || ''} onInput={ev => patch(x => { x.complexity = ev.currentTarget.value; })} placeholder="O(n) time · O(1) space" /></Field>
    <Field label="رابط الإرسال"><input dir="ltr" type="url" value={e.submission || ''} onInput={ev => patch(x => { x.submission = ev.currentTarget.value; })} /></Field>
    <Button size="lg" block onClick={() => setEdit(false)}>تمّ</Button>
  </div>;
  return <>
    <h3 class="pz-detail-title"><Latin>{e.name}</Latin></h3>
    <ListSection>
      <ListRow title="النتيجة" value={<>{res.i} {res.t}</>} />
      <ListRow title="النمط" value={<Latin>{e.pattern}</Latin>} />
      <ListRow title="الصعوبة" value={byDiff[e.diff]} />
      <ListRow title="التاريخ" value={fmtDate(e.at, { day: 'numeric', month: 'long' })} />
      {e.minutes ? <ListRow title="الوقت" value={`${AR(e.minutes)} د`} /> : null}
      <ListRow title="الحالة" value={e.accepted ? 'قبول بحسب تسجيلك' : 'لم تُقبل'} />
      {e.aiHelp && <ListRow title="مساعدة" value="AI ساعد" />}
      {e.cleared && <ListRow icon="check" tone="green" title="اتراجعت" />}
      {e.complexity && <ListRow title="التعقيد" value={<span dir="auto">{e.complexity}</span>} />}
    </ListSection>
    <div class="pz-actions">
      {e.url && <a class="btn-ui tinted" href={e.url} target="_blank" rel="noopener noreferrer">افتح المسألة ↗</a>}
      {e.submission && <a class="btn-ui tinted" href={e.submission} target="_blank" rel="noopener noreferrer">رابط الإرسال ↗</a>}
    </div>
    <Button variant="tinted" block icon="pen" onClick={() => setEdit(true)}>عدّل التفاصيل</Button>
    <Button variant="tinted" tone="danger" block icon="trash" onClick={del} aria-label={`احذف ${e.name}`}>احذف</Button>
  </>;
}

function RecentLog({ state, onOpen }) {
  const [all, setAll] = useState(false), rows = logEntries(state), list = all ? rows : rows.slice(0, 6);
  if (!rows.length) return <ListSection header="آخر اللي سجلته"><li class="row"><EmptyState icon="practice" title="لسه ما سجلتش مسائل" text="اضغط + وسجّل أول محاولة." /></li></ListSection>;
  return <ListSection header="آخر اللي سجلته">
    {list.map(e => <ListRow key={e.id} leading={<span class="pz-res" aria-hidden="true">{(RESULTS[e.result] || RESULTS.solo).i}</span>} tone="plain"
      title={<Latin>{e.name}</Latin>}
      subtitle={<><Latin>{e.pattern}</Latin> · {byDiff[e.diff]} · {fmtDate(e.at, { day: 'numeric', month: 'short' })}{e.aiHelp ? ' · AI ساعد' : ''}</>}
      chevron onClick={() => onOpen(e.id)} />)}
    {rows.length > 6 && <ListRow icon="list" tone="plain" title={all ? 'أقل' : `كل التسجيلات (${AR(rows.length)})`} onClick={() => setAll(!all)} />}
  </ListSection>;
}

/* ---------- mocks ---------- */
function MockSheetBody({ state }) {
  const [where, setWhere] = useState('pramp'), [note, setNote] = useState('');
  const mocks = mockEntries(state), place = Object.fromEntries(MOCK_PLACES);
  const save = e => {
    e.preventDefault();
    act(st => { st.practice.mocks[newId()] = { at: today(), where, note: note.trim(), u: Date.now() }; }, e.submitter);
    setNote(''); toast('✓', 'اتسجلت المقابلة');
  };
  const del = id => act(st => { const m = st.practice.mocks[id]; if (m) { m.deleted = true; touch(m); } });
  return <>
    <p class="pz-sub">سجّل المقابلات التي أجريتها على <Latin>Pramp</Latin> أو <Latin>interviewing.io</Latin> أو مع صديقك.</p>
    <form class="pz-form" onSubmit={save}>
      <FieldGroup label="فين؟"><SegmentedControl label="مكان المقابلة" items={MOCK_PLACES.map(([id, label]) => ({ id, label }))} value={where} onChange={setWhere} /></FieldGroup>
      <Field label="تأمل سريع بعد المقابلة" hint="إيه اللي مشي كويس؟ وإيه اللي هتحسّنه؟"><textarea rows="3" value={note} onInput={e => setNote(e.currentTarget.value)} placeholder="مثلاً: شرحت الفكرة قبل الكود كويس، بس نسيت أحسب الـ complexity." /></Field>
      <Button type="submit" size="lg" block>خلصت المقابلة — سجّل</Button>
    </form>
    {mocks.length > 0 && <ListSection header="مقابلاتك">{mocks.slice(0, 6).map(m => <ListRow key={m.id} leading={<span class="pz-res" aria-hidden="true">🎤</span>} tone="plain" title={place[m.where] || m.where}
      subtitle={<>{fmtDate(m.at, { day: 'numeric', month: 'long' })}{m.note ? <span class="pz-note" dir="auto">{m.note}</span> : null}</>}
      trailing={<button class="icon-btn plain" aria-label={`احذف مقابلة ${place[m.where] || m.where}`} onClick={() => del(m.id)}><Icon name="trash" size={18} /></button>} />)}</ListSection>}
  </>;
}

/* ---------- behavioral ---------- */
function BehavioralBody({ state }) {
  const [a, b] = behavioralProgress(state), [openStory, setOpenStory] = useState(null);
  const toggleStory = (id, on) => act(st => { const x = st.practice.stories[id] ||= {}; x.done = on; touch(x); });
  const setStoryText = (id, text) => act(st => { const x = st.practice.stories[id] ||= {}; x.text = text; touch(x); });
  const togglePrep = (id, on) => act(st => { const x = st.practice.prep[id] ||= {}; x.done = on ? today() : null; touch(x); });
  if (openStory) {
    const s = STORIES.find(x => x.id === openStory), st = state.practice.stories[s.id] || {};
    return <>
      <Button variant="plain" icon="back" onClick={() => setOpenStory(null)}>كل القصص</Button>
      <h3 class="pz-detail-title"><Latin>{s.en}</Latin></h3><p class="pz-sub">{s.ar}</p>
      <Field label="نقاط القصة" hint="Situation · Task · Action · Result — قولها بالإنجليزي بصوت عالي."><textarea rows="7" dir="auto" value={st.text || ''} onInput={e => setStoryText(s.id, e.currentTarget.value)} placeholder="S: …  T: …  A: …  R: …" /></Field>
      <ListSection><ListRow title="جاهزة (قلتها بصوت عالي)" aria-label={`قصة ${s.ar} جاهزة`} toggle={{ checked: storyDone(state, s.id), onChange: v => toggleStory(s.id, v) }} /></ListSection>
    </>;
  }
  return <>
    <div class="pz-prog"><ProgressRing value={b ? a / b : 0} size={64} stroke={8} label="تقدم التحضير"><span class="num pz-ring-s">{AR(a)}<small>/{AR(b)}</small></span></ProgressRing><p class="pz-sub"><Bx t={"قصة = Situation · Task · Action · Result. اكتب نقاطها وقولها بالإنجليزي بصوت عالي."} /></p></div>
    <ListSection header="8 قصص STAR">{STORIES.map(s => { const st = state.practice.stories[s.id] || {};
      return <ListRow key={s.id} title={<Latin>{s.en}</Latin>} subtitle={st.text ? <span dir="auto" class="pz-note">{st.text}</span> : s.ar} value={storyDone(state, s.id) ? <Badge tone="green">جاهزة</Badge> : null} chevron onClick={() => setOpenStory(s.id)} />; })}</ListSection>
    <ListSection header="CV وتقديم">{PREP.map(p => <ListRow key={p.id} title={<Bx t={p.t} />} aria-label={p.t} toggle={{ checked: prepDone(state, p.id), onChange: v => togglePrep(p.id, v) }} />)}</ListSection>
  </>;
}

/* ---------- screen ---------- */
export function Practice() {
  const state = useStore(), info = practiceInfo(state, today(), PLAN);
  const [sheet, setSheet] = useState(null); // 'log' | 'mock' | 'behav'
  const [detail, setDetail] = useState(null), [prefill, setPrefill] = useState('');
  const [a, b] = behavioralProgress(state);
  const openLog = (text = '') => { setPrefill(text); setSheet('log'); };
  const close = () => setSheet(null);
  return <Page title="تمرّن" onAvatar={openAccount} data-testid="practice"
    trailing={<IconButton icon="plus" label="سجّل مسألة" onClick={() => openLog('')} />}>
    <Summary info={info} />
    <ReviewList info={info} />
    <Suggested info={info} state={state} onLog={openLog} />
    <RecentLog state={state} onOpen={setDetail} />
    <ListSection header="مقابلات وتحضير">
      <ListRow icon="mic" title="مقابلة تجريبية" subtitle={info.mocks.open ? (info.mocks.doneThisWeek ? 'عملت مقابلة الأسبوع ده' : 'يُنصح بمقابلة تجريبية كل أسبوع') : <>يبدأ من مرحلة <Bx t={info.mocks.from} /></>} value={AR(mockEntries(state).length)} chevron onClick={() => setSheet('mock')} />
      <ListRow icon="user" tone="orange" title={<>تحضير <Latin>Behavioral</Latin> والتقديم</>} subtitle={info.behavioral.open ? <Bx t={"قصص STAR وCV"} /> : <>يبدأ من مرحلة <Bx t={info.behavioral.from} /></>} value={<span class="num">{AR(a)} / {AR(b)}</span>} chevron onClick={() => setSheet('behav')} />
    </ListSection>

    <Sheet open={sheet === 'log'} onClose={close} title="سجّل مسألة"><LogForm key={prefill} initial={prefill} onDone={close} /></Sheet>
    <Sheet open={sheet === 'mock'} onClose={close} title="مقابلة تجريبية"><MockSheetBody state={state} /></Sheet>
    <Sheet open={sheet === 'behav'} onClose={close} title="تحضير Behavioral"><BehavioralBody state={state} /></Sheet>
    <Sheet open={Boolean(detail)} onClose={() => setDetail(null)} title="تفاصيل المحاولة">{detail && <EntryDetail id={detail} onClose={() => setDetail(null)} />}</Sheet>
  </Page>;
}
