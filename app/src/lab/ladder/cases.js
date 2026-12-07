// Scale ladder: six systems that grow step by step. Every step's graph (the state BEFORE the fix) is built so the
// stated bottleneck is real when simulated at that qps, or (with `chaos.kill`) the single point of failure the
// kill exposes. Step N+1 = step N + the fix, under more load. Pure data; checked by cases.test.js with simulate().
import { autoLayout } from '../../ai/diagram.js';
import { NODE_TYPES } from '../sim/model.js';

const n = (id, type, params = {}, label) => ({ id, type, label: label || NODE_TYPES[type].ar, params });
const G = (nodes, edges) => autoLayout({ nodes, edges: edges.map(([from, to]) => ({ from, to })) });
/** Next graph from a previous one: add nodes/edges, drop edges, set params, set node ids to remove. */
const grow = (g, { add = [], edges = [], cut = [], set = {}, drop = [] } = {}) => autoLayout({
  nodes: [...g.nodes.filter(x => !drop.includes(x.id)).map(x => ({ ...x, params: { ...x.params, ...(set[x.id] || {}) } })), ...add],
  edges: [...g.edges.filter(e => !cut.some(([a, b]) => a === e.from && b === e.to) && !drop.includes(e.from) && !drop.includes(e.to)), ...edges.map(([from, to]) => ({ from, to }))],
});
const opts = g => [...g.nodes.filter(x => x.type !== 'client').map(x => x.id), 'none'];
const S = (users, graph, answer, problem, fix, tradeoff, lesson, chaos) => ({ users, qps: graph.nodes.find(x => x.type === 'client').params.qps, graph, problem, predictOptions: opts(graph), answer, fix, tradeoff, lesson, ...(chaos ? { chaos } : {}) });

// ---- 1. URL shortener ----
const u1 = G([n('c', 'client', { qps: 700, readRatio: 0.99 }), n('app', 'app', { capacityRps: 500 }), n('db', 'db')], [['c', 'app'], ['app', 'db']]);
const u2 = grow(u1, { add: [n('lb', 'lb')], cut: [['c', 'app']], edges: [['c', 'lb'], ['lb', 'app']], set: { app: { instances: 4 }, c: { qps: 1800 } } });
const u3 = grow(u2, { add: [n('cache', 'cache')], edges: [['app', 'cache'], ['cache', 'db']] });
const u4 = grow(u3, { add: [n('rep', 'db', { role: 'replica' }, 'نسخة قراءة')], edges: [['db', 'rep']], set: { app: { instances: 12 }, cache: { capacityRps: 3000 }, c: { qps: 4000 } } });
const u5 = grow(u4, { add: [n('cache2', 'cache', { capacityRps: 3000 }, 'كاش 2')], edges: [['app', 'cache2'], ['cache2', 'db']], set: { app: { instances: 6 }, c: { qps: 9000 } } });

// ---- 2. News feed ----
const f1 = G([n('c', 'client', { qps: 600, readRatio: 0.95 }), n('app', 'app', { capacityRps: 500 }), n('db', 'db')], [['c', 'app'], ['app', 'db']]);
const f2 = grow(f1, { add: [n('lb', 'lb')], cut: [['c', 'app']], edges: [['c', 'lb'], ['lb', 'app']], set: { app: { instances: 3 }, c: { qps: 1400 } } });
const f3 = grow(f2, { add: [n('cache', 'cache')], edges: [['app', 'cache'], ['cache', 'db']], set: { app: { instances: 16 }, c: { qps: 3000, readRatio: 0.7 } } });
const f4 = grow(f3, { add: [n('q', 'queue'), n('w', 'worker')], edges: [['app', 'q'], ['q', 'w'], ['w', 'db']] });
const f5 = grow(f4, { set: { w: { capacityRps: 1500 } } });

// ---- 3. Chat ----
const c1 = G([n('c', 'client', { qps: 1500, readRatio: 0.3 }), n('app', 'app', { capacityRps: 500, instances: 4 }), n('db', 'db')], [['c', 'app'], ['app', 'db']]);
const c2 = grow(c1, { add: [n('q', 'queue'), n('w', 'worker')], cut: [['app', 'db']], edges: [['app', 'q'], ['q', 'w'], ['w', 'db'], ['app', 'db']] });
const c3 = grow(c2, { set: { w: { capacityRps: 1500 }, c: { qps: 6000 } } });
const c4 = grow(c3, { add: [n('lb', 'lb')], cut: [['c', 'app']], edges: [['c', 'lb'], ['lb', 'app']], set: { app: { instances: 16 }, c: { qps: 3000 } } });
const c5 = grow(c4, { add: [n('lb2', 'lb', {}, 'موزّع 2')], edges: [['c', 'lb2'], ['lb2', 'app']], set: { c: { qps: 3000, readRatio: 0.7 } } });

