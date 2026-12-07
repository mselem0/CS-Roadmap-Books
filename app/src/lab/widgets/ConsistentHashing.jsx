import { useMemo, useState } from 'preact/hooks';
import { AR } from '../../lib/ui.jsx';
import { Widget, Slider, Btn, Meter, useTicks, pct } from './Shell.jsx';
import { hash32 } from './util.js';
import { SPACE, makeKeys, buildRing, assign, change, load, serverName } from './hashing.js';

const C = 160, R = 120, TAU = Math.PI * 2;
const pt = (a, r = R) => [C + r * Math.sin(a), C - r * Math.cos(a)];
const f = n => n.toFixed(1);

function arcs(ring) {
  const by = {};
  ring.forEach((v, i) => {
    const a1 = v.pos / SPACE * TAU, a0 = (i ? ring[i - 1].pos : ring.at(-1).pos - SPACE) / SPACE * TAU;
    if (a1 - a0 < 1e-6) return;
    const [x0, y0] = pt(a0), [x1, y1] = pt(a1);
    (by[v.server] ||= []).push(`M${f(x0)} ${f(y0)}A${R} ${R} 0 ${a1 - a0 > Math.PI ? 1 : 0} 1 ${f(x1)} ${f(y1)}`);
  });
  return by;
}

export function ConsistentHashing() {
  const [servers, setServers] = useState([0, 1, 2, 3, 4]);
  const [vnodes, setVnodes] = useState(50);
  const [last, setLast] = useState(null);
  const keys = useMemo(() => makeKeys(200), []);
  const angles = useMemo(() => keys.map(k => hash32(k) / SPACE * TAU), [keys]);
  const ring = useMemo(() => buildRing(servers, vnodes), [servers, vnodes]);
  const owners = useMemo(() => assign(servers, vnodes, keys).ring, [servers, vnodes, keys]);
  const paths = useMemo(() => arcs(ring), [ring]);
  const counts = load(owners, servers);
  const tags = servers.map(s => ({ s, pos: ring.find(v => v.server === s)?.pos ?? 0 }));

  const mutate = action => { const r = change(servers, vnodes, keys, action); setServers(r.servers); setLast({ ...r, action, vn: vnodes, from: servers.length }); };
  const setV = v => { setVnodes(v); setLast(null); };
  const ticks = useTicks({
    a: !!last,
    b: !!last && last.vn >= 100 && last.ring < 0.3,
    c: !!last && last.ring < last.mod / 2,
  });
  const n = servers.length;
  const summary = last
    ? `${last.action === 'add' ? 'أضفت' : 'حذفت'} سيرفر (من ${AR(last.from)} إلى ${AR(n)}) بـ ${AR(last.vn)} virtual nodes: الـ ring نقل ${AR(pct(last.ring))}% من المفاتيح (المتوقع حوالي 1/N = ${AR(pct(1 / Math.max(last.from, n)))}%)، بينما hash mod N نقل ${AR(pct(last.mod))}%.`
    : `${AR(n)} سيرفرات، ${AR(vnodes)} virtual nodes لكل واحد، و200 مفتاح موزعة. أضف أو احذف سيرفر وشوف كام مفتاح بيتحرك.`;

  return <Widget kind="hashing" title="Consistent hashing مقابل hash mod N" intro="كل مفتاح بيروح لأول virtual node في اتجاه عقارب الساعة. النقط الصغيرة مفاتيح ملوّنة بصاحبها، والمحاطة بخط تخين هي اللي اتنقلت."
    summary={summary} ticks={ticks} challenges={[
      { id: 'a', text: 'أضف أو احذف سيرفر وراقب نسبة المفاتيح المنقولة.' },
      { id: 'b', text: 'ارفع الـ virtual nodes إلى 100 أو أكتر ثم غيّر عدد السيرفرات: النقل يقترب من 1/N.' },
      { id: 'c', text: 'قارن: خلّي الـ ring ينقل أقل من نص اللي ينقله hash mod N.' }]}
    controls={<>
      <div class="wgt-sliders" style="width:100%"><Slider label="Virtual nodes لكل سيرفر" value={vnodes} min={1} max={200} onChange={setV} /></div>
      <Btn onClick={() => mutate('add')} disabled={n >= 8}>أضف سيرفر</Btn>
      <Btn onClick={() => mutate('remove')} disabled={n <= 2}>احذف سيرفر</Btn>
    </>}>
    <svg class="wgt-svg" viewBox="0 0 320 320" role="img" aria-label={`حلقة hashing: ${n} سيرفرات و200 مفتاح`} focusable="false">
      <title>حلقة consistent hashing</title>
      <circle class="ring-guide" cx={C} cy={C} r={R - 22} />
      {servers.map(s => <path key={s} class={'ring-seg s' + (s % 8)} d={(paths[s] || []).join('')} />)}
      {keys.map((k, i) => { const [x, y] = pt(angles[i], R - 22), mv = last?.movedKeys.has(i); return <circle key={k} class={'key-dot c' + (owners[i] % 8) + (mv ? ' moved' : '')} cx={f(x)} cy={f(y)} r={mv ? 4 : 3} />; })}
      {tags.map(({ s, pos }) => { const [x, y] = pt(pos / SPACE * TAU, R + 20); return <g key={s} class="srv-tag"><circle class={'c' + (s % 8)} cx={f(x)} cy={f(y)} r="11" /><text x={f(x)} y={f(y + 4)} text-anchor="middle">{serverName(s)}</text></g>; })}
      <text x={C} y={C - 4} text-anchor="middle" class="tb">{n} × {vnodes}</text>
      <text x={C} y={C + 14} text-anchor="middle" class="t2">servers × vnodes</text>
    </svg>
    <div class="wgt-chips" aria-hidden="true">{servers.map((s, i) => <span key={s}><i class={'wgt-dot b' + (s % 8)} />{serverName(s)} <b class="num">{counts[i]}</b></span>)}</div>
    {last && <div class="wgt-meters" style="display:grid;gap:8px">
      <Meter label="Consistent ring" value={last.ring} tone="tint" />
      <Meter label="Hash mod N" value={last.mod} tone="red" />
    </div>}
  </Widget>;
}
