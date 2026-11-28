"""Local tests: no Google calls, no WhatsFolder writes, no contact access."""
from concurrent.futures import Future
import http.client
import json
from pathlib import Path
import tempfile
import threading
import unittest
from unittest.mock import patch

from content import BOOKS, chapter_range, export_notebook, validate_plan
from gemini import GenerationError
from server import Handler, Jobs, ThreadingHTTPServer
from PIL import Image
from pypdf import PdfReader


def plan():
    return {'pages': [{'title': 'اختبار', 'source_pages': [55],
                       'blocks': [{'kind': 'code', 'text': 'int a = 5;'}], 'answer': '5'}]}


class DeferredPool:
    def submit(self, *args):
        return Future()


class NotebookTests(unittest.TestCase):
    def test_real_chapter_bookmarks_include_exercises(self):
        self.assertEqual(chapter_range(BOOKS[0], 0), {'start': 55, 'end': 100, 'total': 1038})

    def test_plan_rejects_bad_references_and_dense_pages(self):
        p = plan()
        validate_plan(p, 55, 100)
        p['pages'][0]['source_pages'] = [101]
        with self.assertRaises(GenerationError): validate_plan(p, 55, 100)
        p['pages'][0]['source_pages'] = [55]
        p['pages'][0]['blocks'][0]['text'] = 'word ' * 201
        with self.assertRaises(GenerationError): validate_plan(p, 55, 100)

    def test_job_deduplication_and_global_serialization(self):
        with tempfile.TemporaryDirectory() as d:
            jobs = Jobs(Path(d))
            jobs.pool.shutdown()
            jobs.pool = DeferredPool()
            data = {'book_id': BOOKS[0]['id'], 'chapter_index': 0, 'start': 55, 'end': 100}
            one = jobs.start(data)
            self.assertEqual(jobs.start(data)['id'], one['id'])
            with self.assertRaises(ValueError): jobs.start({**data, 'chapter_index': 1, 'start': 101, 'end': 156})
            self.assertEqual(len(jobs.jobs), 1)

    def test_preview_then_resume_skips_saved_image(self):
        with tempfile.TemporaryDirectory() as d:
            jobs = Jobs(Path(d))
            jobs.pool.shutdown()
            jobs.pool = DeferredPool()
            data = {'book_id': BOOKS[0]['id'], 'chapter_index': 0, 'start': 55, 'end': 100}
            job = jobs.jobs[jobs.start(data)['id']]
            p = plan()
            p['pages'].append(dict(p['pages'][0]))
            def draw(page, number, book, target): Image.new('RGB', (1024, 1536), '#fffdf7').save(target)
            with patch('server.plan_pages', return_value=p), patch('server.render_page', side_effect=draw) as render:
                jobs.run(job, False)
                self.assertEqual(job['state'], 'preview')
                self.assertEqual(render.call_count, 1)
                self.assertFalse((Path(d)/job['id']/'page-02.png').exists())
                jobs.run(job, True)
                self.assertEqual(job['state'], 'complete')
                self.assertEqual(render.call_count, 2)
            reader = PdfReader(Path(d)/job['id']/'notes.pdf')
            self.assertEqual(len(reader.pages), 2)
            self.assertAlmostEqual(float(reader.pages[0].mediabox.width), 595.276, places=2)

    def test_restart_marks_interrupted_job_without_reissuing_requests(self):
        with tempfile.TemporaryDirectory() as d:
            folder = Path(d)/'job';folder.mkdir()
            (folder/'job.json').write_text(json.dumps({'id':'job','state':'rendering'}))
            jobs = Jobs(Path(d))
            self.assertEqual(jobs.jobs['job']['state'], 'error')
            jobs.pool.shutdown()

    def test_transcript_escapes_model_html(self):
        with tempfile.TemporaryDirectory() as d:
            folder=Path(d)
            Image.new('RGB',(1024,1536)).save(folder/'page-01.png')
            p=plan();p['pages'][0]['blocks'][0]['text']='<script>alert(1)</script>'
            export_notebook(folder, BOOKS[0], p, 1, 55, 100)
            text=(folder/'index.html').read_text()
            self.assertNotIn('<script>', text)
            self.assertIn('&lt;script&gt;', text)


class HttpTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.temp = tempfile.TemporaryDirectory()
        cls.server = ThreadingHTTPServer(('127.0.0.1', 0), Handler)
        cls.server.csrf = 'local-test-token'
        cls.server.jobs = Jobs(Path(cls.temp.name))
        cls.thread=threading.Thread(target=cls.server.serve_forever, daemon=True)
        cls.thread.start()

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown();cls.server.server_close();cls.server.jobs.pool.shutdown();cls.thread.join();cls.temp.cleanup()

    def request(self, method, url, headers=None, body=None):
        client=http.client.HTTPConnection('127.0.0.1',self.server.server_port)
        client.request(method,url,body=body,headers=headers or {})
        response=client.getresponse();data=response.read();client.close()
        return response.status,data

    def test_untrusted_web_origin_and_dns_rebinding_are_denied(self):
        self.assertEqual(self.request('GET','/api/status',{'Origin':'https://evil.example'})[0],403)
        self.assertEqual(self.request('GET','/api/status',{'Host':'evil.example'})[0],403)
        self.assertEqual(self.request('GET','/api/status',{'Origin':'null'})[0],403)

    def test_write_requires_csrf_even_on_loopback(self):
        self.assertEqual(self.request('POST','/api/jobs',{'Content-Type':'application/json'},'{}')[0],403)

    def test_config_and_arbitrary_files_cannot_be_downloaded(self):
        for path in ['/tools/notebooks/gemini.py','/../../.env','/%2e%2e/%2e%2e/etc/passwd','/.git/config']:
            self.assertEqual(self.request('GET',path)[0],404,path)

    def test_ui_is_available(self):
        status,data=self.request('GET','/')
        self.assertEqual(status,200)
        self.assertIn(b'notebook-generator.js',data)


if __name__ == '__main__':
    unittest.main()