// ---- 4. Rate limiter ----
const r1 = G([n('c', 'client', { qps: 3000, readRatio: 0.9 }), n('app', 'app', { capacityRps: 500, instances: 2 }), n('db', 'db', { capacityRps: 5000 })], [['c', 'app'], ['app', 'db']]);
const r2 = grow(r1, { add: [n('rl', 'ratelimiter', { limitRps: 1000 })], cut: [['c', 'app']], edges: [['c', 'rl'], ['rl', 'app']] });
const r3 = grow(r2, { set: { rl: { limitRps: 2500 }, app: { instances: 6 }, db: { capacityRps: 1000 } } });
const r4 = grow(r3, { add: [n('cache', 'cache')], edges: [['app', 'cache'], ['cache', 'db']], set: { app: { instances: 4 } } });
const r5 = grow(r4, { set: { app: { instances: 10 } } });

// ---- 5. Notifications ----
const n1 = G([n('c', 'client', { qps: 1500, readRatio: 0.1 }), n('app', 'app', { capacityRps: 500, instances: 4 }), n('db', 'db')], [['c', 'app'], ['app', 'db']]);
const n2 = grow(n1, { add: [n('q', 'queue'), n('w', 'worker', { capacityRps: 300 })], cut: [['app', 'db']], edges: [['app', 'q'], ['q', 'w'], ['w', 'db']] });
const n3 = grow(n2, { add: [n('w2', 'worker', { capacityRps: 600 }, 'عامل 2')], edges: [['q', 'w2'], ['w2', 'db']], set: { w: { capacityRps: 600 } } });
const n4 = grow(n3, { set: { db: { capacityRps: 5000 } } });
const n5 = grow(n4, { add: [n('lb', 'lb')], cut: [['c', 'app']], edges: [['c', 'lb'], ['lb', 'app']], set: { c: { qps: 6000, readRatio: 0.05 }, app: { instances: 20 } } });

// ---- 6. Video ----
const v1 = G([n('c', 'client', { qps: 1200, readRatio: 0.98 }), n('app', 'app', { capacityRps: 500, instances: 2 }), n('db', 'db'), n('st', 'store', {}, 'تخزين الفيديو')], [['c', 'app'], ['app', 'db'], ['app', 'st']]);
const v2 = grow(v1, { add: [n('cdn', 'cdn', { hitRatio: 0.5 })], cut: [['c', 'app']], edges: [['c', 'cdn'], ['cdn', 'app']], set: { c: { qps: 3000 } } });
const v3 = grow(v2, { set: { cdn: { hitRatio: 0.9 }, app: { instances: 4 }, c: { qps: 30000 } } });
const v4 = grow(v3, { add: [n('cache', 'cache')], edges: [['app', 'cache'], ['cache', 'db']], set: { cache: { hitRatio: 0.95 } } });
const v5 = grow(v4, { set: { app: { instances: 12 } } });

