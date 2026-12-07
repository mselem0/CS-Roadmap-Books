import { useState } from 'preact/hooks';
import { AR } from '../../lib/ui.jsx';
import { Widget, Btn, useTicks } from './Shell.jsx';
import { create, put, flush, compact, get, fileCount, KEYS, ABSENT } from './lsm.js';

const FW = 76, FH = 46, GAP = 8, PER = 4, MAX = 8;

function Files({ files, y, read, label }) {
  const shown = files.slice(0, MAX), hit = read?.files || [];
  return <g>
    <text x="2" y={y - 6} class="tb">{label} <tspan class="t2 num">({files.length})</tspan></text>
    {files.length === 0 && <text x="2" y={y + 22} class="t2">فاضي</text>}
    {shown.map((f, i) => {
      const x = (i % PER) * (FW + GAP), yy = y + Math.floor(i / PER) * (FH + GAP), h = hit.find(r => r.id === f.id);
      return <g key={f.id}>
        <rect class={'ls-file' + (h ? (h.hit ? ' hit' : ' seen') : '')} x={x} y={yy} width={FW} height={FH} rx="8" />
        <text x={x + 6} y={yy + 16} class="tb num">#{f.id}</text>
        <text x={x + 6} y={yy + 30} class="t2 num" style="font-size:10px">{f.min}–{f.max}</text>
        <text x={x + 6} y={yy + 41} class="t2 num" style="font-size:9px">{f.entries.length} keys</text>
      </g>;
    })}
    {files.length > MAX && <text x={W - 2} y={y - 6} text-anchor="end" class="t2 num">+{files.length - MAX}</text>}
  </g>;
}
const W = 340;
const rows = n => Math.max(1, Math.ceil(Math.min(n, MAX) / PER));

export function LsmTree() {
  const [st, setSt] = useState(() => create(4));
  const [n, setN] = useState(0);
  const [bloom, setBloom] = useState(false);
  const [key, setKey] = useState('k01');
  const [didRead, setDidRead] = useState(false);
  const [compacted, setCompacted] = useState(null);
  const write = c => { let s = st, i = n; for (let j = 0; j < c; j++, i++) s = put(s, KEYS[(i * 5) % 12], 'v' + (i + 1)); setSt(s); setN(i); };
  const read = didRead ? get(st, key, { bloom }) : null;
  const doCompact = () => { const next = compact(st); if (next !== st) { setCompacted({ before: fileCount(st), after: fileCount(next) }); setSt(next); } };
  const ticks = useTicks({
    a: st.l0.length >= 3 && !!read && read.checked >= 3,
    b: bloom && !!read && read.checked < read.checkedNoBloom,
    c: !!compacted && compacted.after < compacted.before,
  });
  const m = Object.keys(st.mem).length;
  const where = read && (read.found ? `لقيت ${key} = ${read.value} في ${read.from === 'mem' ? 'الـ memtable' : read.from}` : `${key} مش موجود`);
  const summary = `الـ memtable فيها ${AR(m)} من ${AR(st.memCap)}، و${AR(st.l0.length)} ملفات L0 و${AR(st.l1.length)} ملفات L1.` + (read ? ` ${where} بعد فحص ${AR(read.checked)} ملف (read amplification)${bloom ? `؛ من غير bloom كان ${AR(read.checkedNoBloom)}` : ''}.` : ' اختار مفتاح واضغط "اقرأ" لتشوف كام ملف اتفحص.');
  const l0Y = 100, l1Y = l0Y + rows(st.l0.length) * (FH + GAP) + 30, H = l1Y + rows(st.l1.length) * (FH + GAP) + 6;
  const entries = Object.keys(st.mem).sort();

  return <Widget kind="lsm" title="LSM tree: كتابة، flush، compaction" intro="الكتابة بتروح للـ memtable. لما تمتلئ بتتحول لملف L0 غير قابل للتعديل. القراءة بتفحص الملفات من الأحدث للأقدم. الملف المخطط بالأخضر فيه القيمة، والمتقطع اتفحص ومفيهوش."
    summary={summary} ticks={ticks} challenges={[
      { id: 'a', text: 'اكتب لحد ما يبقى عندك 3 ملفات L0 على الأقل، واقرأ مفتاح: الـ read amplification يوصل 3 أو أكتر.' },
      { id: 'b', text: 'شغّل الـ bloom filter واقرأ المفتاح: عدد الملفات المفحوصة يقل.' },
      { id: 'c', text: 'اضغط compact: عدد الملفات يقل وتفضل أحدث قيمة لكل مفتاح.' }]}
    controls={<>
      <Btn onClick={() => write(1)}>اكتب مفتاح</Btn>
      <Btn onClick={() => write(4)}>اكتب 4 مفاتيح</Btn>
      <Btn onClick={() => setSt(flush(st))} disabled={m === 0}>Flush</Btn>
      <Btn onClick={doCompact} disabled={st.l0.length === 0}>Compact</Btn>
      <select class="wgt-select" aria-label="المفتاح المراد قراءته" value={key} onChange={e => setKey(e.currentTarget.value)}>
        {[...KEYS, ABSENT].map(k => <option key={k} value={k}>{k === ABSENT ? k + ' (مش موجود)' : k}</option>)}</select>
      <Btn onClick={() => setDidRead(true)}>اقرأ</Btn>
      <Btn pressed={bloom} onClick={() => setBloom(b => !b)} role="switch" aria-checked={String(bloom)}>Bloom filter</Btn>
    </>}>
    <svg class="wgt-svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`شجرة LSM: memtable فيها ${m} مفاتيح، ${st.l0.length} ملفات L0، ${st.l1.length} ملفات L1`} focusable="false">
      <title>شجرة LSM</title>
      <text x="2" y="12" class="tb">Memtable <tspan class="t2 num">({m}/{st.memCap})</tspan></text>
      <rect class="ls-mem" x="0" y="20" width={W} height="40" rx="8" />
      <text x="8" y="44" class="num" style="font-size:11px">{entries.length ? entries.map(k => `${k}=${st.mem[k][0]}`).join('  ') : 'فاضية'}</text>
      <Files files={st.l0} y={l0Y} read={read} label="L0 (الأحدث أولًا)" />
      <Files files={st.l1} y={l1Y} read={read} label="L1" />
    </svg>
  </Widget>;
}
