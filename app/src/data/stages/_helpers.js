export const lc = (slug, title, why) => ['lc', slug, title, why];
export const lesson = (id, title, goal, learn, apply, recall, evidence, resources, problems = [], prerequisites = [], optional = false) => ({
  id, title, goal, prerequisites, learn, apply, recall, evidence, resources, problems, minutes: 180,
  sessionScope: 'جلسة واحدة؛ المؤقّت يتبع تقسيم وقتك في الإعدادات. بوابات الإتقان والمخرجات التي تتطلب تكرارًا تمتد عبر جلسات مستقلة.',
  ...(optional ? { optional: true } : {}),
});
export const link = (title, url, why, minutes = 60, kind = 'link') => ({ title, url, why, minutes, kind });
export const nc = (slug, title, why) => lc(slug, title, why);
export const q = (slug, title, why = 'تطبيق مباشر لفكرة الجلسة.') => lc(slug, title, why);
// Daily session: same shape as `lesson`, with its own time budget.
export const sess = (id, title, goal, learn, apply, recall, evidence, resources, problems, minutes = 150, optional = false) => ({
  ...lesson(id, title, goal, learn, apply, recall, evidence, resources, problems, [], optional),
  minutes, sessionScope: `تقدير محتوى الجلسة: ${minutes} دقيقة؛ أوقات المؤقّت تتبع تقسيمك في الإعدادات.`,
});
// Linear prerequisite chain inside a stage; `first` lists prerequisites of the first session.
export const chain = (items, first = []) => items.map((item, i) => ({ ...item, prerequisites: i === 0 ? first : [items[i - 1].id] }));

export const weissUrl = 'https://www.pearson.com/en-us/subject-catalog/p/Weiss-Data-Structures-and-Algorithm-Analysis-in-C-4th-Edition/P200000003459';
export const modern = 'https://www.youtube.com/watch?v=w6Mr6Nlf-lE';
export const neetcode = 'https://neetcode.io/practice';
export const cph = 'https://cses.fi/book/book.pdf';
export const mit = 'https://ocw.mit.edu/courses/6-006-introduction-to-algorithms-spring-2020/resources/lecture-videos/';
export const jonas = 'https://jonas.io/courses';
export const gio = 'https://www.youtube.com/playlist?list=PLr3d3QYzkw2xTKNyWpm7XZ63j-HntTyvC';
export const laravel = 'https://laravel.com/docs';
export const weiss = (ch, why, minutes = 60) => link(`Weiss ${ch}`, weissUrl, `${why} (القراءة الأساسية للجلسة)`, minutes);
export const cphl = (ch, why, minutes = 60) => link(`CPH ${ch}`, cph, `${why} (القراءة الأساسية للجلسة)`, minutes);
export const ncl = (why, minutes = 45) => link('NeetCode practice', neetcode, why, minutes);
export const mitl = (why, minutes = 45) => link('MIT 6.006 lectures', mit, why, minutes);
