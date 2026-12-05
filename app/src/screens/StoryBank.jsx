// Story bank (STAR): list with check score, editor with live checks + value tags, link-a-story picker, and a hand-off to the AI mock.
import { useState } from 'preact/hooks';
import { useStore, update } from '../sync/store.js';
import { COMPANIES, companyById } from '../data/companies.js';
import { saveStory, deleteStory, storyList, storyChecks } from '../game/stories.js';
import { AR, Bx, toast } from '../lib/ui.jsx';
import { Button, ListSection, ListRow, Badge, EmptyState } from '../ui/index.js';
import { Field, FieldGroup } from '../ui/extra.jsx';
import { MockInterview } from './MockInterview.jsx';
import '../ui/interview.css';

const PARTS = [['s', 'الموقف', 'Situation'], ['t', 'المهمة', 'Task'], ['a', 'الإجراء', 'Action'], ['r', 'النتيجة', 'Result']];
const PART_NAME = { s: 'الموقف', t: 'المهمة', a: 'الإجراء', r: 'النتيجة' };
const EMPTY = { title: '', s: '', t: '', a: '', r: '', metrics: '', tags: [] };

export const scoreTone = n => (n >= 70 ? 'green' : n >= 50 ? 'orange' : 'red');
export const tagLabel = tag => {
  const [cid, vid] = tag.split(':'), c = companyById(cid), v = c?.values.find(x => x.id === vid);
  return v ? { company: c.name, en: v.en, ar: v.ar } : { company: cid, en: vid, ar: vid };
};

/** Live check badges + Arabic tips for a draft. */
export function StoryChecks({ story }) {
  const c = storyChecks(story), ratio = c.iWeRatio;
  const ratioOk = ratio.ratio === null || ratio.ratio >= 0.5;
  return <div class="iv-checks" data-testid="story-checks">
    <div class="iv-badges">
      <Badge tone={scoreTone(c.score)}><span data-testid="story-score">الدرجة <span class="num">{AR(c.score)}</span>/<span class="num">100</span></span></Badge>
      <Badge tone={ratioOk ? 'green' : 'orange'}><span data-testid="check-iwe">I/we <span class="num">{AR(ratio.i)}</span>:<span class="num">{AR(ratio.we)}</span></span></Badge>
      <Badge tone={c.hasMetric ? 'green' : 'orange'}><span data-testid="check-metric">{c.hasMetric ? 'فيه رقم' : 'مفيش رقم'}</span></Badge>
      <Badge tone={c.speakSec >= 90 && c.speakSec <= 180 ? 'green' : 'neutral'}><span data-testid="check-time">~<span class="num">{AR(c.speakSec)}</span> ثانية كلام</span></Badge>
      {c.missing.length > 0 && <Badge tone="red"><span data-testid="check-missing">ناقص: {c.missing.map(k => PART_NAME[k]).join('، ')}</span></Badge>}
    </div>
    {c.l4Signals.length > 0 && <div class="iv-chips" aria-label="إشارات مستوى L4"><span class="iv-chips-label">إشارات L4</span>{c.l4Signals.slice(0, 6).map(w => <span key={w} class="iv-chip ltr" dir="ltr">{w}</span>)}</div>}
    {c.tips.length > 0 && <ul class="iv-tips" data-testid="story-tips">{c.tips.map(t => <li key={t}><Bx t={t} /></li>)}</ul>}
  </div>;
}