export const CASES = [
  { id: 'url-shortener', ar: 'مختصر الروابط', en: 'URL Shortener', icon: 'link', blurb: 'قراءات هائلة وكتابات قليلة: من سيرفر واحد لملايين المستخدمين.', steps: [
    S(50000, u1, 'app', 'سيرفر واحد بيستقبل 700 طلب/ثانية، وسعته 500 بس.', 'ضيف موزّع أحمال (LB) وكتّر نسخ السيرفر (stateless).', 'السيرفر صار stateless: أي حالة جلسة لازم تتنقل لـ DB أو كاش.', 'sys.xu.idurl'),
    S(500000, u2, 'db', 'السيرفرات اتوسّعت، لكن كل قراءة بتروح لقاعدة البيانات مباشرة.', 'ضيف كاش (Redis) قدام الـ DB: الروابط الساخنة هي 90٪ من الطلبات.', 'الكاش ممكن يرجّع بيانات قديمة: اختار TTL مناسب.', 'sys.xu.idurl'),
    S(1000000, u3, 'db', 'الـ DB واقع. الكاش مش بيغطي الكتابات ولا الـ misses، فكل شيء بيفشل.', 'ضيف نسخة replica مع failover تلقائي بحيث مفيش نقطة فشل واحدة.', 'النسخ بتتأخر شوية (replication lag): القراءة ممكن تشوف بيانات أقدم.', 'sys.xu.idurl', { kill: ['db'] }),
    S(5000000, u4, 'cache', 'الكاش بقى عقدة واحدة سعتها 3000 طلب/ثانية، والحمل 4000.', 'وزّع الكاش على أكتر من عقدة بـ consistent hashing.', 'إضافة عقدة كاش بتحرّك جزء من المفاتيح، وهتشوف misses مؤقتة.', 'sys.xu.hashing'),
    S(20000000, u5, 'app', 'الكاش اتقسّم، لكن حمل 9000 طلب/ثانية أكبر من سعة طبقة التطبيق.', 'زوّد النسخ (autoscaling) وحط CDN قدّام صفحات التحويل الأشهر.', 'الـ CDN بيزوّد التكلفة وبيعقّد إلغاء الروابط المنتهية.', 'sys.xu.idurl'),
  ] },
  { id: 'news-feed', ar: 'الـ News Feed', en: 'News Feed', icon: 'list', blurb: 'قراءات كتير وكتابات تتوزّع على المتابعين: fanout.', steps: [
    S(20000, f1, 'app', 'سيرفر واحد وحمل 600 طلب/ثانية.', 'LB وأكتر من نسخة للتطبيق.', 'كل نسخة لازم تقرأ نفس البيانات: الحالة تتحط بره السيرفر.', 'sys.xu.feed'),
    S(200000, f2, 'db', 'القراءات (95٪) كلها رايحة للـ DB.', 'كاش للـ timeline الجاهز.', 'الكاش هيحتاج إبطال (invalidation) لما حد ينشر.', 'sys.xu.feed'),
    S(1000000, f3, 'db', 'مع زيادة الكتابات (30٪)، كل منشور بيتكتب مباشرة في الـ DB.', 'خلّي النشر والـ fanout غير متزامن: queue وعمال.', 'المستخدم ممكن يشوف منشوره بعد ثواني، مش لحظيًا (eventual consistency).', 'sys.xu.feed'),
    S(1000000, f4, 'w', 'العامل الواحد بسعة 200 بس، والكتابات 900 في الثانية.', 'كتّر العمال أو كبّر سعتهم وخلّي الـ queue توزّع.', 'ترتيب الرسائل بيضيع لو أكتر من عامل بدون partitioning.', 'sys.xu.feed'),
    S(5000000, f5, 'cache', 'الكاش وقع (cache stampede): كل القراءات اتحوّلت للـ DB دفعة واحدة.', 'كاش بنسخ متعددة مع request coalescing وTTL عشوائي.', 'تعقيد أكتر ومصاريف ذاكرة أكبر.', 'sys.xu.feed', { kill: ['cache'] }),
  ] },
  { id: 'chat', ar: 'تطبيق الشات', en: 'Chat', icon: 'send', blurb: 'كتابات كتير ومتواصلة، واتصالات طويلة العمر.', steps: [
    S(50000, c1, 'db', 'الرسائل (70٪ كتابة) كلها بتتكتب في الـ DB بسعة 1000 في الثانية.', 'ضيف queue وعمال يكتبوا للـ DB بدل ما التطبيق يستنى.', 'تأكيد الإرسال بقى "تم الاستلام" مش "تم الحفظ".', 'sys.xu.chat'),
    S(100000, c2, 'w', 'العامل الواحد (200 طلب/ثانية) مش قادر يلحّق الـ queue.', 'كبّر سعة العمال أو كتّرهم.', 'ممكن تتكرر الرسائل: لازم idempotency key.', 'sys.xu.chat'),
    S(500000, c3, 'app', 'حمل 6000 طلب/ثانية على سيرفر واحد سعته 2000.', 'LB وعدد أكبر من نسخ الشات.', 'اتصالات WebSocket بتثبّت المستخدم على سيرفر: الـ LB لازم يدعم sticky.', 'sys.xu.chat'),
    S(500000, c4, 'lb', 'الـ LB الوحيد وقع، فكل الاتصالات ماتت.', 'LB تاني بنفس الحمل مع health checks.', 'تكلفة زيادة، وDNS أو anycast للتوزيع بين الاتنين.', 'sys.xu.chat', { kill: ['lb'] }),
    S(2000000, c5, 'db', 'القراءات (70٪) رجعت: تاريخ المحادثات كله من DB واحد.', 'كاش للرسائل الأخيرة ونسخ قراءة للتاريخ القديم.', 'التاريخ القديم أبطأ: اعمل pagination.', 'sys.xu.chat'),
  ] },
  { id: 'rate-limiter', ar: 'محدد المعدل', en: 'Rate Limiter', icon: 'shield', blurb: 'احمي الخدمة من الإساءة والذروة من غير ما تظلم المستخدمين.', steps: [
    S(10000, r1, 'app', '3000 طلب/ثانية، منها مسيء، على سيرفرين سعتهم 1000 بس.', 'ضع rate limiter قدّام التطبيق.', 'الحد لازم يكون per-user مش عام، وإلا بتظلم الكل.', 'sys.xu.ratelimit'),
    S(10000, r2, 'rl', 'المحدد بيرفض الثلثين لأن الحد 1000 عام على كل المستخدمين.', 'ارفع الحد وخلّيه per-user/IP مع زيادة سعة التطبيق.', 'token bucket بيسمح بـ burst، بينما sliding window أدق وأغلى.', 'sys.xu.ratelimit'),
    S(10000, r3, 'db', 'بعد ما اتسمح بالطلبات، القراءات كلها بتضرب الـ DB.', 'كاش قدام الـ DB.', 'الكاش بيخفي الحمل لكن مش بيحميك من الكتابات.', 'sys.xu.ratelimit'),
    S(100000, r4, 'app', 'سيرفرات التطبيق (2000) أصغر من الحمل المسموح (2500).', 'زوّد سعة التطبيق أو نزّل حد المحدد ليطابق السعة.', 'الحد لازم يتظبط مع سعة النظام اللي وراه.', 'sys.xu.ratelimit'),
    S(100000, r5, 'rl', 'المحدد نفسه وقع: كل الطلبات بتفشل.', 'خلّيه fail-open ووزّعه على أكتر من نسخة بحالة مشتركة (Redis).', 'fail-open بيحمي المستخدمين لكنه بيعرّضك للإساءة وقت العطل.', 'sys.xu.ratelimit', { kill: ['rl'] }),
  ] },
  { id: 'notifications', ar: 'نظام الإشعارات', en: 'Notifications', icon: 'bolt', blurb: 'كتابات ضخمة، وإرسال بطيء لجهات خارجية.', steps: [
    S(100000, n1, 'db', 'كل إشعار بيتسجّل في الـ DB مباشرة (90٪ كتابة).', 'queue وعمال: الإرسال يبقى غير متزامن.', 'الإشعار هيتأخر ثواني، وده مقبول.', 'sys.xu.notify'),
    S(200000, n2, 'w', 'عامل واحد بسعة 300 مش كفاية لـ 1350 إشعار/ثانية.', 'كتّر العمال وكبّر سعتهم.', 'كل قناة (push/SMS/email) لها queue خاصة بسرعتها.', 'sys.xu.notify'),
    S(200000, n3, 'db', 'العمال سرّعوا، فالـ DB بقى عنق الزجاجة.', 'زوّد سعة الـ DB أو اكتب على دفعات (batching).', 'الدفعات بتقلل الحمل لكنها بتزوّد التأخير.', 'sys.xu.notify'),
    S(500000, n4, 'app', 'سيرفر التطبيق الوحيد وقع.', 'نسختين على الأقل خلف الـ LB.', 'كل نسخة لازم تكون stateless.', 'sys.xu.notify', { kill: ['app'] }),
    S(5000000, n5, 'w', 'حملة تسويقية: 5700 إشعار/ثانية، والعمال 1800 بس.', 'autoscale للعمال حسب طول الـ queue، وdedupe key لمنع الإرسال المزدوج.', 'الـ retry لازم يكون idempotent وإلا هيتبعت مرتين.', 'sys.xu.notify'),
  ] },
  { id: 'video', ar: 'منصة الفيديو', en: 'Video Streaming', icon: 'video', blurb: 'ملفات ضخمة وقراءات كتير: الـ CDN والتخزين.', steps: [
    S(10000, v1, 'app', 'السيرفر بيخدم كل الطلبات، والحمل 1200 على سعة 1000.', 'CDN قدّام التطبيق للمحتوى المتكرر.', 'محتوى قديم في الـ edge: خطط للـ TTL والـ purge.', 'sys.xu.media'),
    S(100000, v2, 'app', 'الـ CDN جديد وhit ratio نصف الطلبات بس، فالباقي بيوصل للسيرفر.', 'سخّن الـ CDN وزوّد الـ TTL للمحتوى الشائع.', 'TTL أطول يعني تحديث أبطأ.', 'sys.xu.media'),
    S(5000000, v3, 'db', 'الـ metadata (عنوان، وصف) كلها بتتقرأ من DB واحد.', 'كاش للـ metadata، والفيديو نفسه يفضل في object storage.', 'الكاش لازم يتبطّل لما المالك يعدّل الفيديو.', 'sys.xu.media'),
    S(10000000, v4, 'app', 'بعد الـ CDN والكاش، الباقي كله على طبقة التطبيق (3000 على 2000).', 'كتّر نسخ التطبيق أو فعّل autoscaling.', 'الـ scaling مكلف: راقب التكلفة لكل مشاهدة.', 'sys.xu.media'),
    S(50000000, v5, 'cdn', 'الـ CDN وقع، وكل المشاهدين فقدوا الخدمة.', 'CDN ثاني (multi-CDN) مع fallback للأصل.', 'تعقيد وتكلفة أعلى مقابل توفر أفضل.', 'sys.xu.media', { kill: ['cdn'] }),
  ] },
];

