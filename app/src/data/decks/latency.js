// "كروت الأرقام": latency numbers every engineer should know. Approximate orders of magnitude, not benchmarks.
export const LATENCY_META = { id: 'latency', title: 'أرقام الـ Latency' };

const c = (id, q, a, note = '') => ({ id, q, a, note });

export const LATENCY_CARDS = [
  c('l1', 'قراءة من L1 cache (L1 cache reference)', '~1 ns', 'أسرع حاجة في المعالج، بالكاد نص نانوثانية.'),
  c('branch', 'خطأ توقع الفرع (branch mispredict)', '~3-5 ns', 'المعالج بيرمي الـ pipeline ويبدأ من جديد.'),
  c('l2', 'قراءة من L2 cache', '~4 ns', 'حوالي 3-4 أضعاف L1.'),
  c('mutex', 'قفل وفتح mutex (lock/unlock) بدون تنافس', '~15-25 ns', 'مع التنافس بيعلى بكتير.'),
  c('ram', 'قراءة من الذاكرة RAM (main memory reference)', '~100 ns', 'حوالي 100 ضعف L1.'),
  c('compress', 'ضغط 1 KB بـ Snappy/Zippy (compress 1 KB)', '~2-3 µs', 'ضغط سريع، مش ضغط عالي.'),
  c('net1k', 'إرسال 1 KB على شبكة 1 Gbps (send 1 KB over 1 Gbps)', '~10 µs', '8 kilobits على 1 gigabit في الثانية = 8 µs تقريبًا.'),
  c('ssdrand', 'قراءة عشوائية من SSD (SSD random read 4 KB)', '~16-100 µs', 'يختلف حسب النوع: NVMe أسرع من SATA.'),
  c('ramseq', 'قراءة 1 MB تسلسليًا من RAM (read 1 MB sequentially from RAM)', '~3-30 µs', 'حوالي 10-30 GB/s، يعني 1 MB في عشرات الميكروثواني.'),
  c('ssdseq', 'قراءة 1 MB تسلسليًا من SSD (read 1 MB sequentially from SSD)', '~50-1000 µs', 'من 1 إلى 20 GB/s حسب النوع، ~100 µs لـ NVMe.'),
  c('hddseq', 'قراءة 1 MB تسلسليًا من HDD (read 1 MB sequentially from HDD)', '~1-5 ms', 'حوالي 200 MB/s بعد ما الرأس يوصل.'),
  c('dcrtt', 'رحلة ذهاب وإياب داخل نفس الـ datacenter (same-DC round trip)', '~0.5 ms', 'نصف ملّي ثانية، أساس كل استدعاء بين الخدمات.'),
  c('seek', 'حركة رأس القرص HDD (disk seek)', '~2-10 ms', 'ميكانيكي، ده سبب إن القراءة العشوائية على HDD بطيئة جدًا.'),
  c('pkt150', 'حزمة من California لـ Netherlands ولـ California (CA → Netherlands → CA packet)', '~150 ms', 'سرعة الضوء في الألياف حد أدنى لا يمكن كسره.'),
  c('redis', 'استدعاء Redis/Memcached من نفس الـ DC (cache GET over network)', '~0.5-1 ms', 'الشبكة هي أغلب الوقت، مش الـ lookup نفسه.'),
  c('dbidx', 'استعلام DB بـ index على نفس الـ DC (indexed query)', '~1-5 ms', 'لو الـ index في الذاكرة. بدون index ممكن يوصل ثواني.'),
  c('tls', 'مصافحة TLS جديدة (TLS handshake)', '~1-2 RTT', 'يعني عشرات إلى مئات الملّي ثانية على شبكة واسعة؛ لذلك connection reuse مهم.'),
  c('ctxsw', 'تبديل السياق بين threads (context switch)', '~1-10 µs', 'غير الأثر على الـ cache.'),
  c('dns', 'استعلام DNS غير مخزن (uncached DNS lookup)', '~20-120 ms', 'بيتخزن عادة، لكن أول مرة بتتحسب.'),
  c('ratio', 'نسبة RAM لـ SSD لـ HDD في القراءة العشوائية (RAM vs SSD vs HDD random)', '~100 ns : ~100 µs : ~10 ms', 'كل خطوة أبطأ بحوالي 100-1000 ضعف.'),
];

export const LATENCY_DECK = { ...LATENCY_META, cards: LATENCY_CARDS };
export const DECKS = { latency: LATENCY_DECK };
export const cardKey = (deckId, id) => `${deckId}:${id}`;
