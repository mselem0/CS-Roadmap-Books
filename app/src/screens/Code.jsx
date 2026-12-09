// Code Studio: free files (C++/Python) with run + step-through visualizer, and problem mode with a test harness.
// Routes: #/practice/code (studio) and #/practice/code/<slug> (problem). Lazy chunk, loaded from Practice.
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { useStore, ui, getState, saveCodeFile, deleteCodeFile, saveSolution } from '../sync/store.js';
import { Page, Card, Button, ListRow, Sheet, SegmentedControl, EmptyState, Bx, Badge } from '../ui/index.js';
import { BackButton } from '../ui/components.jsx';
import { Field, Menu } from '../ui/extra.jsx';
import { goBack, openAccount } from '../ui/router.js';
import { AR, toast } from '../lib/ui.jsx';
import { Playground } from '../code/Playground.jsx';
import { runTests } from '../code/runner.js';
import { getProblem, hasTests, stubFor, withPrelude, preludeLines, caseEntry, runTestsOpts, formatValue } from '../code/problems/harness.js';
import { EXAMPLES, TEMPLATES, LANGS, langExt, parseArgs, parseExpected, shiftError } from '../code/examples.js';
import '../code/code.css';

const newId = () => crypto.randomUUID?.() || 'f' + Date.now() + Math.random().toString(36).slice(2, 6);
const liveFiles = files => Object.values(files || {}).filter(f => f && !f.deleted).sort((a, b) => (b.u || 0) - (a.u || 0));
const isStock = text => !text || Object.values(TEMPLATES).includes(text) || EXAMPLES.some(e => e.cpp === text || e.python === text);
const slugTitle = slug => slug.replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
let lastFile = null, lastLang = 'cpp';

/* ---------------- studio ---------------- */
function Studio() {
  const state = useStore();
  const files = liveFiles(state.code?.files);
  const [curId, setCurId] = useState(lastFile);
  const [draft, setDraft] = useState(null); // {text, stdin} for the open file
  const [rename, setRename] = useState(null);
  const timer = useRef(null), pending = useRef(null);
  const cur = files.find(f => f.id === curId) || null;

  const flush = () => { clearTimeout(timer.current); const p = pending.current; pending.current = null; if (p) saveCodeFile(p); };
  useEffect(() => () => flush(), []);
  useEffect(() => { if (cur) setDraft({ text: cur.text || '', stdin: cur.stdin || '' }); else setDraft(null); lastFile = curId; }, [curId, !!cur]);
  useEffect(() => { if (!cur && files.length && !curId) setCurId(files[0].id); }, [files.length]);

  const edit = patch => {
    if (!cur) return;
    const d = { ...draft, ...patch }; setDraft(d);
    pending.current = { ...cur, text: d.text, stdin: d.stdin };
    clearTimeout(timer.current); timer.current = setTimeout(flush, 600);
  };
  const create = (lang = lastLang, text = TEMPLATES[lang], name) => {
    flush();
    const id = newId(), n = files.length + 1;
    saveCodeFile({ id, name: name || `ملف ${n}${langExt(lang)}`, lang, text, stdin: '' });
    setCurId(id);
  };
  const setLang = lang => {
    if (!cur || lang === cur.lang) return;
    flush(); lastLang = lang;
    const swap = isStock(draft?.text);
    const ex = EXAMPLES.find(e => e.cpp === draft?.text || e.python === draft?.text);
    const text = swap ? (ex ? ex[lang] : TEMPLATES[lang]) : draft.text;
    const base = cur.name.replace(/\.(cpp|py)$/, '');
    saveCodeFile({ ...cur, lang, text, name: /^ملف \d+$|^[\w-]+$/.test(base) ? base + langExt(lang) : cur.name });
    setDraft(d => ({ ...d, text }));
  };
  const useExample = ex => {
    const lang = cur?.lang || lastLang;
    if (cur && isStock(draft?.text)) { flush(); saveCodeFile({ ...cur, text: ex[lang], name: ex.id + langExt(lang) }); setDraft(d => ({ ...d, text: ex[lang] })); }
    else create(lang, ex[lang], ex.id + langExt(lang));
  };
  const dup = () => { if (!cur) return; flush(); const id = newId(); saveCodeFile({ ...cur, id, name: cur.name.replace(/(\.\w+)?$/, ' نسخة$1') }); setCurId(id); };
  const del = () => {
    if (!cur || !confirm('تحذف الملف ده؟')) return;
    clearTimeout(timer.current); pending.current = null;
    const rest = files.filter(f => f.id !== cur.id);
    deleteCodeFile(cur.id); setCurId(rest[0]?.id || null); toast('✓', 'اتحذف الملف');
  };

  return <>
    <div class="cs-head">
      <div class="cs-files" role="group" aria-label="الملفات">
        {files.map(f => <button key={f.id} type="button" class="cs-file" aria-pressed={f.id === curId} onClick={() => { flush(); setCurId(f.id); }}><Bx t={f.name} /></button>)}
        <button type="button" class="cs-file" onClick={() => create()} aria-label="ملف جديد">+ جديد</button>
      </div>
      {cur && <div class="cs-bar">
        <SegmentedControl label="اللغة" items={LANGS} value={cur.lang} onChange={setLang} />
        <Menu text="أمثلة" label="أمثلة جاهزة" items={EXAMPLES.map(e => ({ label: e.title_ar, onClick: () => useExample(e) }))} />
        <Menu label="خيارات الملف" items={[{ label: 'إعادة تسمية', icon: 'pen', onClick: () => setRename(cur.name) }, { label: 'تكرار', icon: 'copy', onClick: dup }, { sep: true }, { label: 'حذف', icon: 'trash', onClick: del }]} />
      </div>}
    </div>
    {!cur && <EmptyState icon="build" title="اكتب وشغّل كود" text="ابدأ بملف جديد أو جرّب مثال جاهز. بتشوف الكود وهو بيتنفّذ خطوة بخطوة." action={<div class="cs-bar"><Button onClick={() => create('cpp')}>ملف C++</Button><Button variant="tinted" onClick={() => create('python')}>ملف Python</Button></div>} />}
    {cur && draft && <Playground key={cur.id} lang={cur.lang} value={draft.text} onChange={t => edit({ text: t })} stdin={draft.stdin} onStdin={s => edit({ stdin: s })} />}
    <Sheet open={rename != null} onClose={() => setRename(null)} title="إعادة تسمية" detents={['half']}>
      {rename != null && <form class="cs-sheet" onSubmit={e => { e.preventDefault(); const n = rename.trim().slice(0, 60); if (n && cur) saveCodeFile({ ...cur, name: n }); setRename(null); }}>
        <Field label="اسم الملف"><input dir="ltr" value={rename} onInput={e => setRename(e.currentTarget.value)} autofocus /></Field>
        <Button type="submit">حفظ</Button>
      </form>}
    </Sheet>
  </>;
}