export const caseById = id => CASES.find(c => c.id === id) || null;
export const fmtUsers = u => (u >= 1e6 ? `${+(u / 1e6).toFixed(1)}M` : u >= 1e3 ? `${Math.round(u / 1e3)}K` : String(u));

/** Starter designs for the free simulator. */
export const TEMPLATES = [
  { id: 'basic', ar: 'ويب بسيط', hint: 'مستخدمين ← سيرفر ← DB', graph: G([n('c', 'client', { qps: 300, readRatio: 0.8 }), n('app', 'app'), n('db', 'db')], [['c', 'app'], ['app', 'db']]) },
  { id: 'classic', ar: 'ويب بكاش وLB', hint: 'LB + سيرفرين + كاش + replica', graph: G([n('c', 'client', { qps: 1500, readRatio: 0.9 }), n('lb', 'lb'), n('a1', 'app', {}, 'سيرفر 1'), n('a2', 'app', {}, 'سيرفر 2'), n('cache', 'cache'), n('db', 'db'), n('rep', 'db', { role: 'replica' }, 'نسخة قراءة')], [['c', 'lb'], ['lb', 'a1'], ['lb', 'a2'], ['a1', 'cache'], ['a2', 'cache'], ['a1', 'db'], ['a2', 'db'], ['cache', 'db'], ['db', 'rep']]) },
  { id: 'async', ar: 'كتابة غير متزامنة', hint: 'queue وعمال بدل الكتابة المباشرة', graph: G([n('c', 'client', { qps: 800, readRatio: 0.2 }), n('app', 'app', { instances: 2 }), n('q', 'queue'), n('w', 'worker', { capacityRps: 600 }), n('db', 'db')], [['c', 'app'], ['app', 'q'], ['q', 'w'], ['w', 'db']]) },
  { id: 'static', ar: 'محتوى ثابت بـ CDN', hint: 'CDN قدام السيرفر والتخزين', graph: G([n('c', 'client', { qps: 2000, readRatio: 0.98 }), n('cdn', 'cdn'), n('app', 'app', { instances: 2 }), n('db', 'db'), n('st', 'store', {}, 'تخزين')], [['c', 'cdn'], ['cdn', 'app'], ['app', 'db'], ['app', 'st']]) },
];