/** Values grouped by company; toggling a chip adds/removes `companyId:valueId`. */
function TagPicker({ tags, onChange }) {
  const [open, setOpen] = useState(() => new Set(COMPANIES.filter(c => tags.some(t => t.startsWith(c.id + ':'))).map(c => c.id)));
  const toggleTag = tag => onChange(tags.includes(tag) ? tags.filter(t => t !== tag) : [...tags, tag]);
  const toggleOpen = id => setOpen(s => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });
  return <div class="iv-tagpicker">
    {COMPANIES.map(c => {
      const on = open.has(c.id), count = tags.filter(t => t.startsWith(c.id + ':')).length;
      return <div key={c.id} class="iv-taggroup">
        <button type="button" class="iv-taghead" aria-expanded={on} onClick={() => toggleOpen(c.id)}>
          <span class="iv-taghead-name" dir="ltr">{c.name}</span>{count > 0 && <Badge tone="tint">{AR(count)}</Badge>}<span class="iv-caret" aria-hidden="true">{on ? '▾' : '▸'}</span>
        </button>
        {on && <div class="iv-chips wrap">{c.values.map(v => { const tag = `${c.id}:${v.id}`; return <button type="button" key={tag} class="chip-btn iv-valchip" dir="ltr" aria-pressed={tags.includes(tag)} onClick={() => toggleTag(tag)}>{v.en}</button>; })}</div>}
      </div>;
    })}
  </div>;
}

function StoryEditor({ id, preset, onBack, onTrain }) {
  const state = useStore(), existing = id ? state.practice?.storyBank?.[id] : null;
  const [draft, setDraft] = useState(() => (existing && !existing.deleted ? { ...EMPTY, ...existing } : { ...EMPTY, tags: preset || [] }));
  const [sid, setSid] = useState(existing && !existing.deleted ? id : null), [confirmDel, setConfirmDel] = useState(false), [dirty, setDirty] = useState(false);
  const set = (k, v) => { setDraft(d => ({ ...d, [k]: v })); setDirty(true); };
  const canSave = Boolean(draft.title.trim() || draft.s.trim() || draft.a.trim());
  const save = () => {
    let saved; update(st => { saved = saveStory(st, { ...draft, id: sid || undefined }); });
    setSid(saved.id); setDirty(false); toast('✓', 'اتحفظت القصة');
    return saved.id;
  };
  const del = () => { update(st => { deleteStory(st, sid); }); toast('✓', 'اتمسحت القصة'); onBack(); };
  return <div class="iv-editor" data-testid="story-editor">
    <Button variant="plain" icon="back" onClick={onBack}>بنك القصص</Button>
    <Field label="عنوان القصة"><input dir="ltr" data-testid="story-title" value={draft.title} onInput={e => set('title', e.currentTarget.value)} placeholder="e.g. Cut checkout latency by 40%" /></Field>
    {PARTS.map(([k, ar, en]) => <Field key={k} label={<><Bx t={`${ar} (${en})`} /></>}>
      <textarea dir="ltr" rows={k === 'a' ? 5 : 3} data-testid={`story-${k}`} value={draft[k]} onInput={e => set(k, e.currentTarget.value)} placeholder={k === 'a' ? 'What did *I* do, step by step?' : ''} /></Field>)}
    <Field label="الأرقام (Metrics)" hint="وقت وفّرته، نسبة تحسن، عدد مستخدمين…"><input dir="ltr" data-testid="story-metrics" value={draft.metrics} onInput={e => set('metrics', e.currentTarget.value)} placeholder="e.g. p95 800ms to 480ms, 2M users" /></Field>
    <StoryChecks story={draft} />
    <FieldGroup label="القصة دي بتجاوب على قيم إيه؟" hint="اختار القيم من الشركات اللي بتحضّر ليها."><TagPicker tags={draft.tags} onChange={t => set('tags', t)} /></FieldGroup>
    <div class="iv-actions">
      <Button size="lg" block icon="check" disabled={!canSave} onClick={save} data-testid="story-save">{dirty || !sid ? 'احفظ القصة' : 'محفوظة'}</Button>
      {sid && <Button variant="tinted" block icon="mic" onClick={() => onTrain(dirty ? save() : sid)} data-testid="story-train">اتدرب عليها مع الانترفيور</Button>}
      {sid && !confirmDel && <Button variant="tinted" tone="danger" block icon="trash" onClick={() => setConfirmDel(true)} data-testid="story-delete">احذف القصة</Button>}
      {sid && confirmDel && <div class="iv-confirm" role="alert"><p>تحذف القصة نهائيًا؟</p><div class="iv-row"><Button tone="danger" onClick={del} data-testid="story-delete-confirm">أيوه، احذف</Button><Button variant="tinted" onClick={() => setConfirmDel(false)}>لأ</Button></div></div>}
    </div>
  </div>;
}