/* ---------------- problem mode ---------------- */
function ProblemMode({ slug }) {
  const state = useStore();
  const problem = getProblem(slug), tested = hasTests(slug);
  const sol = state.code?.solutions?.[slug] || null;
  const [lang, setLang] = useState(() => lastLang);
  const [text, setText] = useState(() => sol?.text?.[lastLang] ?? stubFor(slug, lastLang));
  const [results, setResults] = useState(null), [running, setRunning] = useState(false), [status, setStatus] = useState('');
  const [ca, setCa] = useState(''), [ce, setCe] = useState(''), [cerr, setCerr] = useState('');
  const [fnName, setFnName] = useState(sol?.fn || '');
  const api = useRef(null), timer = useRef(null), pending = useRef(null);
  const myCases = sol?.myCases || [];
  const pseudo = useMemo(() => problem || { fn: fnName.trim(), className: /class\s+Solution/.test(text) ? 'Solution' : null, params: [], returns: '' }, [problem, fnName, text]);

  const persist = patch => { const cur = state.code?.solutions?.[slug] || {}; saveSolution(slug, { ...cur, ...patch, text: { ...(cur.text || {}), ...(patch.text || {}) } }); };
  const flush = () => { clearTimeout(timer.current); const p = pending.current; pending.current = null; if (p) persist(p); };
  useEffect(() => () => flush(), []);
  const onText = t => { setText(t); pending.current = { text: { [lang]: t } }; clearTimeout(timer.current); timer.current = setTimeout(flush, 600); };
  const switchLang = l => {
    flush(); lastLang = l; setLang(l); setResults(null);
    const s = getState().code?.solutions?.[slug]; setText(s?.text?.[l] ?? stubFor(slug, l));
  };
  const reset = () => { if (!confirm('ترجّع الكود الأصلي؟ كودك الحالي هيتمسح.')) return; const t = stubFor(slug, lang); setText(t); persist({ text: { [lang]: t } }); };

  const cases = [...(problem?.cases || []).map(c => ({ ...c, mine: false })), ...myCases.map(c => ({ ...c, mine: true }))];
  const canRun = (tested || fnName.trim()) && cases.length > 0;
  const runAll = async () => {
    if (!canRun || running) return;
    flush(); setRunning(true); setResults(null);
    const src = withPrelude(text, lang, pseudo), off = preludeLines(text, lang, pseudo);
    const res = await runTests({ lang, source: src, fnSig: { fn: pseudo.fn, className: pseudo.className }, cases, compare: problem?.compare, onStatus: s => setStatus(s) });
    setRunning(false); setStatus('');
    setResults(res.map((r, i) => ({ ...r, error: shiftError(r.error, off), mine: cases[i].mine, args: cases[i].args, c: cases[i] })));
  };
  const bundledAll = tested && results && results.filter(r => !r.mine).length === (problem.cases || []).length && results.filter(r => !r.mine).every(r => r.pass);
  const addCase = () => {
    const a = parseArgs(ca), e = parseExpected(ce);
    if (!a.ok) return setCerr(a.error);
    if (!e.ok) return setCerr(e.error);
    setCerr(''); persist({ myCases: [...myCases, { id: newId(), args: a.args, expected: e.value }].slice(-30) }); setCa(''); setCe('');
  };
  const rmCase = id => persist({ myCases: myCases.filter(c => c.id !== id) });
  const back = () => goBack({ code: false, codeSlug: null });
  const title = slugTitle(slug);

  return <>
    <Card class="cs-head">
      <div class="cs-case-row"><b dir="ltr">{title}</b><span class="spacer" /><a class="cs-ext" href={`https://leetcode.com/problems/${encodeURIComponent(slug)}/`} target="_blank" rel="noopener noreferrer">افتح على LeetCode ↗</a></div>
      {problem?.hint_ar && <p class="faint"><Bx t={problem.hint_ar} /></p>}
      {!tested && <p class="faint">مفيش اختبارات جاهزة للمسألة دي. اكتب اسم الدالة وضيف اختباراتك تحت، أو شغّل الكود حر.</p>}
    </Card>
    <div class="cs-bar"><SegmentedControl label="اللغة" items={LANGS} value={lang} onChange={switchLang} />{tested && <Button variant="plain" size="sm" onClick={reset}>رجّع الكود الأصلي</Button>}</div>
    <Playground key={lang} lang={lang} value={text} onChange={onText} problem={pseudo} apiRef={api} hideStdin
      toolbar={<>
        {canRun && <Button size="sm" disabled={running} onClick={runAll}>▶ شغّل الاختبارات</Button>}
      </>}>
      {running && <p class="cs-status" role="status">{status === 'loading-python' ? 'بنحمّل Python أول مرة (حوالي 13MB)…' : 'بيشغّل الاختبارات…'}</p>}
      {results && <div class="cs-cases" data-testid="cases">
        <b>{AR(results.filter(r => r.pass).length)} / {AR(results.length)} نجحت</b>
        {results.map((r, i) => <div key={i} class={'cs-case ' + (r.pass ? 'pass' : 'fail')}>
          <div class="cs-case-row"><span>{r.pass ? '✅' : '❌'}</span><b>حالة {AR(i + 1)}</b>{r.mine && <Badge>بتاعتي</Badge>}<span class="spacer" />
            <Button size="sm" variant="tinted" onClick={() => api.current?.visualize(caseEntry(pseudo, r.c))}>👁 تخيّل الحالة دي</Button></div>
          <div>args: <code>{r.args.map(formatValue).join(', ')}</code></div>
          <div>المتوقع: <code>{formatValue(r.expected)}</code></div>
          {!r.pass && <div>اللي رجع: <code>{formatValue(r.got)}</code></div>}
          {r.error && <div class="cs-err">{r.error.message_ar || r.error.message_en}{r.error.line ? <> (سطر <bdi dir="ltr">{AR(r.error.line)}</bdi>)</> : null}</div>}
          {r.stdout && <pre dir="ltr" class="cs-out">{r.stdout}</pre>}
        </div>)}
      </div>}
      {bundledAll && <Card class="cs-success" data-testid="solved"><b>🎉 كل الاختبارات نجحت!</b><p>سجّل المسألة من جلسة الخطة (زر «ابدأ» ثم «سجّل») عشان تتحسب في تقدمك.</p><Button variant="tinted" size="sm" onClick={back}>رجوع</Button></Card>}
      <Card class="cs-my"><b>اختبارات بتاعتي</b>
        {!tested && <Field label="اسم الدالة"><input dir="ltr" value={fnName} onInput={e => { setFnName(e.currentTarget.value); persist({ fn: e.currentTarget.value.trim() }); }} placeholder="twoSum" /></Field>}
        {myCases.map(c => <div class="cs-case-row" key={c.id}><code>{c.args.map(formatValue).join(', ')} → {formatValue(c.expected)}</code><span class="spacer" /><Button variant="plain" tone="danger" size="sm" aria-label="احذف الاختبار" onClick={() => rmCase(c.id)}>احذف</Button></div>)}
        <Field label="Arguments (JSON)"><input dir="ltr" value={ca} onInput={e => setCa(e.currentTarget.value)} placeholder="[2,7,11,15], 9" /></Field>
        <Field label="المتوقع (JSON)"><input dir="ltr" value={ce} onInput={e => setCe(e.currentTarget.value)} placeholder="[0,1]" /></Field>
        {cerr && <p class="cs-err" role="alert">{cerr}</p>}
        <Button size="sm" variant="tinted" onClick={addCase}>ضيف اختبار</Button>
      </Card>
    </Playground>
  </>;
}

export function Code() {
  useStore();
  const slug = ui.codeSlug;
  const back = () => goBack({ code: false, codeSlug: null });
  return <Page title={slug ? <Bx t={slugTitle(slug)} /> : 'محرر الكود'} wide onAvatar={openAccount} leading={<BackButton label={slug ? 'المحرر' : 'تمرّن'} onClick={slug ? () => goBack({ code: true, codeSlug: null }) : back} />} data-testid="code">
    {slug ? <ProblemMode key={slug} slug={slug} /> : <Studio />}
  </Page>;
}
