#!/usr/bin/env python3
"""Loopback-only notebook bridge, reading WhatsFolder's Gemini credential locally."""
import argparse
from concurrent.futures import ThreadPoolExecutor
import json
import mimetypes
from pathlib import Path
import secrets
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import unquote, urlsplit

from content import (BOOKS, ROOT, chapter_range, export_notebook, get_book,
                     plan_pages, render_page)
from gemini import GenerationError, credentials

OUTPUT = ROOT / 'My-Study-Notes/Gemini'
TERMINAL = {'preview', 'complete', 'error'}


class Jobs:
    def __init__(self, output=OUTPUT):
        self.output = output
        output.mkdir(parents=True, exist_ok=True)
        self.lock = threading.RLock()
        self.pool = ThreadPoolExecutor(max_workers=1)
        self.jobs = {}
        for manifest in output.glob('*/job.json'):
            try:
                job = json.loads(manifest.read_text())
                if job['state'] not in TERMINAL:
                    job.update(state='error', message='الخدمة اتقفلت أثناء التوليد. يمكن استكمال الصفحات المحفوظة.')
                self.jobs[job['id']] = job
            except (ValueError, KeyError):
                continue

    def save(self, job):
        folder = self.output / job['id']
        folder.mkdir(exist_ok=True)
        temporary = folder / 'job.tmp'
        temporary.write_text(json.dumps(job, ensure_ascii=False, indent=2))
        temporary.replace(folder / 'job.json')

    def update(self, job, **changes):
        with self.lock:
            job.update(changes)
            self.save(job)

    def public(self, job):
        return json.loads(json.dumps(job))

    def _ensure_idle(self):
        if any(j['state'] not in TERMINAL for j in self.jobs.values()):
            raise ValueError('في توليد شغّال حاليًا؛ استنى لحد ما يخلص.')

    def start(self, data):
        book = get_book(data.get('book_id'), data.get('chapter_index'))
        start, end = data.get('start'), data.get('end')
        if type(start) is not int or type(end) is not int or not 1 <= start <= end or end - start > 150:
            raise ValueError('حدد نطاق صفحات PDF صحيحًا بحد أقصى 151 صفحة.')
        with self.lock:
            for job in self.jobs.values():
                if (job['book_id'], job['chapter_index'], job['start'], job['end']) == (book['id'], data['chapter_index'], start, end) and job['state'] != 'error':
                    return self.public(job)
            self._ensure_idle()
            job = {'id': time.strftime('%Y%m%d-%H%M%S') + '-' + secrets.token_hex(4),
                   'book_id': book['id'], 'chapter_index': data['chapter_index'],
                   'start': start, 'end': end, 'state': 'planning', 'count': 0,
                   'total': 0, 'message': 'بقرأ الفصل وبجهز خطة الصفحات…'}
            self.jobs[job['id']] = job
            self.save(job)
            self.pool.submit(self.run, job, False)
            return self.public(job)

    def resume(self, job_id):
        with self.lock:
            job = self.jobs[job_id]
            if job['state'] == 'complete':
                return self.public(job)
            if job['state'] not in {'preview', 'error'}:
                return self.public(job)
            if not (self.output / job_id / 'plan.json').exists():
                raise ValueError('الخطة لم تكتمل؛ ابدأ طلبًا جديدًا.')
            self._ensure_idle()
            self.update(job, state='rendering', message='بكمل الصفحات بعد اعتماد المعاينة…')
            self.pool.submit(self.run, job, True)
            return self.public(job)

    def run(self, job, full):
        folder = self.output / job['id']
        book = get_book(job['book_id'], job['chapter_index'])
        try:
            plan_path = folder / 'plan.json'
            if plan_path.exists():
                plan = json.loads(plan_path.read_text())
            else:
                plan = plan_pages(book, job['chapter_index'], job['start'], job['end'])
                plan_path.write_text(json.dumps(plan, ensure_ascii=False, indent=2))
            self.update(job, total=len(plan['pages']), state='rendering')
            count = len(plan['pages']) if full else 1
            for i, page in enumerate(plan['pages'][:count], 1):
                target = folder / f'page-{i:02}.png'
                if not target.exists():
                    self.update(job, message=f'برسم صفحة {i} من {len(plan["pages"])} بنفس مرجع التصميم…')
                    render_page(page, i, book, target)
                self.update(job, count=i)
            pdf = export_notebook(folder, book, plan, count, job['start'], job['end'])
            base = '/My-Study-Notes/Gemini/' + job['id'] + '/'
            done = count == len(plan['pages'])
            self.update(job, state='complete' if done else 'preview',
                        message='الكشكول جاهز للمراجعة.' if done else 'المعاينة جاهزة. راجع الخط والكود قبل استكمال الفصل.',
                        preview=base + 'page-01.png', html=base + 'index.html', pdf=base + pdf)
        except (GenerationError, ValueError) as error:
            self.update(job, state='error', message=str(error))
        except Exception:
            # No raw exception repr: a provider may include credentials in its error.
            self.update(job, state='error', message='حصل خطأ محلي أثناء قراءة المصدر أو حفظ النتيجة. الصفحات المحفوظة لم تُحذف.')


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *_):
        pass

    def trusted(self):
        port = self.server.server_port
        hosts = {f'127.0.0.1:{port}', f'localhost:{port}'}
        origins = {f'http://{host}' for host in hosts}
        return self.headers.get('Host') in hosts and self.headers.get('Origin') in origins | {None}

    def reply(self, status, payload):
        raw = json.dumps(payload, ensure_ascii=False).encode()
        self.send_response(status)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Cache-Control', 'no-store')
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.send_header('Content-Length', str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

    def do_GET(self):
        if not self.trusted():
            return self.reply(403, {'error': 'مصدر الطلب غير مسموح.'})
        route = unquote(urlsplit(self.path).path)
        try:
            if route == '/api/status':
                try:
                    credentials()
                    configured = True
                except GenerationError:
                    configured = False
                return self.reply(200, {'configured': configured, 'csrf': self.server.csrf,
                                        'image_model': 'gemini-3-pro-image',
                                        'books': BOOKS, 'jobs': [self.server.jobs.public(j) for j in self.server.jobs.jobs.values()]})
            if route.startswith('/api/range/'):
                _, _, _, book_id, index = route.split('/')
                book = get_book(book_id, int(index))
                return self.reply(200, chapter_range(book, int(index)))
            if route.startswith('/api/jobs/'):
                with self.server.jobs.lock:
                    job = self.server.jobs.jobs[route.rsplit('/', 1)[-1]]
                    return self.reply(200, self.server.jobs.public(job))
            if route == '/':
                route = '/Notebook-Generator.html'
            path = (ROOT / route.lstrip('/')).resolve()
            if not path.is_relative_to(ROOT):
                return self.reply(404, {'error': 'الملف غير موجود.'})
            relative = path.relative_to(ROOT)
            allowed = (str(relative) in {'Notebook-Generator.html', 'notebook-generator.js', 'notebook-generator.css', 'مكتبتي_تراكينج_الكتب.html'} or
                       relative.parts[0] in {'covers', 'My-Study-Notes'} or
                       str(relative) in {b['path'] for b in BOOKS})
            if not allowed or not path.is_file() or path.name.startswith('.'):
                return self.reply(404, {'error': 'الملف غير موجود.'})
            # Job plans/manifests are not required by the browser.
            if path.suffix not in {'.html', '.js', '.css', '.png', '.jpg', '.jpeg', '.pdf', '.webp'}:
                return self.reply(404, {'error': 'الملف غير موجود.'})
            raw = path.read_bytes()
            self.send_response(200)
            self.send_header('Content-Type', mimetypes.guess_type(path.name)[0] or 'application/octet-stream')
            self.send_header('X-Content-Type-Options', 'nosniff')
            self.send_header('Cache-Control', 'no-store')
            self.send_header('Content-Length', str(len(raw)))
            self.end_headers()
            self.wfile.write(raw)
        except (ValueError, KeyError, OSError):
            self.reply(400, {'error': 'الكتاب أو الملف أو النطاق غير متاح.'})

    def do_POST(self):
        if not self.trusted() or not secrets.compare_digest(self.headers.get('X-Notebook-Token', ''), self.server.csrf):
            return self.reply(403, {'error': 'افتح مولد النوتس محليًا من جديد.'})
        try:
            length = int(self.headers.get('Content-Length', '0'))
            if not 0 < length <= 4096 or self.headers.get('Content-Type') != 'application/json':
                raise ValueError('طلب غير صالح.')
            data = json.loads(self.rfile.read(length))
            if not isinstance(data, dict):
                raise ValueError('طلب غير صالح.')
            route = urlsplit(self.path).path
            if route == '/api/jobs':
                result = self.server.jobs.start(data)
            elif route.startswith('/api/jobs/') and route.endswith('/continue'):
                result = self.server.jobs.resume(route.split('/')[3])
            else:
                return self.reply(404, {'error': 'المسار غير موجود.'})
            self.reply(202, result)
        except (ValueError, KeyError) as error:
            self.reply(400, {'error': str(error) if isinstance(error, ValueError) else 'الطلب غير موجود.'})


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--port', type=int, default=8768)
    args = parser.parse_args()
    server = ThreadingHTTPServer(('127.0.0.1', args.port), Handler)
    server.csrf = secrets.token_urlsafe(32)
    server.jobs = Jobs()
    print(f'Notebook generator: http://127.0.0.1:{args.port}', flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()
        server.jobs.pool.shutdown(wait=True)


if __name__ == '__main__':
    main()
