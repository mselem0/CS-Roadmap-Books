#!/usr/bin/env python3
"""Study tracker server: serves the project folder and syncs progress between the Mac and the phone.

GET  /api/state            -> {"rev": n, "state": {...} | null}
PUT  /api/state  {rev, state}
     -> 200 {"rev": n+1} when rev matches the stored rev
     -> 409 {"rev": n, "state": {...}} when another device saved first (client merges, then retries)

Progress lives in tracker-data/progress.json (gitignored), written atomically, with one backup per day.

Also: /app/ (built frontend from app/dist, SPA fallback), /api/notes/... (tracker/notes.py),
/api/ai/... (Gemini proxy, tracker/ai.py — the key never reaches the browser).
POST /api/ai/usage/reset -> resets only this app's local Gemini request count for today;
                            does not change Google's quota or billing.
Stdlib only. Usage: python3 tracker/server.py [port]
"""
import json
import os
import posixpath
import re
import socket
import sys
import threading
import time
from datetime import date
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, unquote

sys.path.insert(0, str(Path(__file__).resolve().parent))
import ai  # noqa: E402
import notes  # noqa: E402

ROOT = Path(__file__).resolve().parents[1]
DATA_DIR = ROOT / "tracker-data"
DATA = DATA_DIR / "progress.json"
APP_DIST = ROOT / "app" / "dist"
MAX_BODY = 5_000_000
MAX_JSON = 2_000_000
STATE_VERSIONS = (5, 6)
LOCK = threading.Lock()
def split_url(raw):
    """(path, query); a leading '//' stays part of the path instead of becoming a host."""
    path, _, query = raw.split("#", 1)[0].partition("?")
    return path, query


def lan_ip():
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(("8.8.8.8", 80))
        ip = s.getsockname()[0]
        s.close()
        if ip and not ip.startswith("127."):
            return ip
    except OSError:
        pass
    return None


NOTES_RE = re.compile(r"^/api/notes/([^/]+)(?:/([^/]+))?(?:/([^/]+))?/?$")


def load():
    try:
        return json.loads(DATA.read_text(encoding="utf-8"))
    except FileNotFoundError:
        return {"rev": 0, "state": None}


def store(doc):
    DATA_DIR.mkdir(exist_ok=True)
    backup = DATA_DIR / f"backup-{date.today().isoformat()}.json"
    if DATA.exists() and not backup.exists():
        backup.write_bytes(DATA.read_bytes())
    if DATA.exists():
        previous = load()
        if (previous.get("state") or {}).get("progressReset", 0) != (doc.get("state") or {}).get("progressReset", 0):
            # Keep the exact pre-reset/restore state, even after the daily backup was made.
            stamp = str(time.time_ns())
            (DATA_DIR / f"before-reset-{stamp}.json").write_bytes(DATA.read_bytes())
    tmp = DATA.with_suffix(".tmp")
    tmp.write_text(json.dumps(doc, ensure_ascii=False), encoding="utf-8")
    os.replace(tmp, DATA)


