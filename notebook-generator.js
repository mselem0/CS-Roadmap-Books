(() => {
  'use strict';
  const el = id => document.getElementById(id);
  const query = new URLSearchParams(location.search);
  let config, currentJob, pollTimer, rangeRevision = 0;
  let busy = false;
  const terminal = new Set(['preview', 'complete', 'error']);

  async function api(path, data) {
    const response = await fetch(path, {
      method: data ? 'POST' : 'GET',
      headers: data ? { 'Content-Type': 'application/json', 'X-Notebook-Token': config.csrf } : {},
      body: data ? JSON.stringify(data) : undefined,
      signal: AbortSignal.timeout(20000)
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'تعذر إكمال الطلب.');
    return result;
  }

  function fail(error) {
    el('error').textContent = error.message || 'تعذر الوصول للخدمة المحلية.';
    el('error').hidden = false;
  }

  function setBusy(value) {
    busy = value;
    ['book', 'chapter', 'start', 'end', 'generate'].forEach(id => { el(id).disabled = value; });
    el('continue').disabled = value;
  }

  function drawJob(job) {
    currentJob = job;
    el('result').hidden = false;
    el('status').textContent = job.message;
    el('result-title').textContent = job.state === 'complete' ? 'الكشكول جاهز' : job.state === 'preview' ? 'راجع أول صفحة' : job.state === 'error' ? 'التوليد متوقف' : 'النوتس بتتجهز';
    const running = !terminal.has(job.state);
    setBusy(running);
    el('progress').hidden = !running;
    if (job.total) {
      el('progress').max = job.total;
      el('progress').value = job.count;
    } else el('progress').removeAttribute('value');
    el('links').hidden = !job.pdf;
    if (job.pdf) {
      el('pdf').href = job.pdf;
      el('html').href = job.html;
    }
    el('preview').hidden = !job.preview;
    if (job.preview) el('preview').src = job.preview;
    el('quality').hidden = !job.preview;
    const canContinue = job.state === 'preview' || (job.state === 'error' && job.total > 0);
    el('continue').hidden = !canContinue;
    el('continue').textContent = job.state === 'error' ? 'استكمل الصفحات المتبقية' : `اعتمد التصميم وكمّل الفصل (${job.total - job.count} صفحات إضافية)`;
    clearTimeout(pollTimer);
    if (running) pollTimer = setTimeout(poll, 3000);
  }

  async function poll() {
    try { drawJob(await api(`/api/jobs/${currentJob.id}`)); }
    catch (error) {
      fail(new Error('الاتصال بالخدمة انقطع. الطلب ممكن يكون لسه شغّال؛ حدّث الصفحة لاستعادة حالته قبل أي طلب جديد.'));
      setBusy(false);
    }
  }

  async function range() {
    const revision = ++rangeRevision;
    el('error').hidden = true;
    el('start').value = '';
    el('end').value = '';
    el('generate').disabled = true;
    el('range-help').textContent = 'بحدد نطاق الفصل من فهرس PDF…';
    try {
      const value = await api(`/api/range/${el('book').value}/${el('chapter').value}`);
      if (revision !== rangeRevision) return;
      el('start').max = el('end').max = value.total;
      el('start').value = value.start || '';
      el('end').value = value.end || '';
      el('range-help').textContent = value.start && value.end ? `النطاق من فهرس PDF: ${value.start}–${value.end}. راجعه قبل التوليد.` : `الفهرس لم يحدد النطاق بالكامل. حدّد صفحات ملف PDF بنفسك (الملف ${value.total} صفحة).`;
      el('generate').disabled = !config.configured || busy;
    } catch (error) { if (revision === rangeRevision) fail(error); }
  }

  function chapters(selected = 0) {
    const book = config.books.find(b => b.id === el('book').value);
    el('chapter').replaceChildren(...book.chapters.map((title, index) => new Option(title, index)));
    if (book.chapters[Number(selected)]) el('chapter').value = selected;
    return range();
  }

  el('book').addEventListener('change', () => chapters());
  el('chapter').addEventListener('change', range);
  el('source-form').addEventListener('submit', async event => {
    event.preventDefault();
    el('error').hidden = true;
    setBusy(true);
    try {
      drawJob(await api('/api/jobs', {book_id: el('book').value, chapter_index: Number(el('chapter').value),
        start: Number(el('start').value), end: Number(el('end').value)}));
    } catch (error) { setBusy(false); fail(error); }
  });
  el('continue').addEventListener('click', async () => {
    setBusy(true);
    try { drawJob(await api(`/api/jobs/${currentJob.id}/continue`, {})); }
    catch (error) { setBusy(false); fail(error); }
  });

  async function init() {
    if (location.protocol === 'file:') {
      el('source-form').hidden = true;
      return fail(new Error('شغّل Start-Notebook.command من مجلد المشروع، ثم افتح http://127.0.0.1:8768'));
    }
    try {
      config = await api('/api/status');
      el('book').replaceChildren(...config.books.map(book => new Option(book.title, book.id)));
      if (config.books.some(b => b.id === query.get('book'))) el('book').value = query.get('book');
      await chapters(query.get('chapter') || 0);
      if (!config.configured) fail(new Error('مفتاح Gemini مش متاح في إعداد WhatsFolder.'));
      const same = config.jobs.filter(j => j.book_id === el('book').value && j.chapter_index === Number(el('chapter').value));
      if (same.length) drawJob(same[same.length - 1]);
    } catch (error) { fail(error); }
  }
  init();
})();