export const MAX_NODES = 25;
/** Validate an imported/stored graph: known types, unique string ids, finite positions, dangling edges dropped. Null when unusable. */
export function sanitizeGraph(raw) {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.nodes) || !raw.nodes.length) return null;
  const seen = new Set(), nodes = [];
  for (const x of raw.nodes.slice(0, MAX_NODES)) {
    if (!x || typeof x.id !== 'string' || !NODE_TYPES[x.type] || seen.has(x.id) || x.id.length > 40) continue;
    seen.add(x.id);
    const params = {};
    for (const [k, v] of Object.entries(x.params || {})) if (k in NODE_TYPES[x.type].params && (typeof v === typeof NODE_TYPES[x.type].params[k]) && (typeof v !== 'number' || Number.isFinite(v))) params[k] = v;
    nodes.push({ id: x.id, type: x.type, label: String(x.label ?? NODE_TYPES[x.type].ar).slice(0, 40), params, x: Number.isFinite(x.x) ? x.x : 0, y: Number.isFinite(x.y) ? x.y : 0 });
  }
  if (!nodes.length) return null;
  const edges = [], keys = new Set();
  for (const e of Array.isArray(raw.edges) ? raw.edges : []) {
    const k = `${e?.from}>${e?.to}`;
    if (e && seen.has(e.from) && seen.has(e.to) && e.from !== e.to && !keys.has(k)) { keys.add(k); edges.push({ from: e.from, to: e.to }); }
  }
  return { nodes, edges };
}