class Handler(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map,
                      ".mjs": "text/javascript", ".js": "text/javascript", ".woff2": "font/woff2"}

    def end_headers(self):
        # Always revalidate app files so a reload picks up new versions.
        if not self.path.lower().split("?")[0].endswith(".pdf"):
            self.send_header("Cache-Control", "no-cache")
        super().end_headers()

    def _json(self, code, obj):
        body = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _read_body(self, limit):
        n = int(self.headers.get("Content-Length") or 0)
        if n <= 0 or n > limit:
            return None
        return self.rfile.read(n)

    def _read_json(self, limit=MAX_JSON):
        raw = self._read_body(limit)
        if raw is None:
            return None
        try:
            return json.loads(raw)
        except (ValueError, UnicodeDecodeError):
            return None

    def _redirect(self, location):
        self.send_response(302)
        self.send_header("Location", location)
        self.send_header("Content-Length", "0")
        self.end_headers()

    # ---- static safety: never serve tracker-data (secrets!) or dot-folders, whatever the spelling ----
    def _forbidden(self, path):
        url_path = posixpath.normpath(unquote(split_url(path)[0]))
        if any(part.startswith(".") for part in url_path.split("/") if part):
            return True
        fs = Path(self.translate_path(path)).resolve()
        data = DATA_DIR.resolve()
        return str(fs).casefold() == str(data).casefold() or \
            str(fs).casefold().startswith(str(data).casefold() + os.sep)

    def send_head(self):
        if self._forbidden(self.path):
            self.send_error(404)
            return None
        return super().send_head()

    def _app_path(self, path):
        """Map /app/... to /app/dist/... with SPA fallback; returns a rewritten URL path."""
        rest = posixpath.normpath(unquote(path[len("/app/"):]) or ".")
        if rest.startswith("..") or rest.startswith("/"):
            return "/app/dist/index.html"
        f = APP_DIST / rest
        if rest != "." and f.is_file():
            return "/app/dist/" + path[len("/app/"):]
        return "/app/dist/index.html"

    def do_GET(self):
        path = split_url(self.path)[0]
        if path == "/api/state":
            with LOCK:
                return self._json(200, load())
        if path == "/":
            return self._redirect("/app/")
        if path == "/app":
            return self._redirect("/app/")
        if path.startswith("/app/") and not path.startswith("/app/dist/"):
            self.path = self._app_path(path)
            if not (APP_DIST / "index.html").is_file():
                return self._json(503, {"error": "frontend not built (cd app && npm run build)"})
            return super().do_GET()
        if path == "/api/ai/status":
            return self._json(200, ai.status())
        if path == "/api/net":
            ip = lan_ip()
            port = self.server.server_address[1]
            return self._json(200, {"ip": ip, "port": port, "url": f"http://{ip}:{port}/app/" if ip else None})
        if path == "/api/translate":
            qs = parse_qs(split_url(self.path)[1])
            q = (qs.get("q") or [""])[0]
            sl = (qs.get("sl") or ["en"])[0]
            tl = (qs.get("tl") or ["ar"])[0]
            try:
                return self._json(200, ai.translate(q, sl, tl))
            except ai.AIError as e:
                code = 400 if "اكتب كلمة" in str(e) else 502
                return self._json(code, {"error": str(e)})
        if path.startswith("/api/notes/"):
            return self._notes_get(path)
        if path.startswith("/api/"):
            return self._json(404, {"error": "not found"})
        return super().do_GET()

    def do_HEAD(self):
        path = split_url(self.path)[0]
        if path.startswith("/api/"):
            return self.send_error(405)
        if path.startswith("/app/") and not path.startswith("/app/dist/"):
            self.path = self._app_path(path)
        return super().do_HEAD()

    def _notes_get(self, path):
        m = NOTES_RE.match(path)
        if not m:
            return self._json(404, {"error": "not found"})
        vol, a, b = m.groups()
        try:
            if a is None:
                return self._json(200, notes.list_notes(vol))
            if a == "assets" and b:
                p = notes.asset_path(vol, b)
                if not p:
                    return self._json(404, {"error": "not found"})
                data = p.read_bytes()
                self.send_response(200)
                self.send_header("Content-Type", "image/png")
                self.send_header("Content-Length", str(len(data)))
                self.end_headers()
                self.wfile.write(data)
                return None
            if b is None:
                return self._json(200, notes.read_note(vol, a))
        except notes.NotesError as e:
            return self._json(400, {"error": str(e)})
        return self._json(404, {"error": "not found"})

    def do_PUT(self):
        path = split_url(self.path)[0]
        if path == "/api/state":
            return self._put_state()
        if path == "/api/ai/config":
            body = self._read_json(10_000)
            try:
                return self._json(200, ai.save_config(body))
            except ai.AIError as e:
                return self._json(400, {"error": str(e)})
        m = NOTES_RE.match(path)
        if m and m.group(2) and not m.group(3) and m.group(2) != "assets":
            body = self._read_json(MAX_BODY)
            if not isinstance(body, dict) or not isinstance(body.get("text"), str):
                return self._json(400, {"error": "bad body"})
            try:
                return self._json(200, notes.write_note(m.group(1), m.group(2), body["text"]))
            except notes.NotesError as e:
                return self._json(400, {"error": str(e)})
        return self._json(404, {"error": "not found"})

    def _put_state(self):
        n = int(self.headers.get("Content-Length") or 0)
        if n <= 0 or n > MAX_BODY:
            return self._json(413, {"error": "bad size"})
        try:
            body = json.loads(self.rfile.read(n))
            rev, state = int(body["rev"]), body["state"]
            if not isinstance(state, dict) or state.get("version") not in STATE_VERSIONS:
                raise ValueError
        except (ValueError, KeyError, TypeError, json.JSONDecodeError):
            return self._json(400, {"error": "bad body"})
        with LOCK:
            cur = load()
            if rev != cur["rev"]:
                return self._json(409, cur)
            store({"rev": rev + 1, "state": state})
            return self._json(200, {"rev": rev + 1})

    def do_POST(self):
        path, query = split_url(self.path)
        if path == "/api/ai/usage/reset":
            return self._json(200, ai.reset_requests_today())
        if path == "/api/notes/export":
            body = self._read_json()
            if not isinstance(body, dict):
                return self._json(400, {"error": "bad body"})
            try:
                return self._json(200, notes.export(body.get("vol"), body.get("scope"),
                                                    body.get("days"), body.get("title")))
            except notes.NotesError as e:
                return self._json(400, {"error": str(e)})
            except RuntimeError as e:
                return self._json(500, {"error": str(e)})
        m = NOTES_RE.match(path)
        if m and m.group(2) == "assets" and not m.group(3):
            ctype = (self.headers.get("Content-Type") or "").split(";")[0].strip().lower()
            if ctype != "image/png":
                return self._json(415, {"error": "image/png only"})
            n = int(self.headers.get("Content-Length") or 0)
            if n <= 0 or n > notes.MAX_PNG:
                return self._json(413, {"error": "bad size"})
            data = self.rfile.read(n)
            day = (parse_qs(query).get("day") or [""])[0]
            try:
                return self._json(200, notes.save_asset(m.group(1), day, data))
            except notes.NotesError as e:
                return self._json(400, {"error": str(e)})
        if path == "/api/ai/chat":
            body = self._read_json()
            if not isinstance(body, dict):
                return self._json(400, {"error": "bad body"})
            return self._sse(ai.chat_stream(body.get("mode"), body.get("messages"), body.get("context"), level=body.get("level")))
        if path == "/api/ai/json":
            body = self._read_json()
            if not isinstance(body, dict):
                return self._json(400, {"error": "bad body"})
            try:
                return self._json(200, ai.json_call(body.get("mode"), body.get("context")))
            except ai.AIError as e:
                return self._json(502, {"error": str(e)})
        if path == "/api/translate":
            body = self._read_json(20_000)
            if not isinstance(body, dict):
                return self._json(400, {"error": "bad body"})
            try:
                return self._json(200, ai.translate(body.get("text"), body.get("sl", "en"), body.get("tl", "ar")))
            except ai.AIError as e:
                code = 400 if "اكتب كلمة" in str(e) else 502
                return self._json(code, {"error": str(e)})
        return self._json(404, {"error": "not found"})

    def _sse(self, events):
        self.send_response(200)
        self.send_header("Content-Type", "text/event-stream; charset=utf-8")
        self.send_header("X-Accel-Buffering", "no")
        self.send_header("Connection", "close")
        self.end_headers()
        self.close_connection = True
        try:
            for ev in events:
                self.wfile.write(b"data: " + json.dumps(ev, ensure_ascii=False).encode("utf-8") + b"\n\n")
                self.wfile.flush()
        except (BrokenPipeError, ConnectionResetError):
            pass

    def log_message(self, fmt, *args):
        if "/api/" in str(args[0] if args else ""):
            return
        super().log_message(fmt, *args)


def main():
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8765
    srv = ThreadingHTTPServer(("0.0.0.0", port), partial(Handler, directory=str(ROOT)))
    print(f"Study tracker on http://localhost:{port}  (Ctrl+C to stop)", flush=True)
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