/** Pick which stories answer one value (adds/removes its tag), or start a new story with it. */
function LinkStory({ tag, onBack, onNew, onEdit }) {
  const state = useStore(), list = storyList(state), l = tagLabel(tag);
  const toggle = (sid, on) => update(st => { const s = st.practice.storyBank[sid]; saveStory(st, { id: sid, tags: on ? [...(s.tags || []), tag] : (s.tags || []).filter(t => t !== tag) }); });
  return <div class="iv-link" data-testid="link-story">
    <Button variant="plain" icon="back" onClick={onBack}>رجوع</Button>
    <h3 class="iv-h"><Bx t={`اربط قصة بـ ${l.en}`} /></h3>
    <p class="pz-sub">{l.ar}</p>
    {list.length ? <ListSection>{list.map(s => <ListRow key={s.id} title={<Bx t={s.title || 'قصة من غير عنوان'} />} subtitle={<Bx t={`درجة ${storyChecks(s).score}`} />}
      toggle={{ checked: (s.tags || []).includes(tag), onChange: v => toggle(s.id, v) }} aria-label={s.title || 'قصة'} />)}</ListSection>
      : <EmptyState icon="user" title="لسه مفيش قصص" text="اكتب أول قصة وهتتربط بالقيمة دي." />}
    <Button block icon="plus" onClick={() => onNew([tag])} data-testid="link-new">قصة جديدة بالقيمة دي</Button>
    {list.length > 0 && <Button variant="plain" block onClick={() => onEdit(list[0].id)}>عدّل أحدث قصة</Button>}
  </div>;
}

/**
 * initial: { edit: id } | { link: tag } | { create: tags[] } | undefined (list). `onExit` is optional (inline use inside a sheet needs none).
 */
export function StoryBank({ initial }) {
  const state = useStore(), list = storyList(state);
  const [view, setView] = useState(initial || { list: true });
  if (view.edit || view.create) return <StoryEditor key={view.edit || 'new'} id={view.edit} preset={view.create}
    onBack={() => setView({ list: true })} onTrain={sid => setView({ train: sid })} />;
  if (view.link) return <LinkStory tag={view.link} onBack={() => setView({ list: true })} onNew={t => setView({ create: t })} onEdit={id => setView({ edit: id })} />;
  if (view.train) {
    const s = state.practice?.storyBank?.[view.train];
    return <MockInterview story={s} onExit={() => setView({ edit: view.train })} />;
  }
  return <div class="iv-bank" data-testid="story-bank">
    {list.length === 0 && <EmptyState icon="user" title="بنك القصص فاضي" text="كل قصة بتجاوب على أكتر من سؤال. اكتب 6 قصص قوية وغطّي بيها قيم الشركات." action={<Button icon="plus" onClick={() => setView({ create: [] })} data-testid="story-new">قصة جديدة</Button>} />}
    {list.length > 0 && <>
      <ListSection header={<>القصص <Badge>{AR(list.length)}</Badge></>}>
        {list.map(s => { const c = storyChecks(s); return <ListRow key={s.id} title={<Bx t={s.title || 'قصة من غير عنوان'} />}
          subtitle={<Bx t={s.tags?.length ? `${s.tags.length} قيمة مربوطة` : 'مش مربوطة بأي قيمة'} />}
          value={<Badge tone={scoreTone(c.score)}><span class="num">{AR(c.score)}</span></Badge>} chevron onClick={() => setView({ edit: s.id })} data-testid="story-row" />; })}
      </ListSection>
      <Button block icon="plus" onClick={() => setView({ create: [] })} data-testid="story-new">قصة جديدة</Button>
    </>}
  </div>;
}
