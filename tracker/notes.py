"""Study notes: real .md files under My-Study-Notes/{Vol}/day-NN.md, PNG assets, and PDF export.

Stdlib only. Every path is built from validated parts (vol id regex + int day), never from raw input.
"""
import html
import os
import re
import subprocess
import tempfile
import threading
import time
from datetime import date, datetime
from pathlib import Path
from urllib.parse import quote, unquote

ROOT = Path(__file__).resolve().parents[1]
NOTES_ROOT = ROOT / "My-Study-Notes"
CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
MAX_PNG = 5 * 1024 * 1024
PNG_MAGIC = b"\x89PNG\r\n\x1a\n"
VOL_RE = re.compile(r"^vol(\d+)_[a-z]+$")
DAY_RE = re.compile(r"^\d{1,10}$")
NOTE_FILE_RE = re.compile(r"^day-(\d{2,10})\.md$")
ASSET_RE = re.compile(r"^day-(\d{2,10})-(\d{1,4})\.png$")
SCOPES = ("day", "week", "chapter", "volume")
_LOCK = threading.Lock()


class NotesError(ValueError):
    """Bad input; message is safe to show to the user."""


# ---------- validation / paths ----------

def vol_folder(vol):
    m = VOL_RE.match(vol) if isinstance(vol, str) else None
    if not m:
        raise NotesError("bad vol")
    return f"Vol{int(m.group(1))}"


def parse_day(day):
    if isinstance(day, bool):
        raise NotesError("bad day")
    if isinstance(day, int):
        n = day
    elif isinstance(day, str) and DAY_RE.match(day):
        n = int(day)
    else:
        raise NotesError("bad day")
    if not 1 <= n <= 4_294_968_295:
        raise NotesError("bad day")
    return n


def vol_dir(vol):
    return NOTES_ROOT / vol_folder(vol)


def note_path(vol, day):
    return vol_dir(vol) / f"day-{parse_day(day):02d}.md"


def _atomic_write(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_name(f".{path.name}.{os.getpid()}.{threading.get_ident()}.tmp")
    try:
        with open(tmp, "wb") as f:
            f.write(data)
        os.replace(tmp, path)
    finally:
        if tmp.exists():
            tmp.unlink()


# ---------- notes CRUD ----------

def read_note(vol, day):
    p = note_path(vol, day)
    try:
        return {"text": p.read_text(encoding="utf-8"), "exists": True}
    except FileNotFoundError:
        return {"text": "", "exists": False}


def write_note(vol, day, text):
    if not isinstance(text, str):
        raise NotesError("bad text")
    p = note_path(vol, day)
    with _LOCK:
        _atomic_write(p, text.encode("utf-8"))
    return {"ok": True, "updated": _mtime_iso(p)}


def _mtime_iso(p):
    return datetime.fromtimestamp(p.stat().st_mtime).isoformat(timespec="seconds")


def word_count(text):
    return len(re.findall(r"\w+", text))


def list_notes(vol):
    d = vol_dir(vol)
    out = []
    if d.is_dir():
        for p in d.iterdir():
            m = NOTE_FILE_RE.match(p.name)
            if not m or not p.is_file():
                continue
            out.append({"day": int(m.group(1)),
                        "words": word_count(p.read_text(encoding="utf-8", errors="replace")),
                        "updated": _mtime_iso(p)})
    return sorted(out, key=lambda x: x["day"])


# ---------- assets ----------

def save_asset(vol, day, data):
    n = parse_day(day)
    if not data or len(data) > MAX_PNG:
        raise NotesError("bad size")
    if not data.startswith(PNG_MAGIC):
        raise NotesError("not a png")
    adir = vol_dir(vol) / "assets"
    with _LOCK:
        adir.mkdir(parents=True, exist_ok=True)
        ks = [int(m.group(2)) for p in adir.iterdir()
              if (m := ASSET_RE.match(p.name)) and int(m.group(1)) == n]
        name = f"day-{n:02d}-{max(ks, default=0) + 1}.png"
        _atomic_write(adir / name, data)
    return {"path": f"assets/{name}", "url": f"/api/notes/{vol}/assets/{name}"}


def asset_path(vol, name):
    """Validated path of an existing asset, or None."""
    if not isinstance(name, str) or not ASSET_RE.match(name):
        raise NotesError("bad asset")
    p = vol_dir(vol) / "assets" / name
    return p if p.is_file() else None


# ---------- Markdown -> HTML (small, stdlib) ----------

_SAFE_HREF = re.compile(r"^(https?:|mailto:|#|/|\.{0,2}/?[\w\-./%]+$)", re.I)


def _inline(text, img_resolver=None):
    """Render inline markdown. Input is raw text; output is safe HTML."""
    slots = []

    def keep(s):
        slots.append(s)
        return f"\x00{len(slots) - 1}\x00"

    text = text.replace("\x00", "")
    # code spans first (content is literal)
    text = re.sub(r"(`+)(.+?)\1", lambda m: keep(f'<code dir="ltr">{html.escape(m.group(2).strip())}</code>'), text)

    def img(m):
        alt, src = m.group(1), m.group(2).strip().split(" ")[0]
        if img_resolver:
            src = img_resolver(src)
        if src is None:
            return keep(f'<span class="missing">[{html.escape(alt)}]</span>')
        return keep(f'<img alt="{html.escape(alt)}" src="{html.escape(src)}">')

    text = re.sub(r"!\[([^\]]*)\]\(([^)\s]+(?:\s+\"[^\"]*\")?)\)", img, text)

    def link(m):
        label, href = m.group(1), m.group(2).strip().split(" ")[0]
        inner = _inline(label, img_resolver)
        if not _SAFE_HREF.match(href):
            return keep(inner)
        return keep(f'<a href="{html.escape(href)}">{inner}</a>')

    text = re.sub(r"\[([^\]]+)\]\(([^)\s]+(?:\s+\"[^\"]*\")?)\)", link, text)
    text = re.sub(r"<(https?://[^>\s]+)>", lambda m: keep(f'<a href="{html.escape(m.group(1))}">{html.escape(m.group(1))}</a>'), text)
    text = html.escape(text, quote=False)
    text = re.sub(r"\*\*(?=\S)(.+?)(?<=\S)\*\*", r"<strong>\1</strong>", text)
    text = re.sub(r"(?<!\w)__(?=\S)(.+?)(?<=\S)__(?!\w)", r"<strong>\1</strong>", text)
    text = re.sub(r"\*(?=\S)(.+?)(?<=\S)\*", r"<em>\1</em>", text)
    text = re.sub(r"(?<!\w)_(?=\S)(.+?)(?<=\S)_(?!\w)", r"<em>\1</em>", text)
    text = re.sub(r"~~(?=\S)(.+?)(?<=\S)~~", r"<del>\1</del>", text)
    text = re.sub(r"  +\n|\\\n", "<br>\n", text)
    return re.sub(r"\x00(\d+)\x00", lambda m: slots[int(m.group(1))], text)


_FENCE = re.compile(r"^ {0,3}(`{3,}|~{3,})\s*([\w+#.\-]*)")
_HEADING = re.compile(r"^ {0,3}(#{1,6})\s+(.*?)\s*#*\s*$")
_HR = re.compile(r"^ {0,3}([-*_])(\s*\1){2,}\s*$")
_ITEM = re.compile(r"^( *)([-*+]|\d{1,9}[.)])\s+(.*)$")
_TABLE_SEP = re.compile(r"^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$")


def _cells(line):
    line = line.strip()
    if line.startswith("|"):
        line = line[1:]
    if line.endswith("|"):
        line = line[:-1]
    return [c.strip() for c in re.split(r"(?<!\\)\|", line)]


def md_to_html(md, img_resolver=None):
    lines = md.replace("\r\n", "\n").replace("\r", "\n").replace("\t", "    ").split("\n")
    return _blocks(lines, img_resolver)


def _blocks(lines, R):
    out, i, n = [], 0, len(lines)
    inl = lambda s: _inline(s, R)  # noqa: E731
    while i < n:
        line = lines[i]
        if not line.strip():
            i += 1
            continue
        m = _FENCE.match(line)
        if m:
            fence, lang = m.group(1), m.group(2)
            body = []
            i += 1
            while i < n and not lines[i].strip().startswith(fence[0] * len(fence)):
                body.append(lines[i])
                i += 1
            i += 1
            cls = f' class="language-{html.escape(lang)}"' if lang else ""
            out.append(f'<pre dir="ltr"><code{cls}>{html.escape(chr(10).join(body))}</code></pre>')
            continue
        m = _HEADING.match(line)
        if m:
            lvl = len(m.group(1))
            out.append(f'<h{lvl} dir="auto">{inl(m.group(2))}</h{lvl}>')
            i += 1
            continue
        if _HR.match(line):
            out.append("<hr>")
            i += 1
            continue
        if line.lstrip().startswith(">"):
            body = []
            while i < n and lines[i].strip() and lines[i].lstrip().startswith(">"):
                body.append(re.sub(r"^\s*> ?", "", lines[i]))
                i += 1
            out.append(f'<blockquote dir="auto">{_blocks(body, R)}</blockquote>')
            continue
        if "|" in line and i + 1 < n and _TABLE_SEP.match(lines[i + 1]) and "-" in lines[i + 1]:
            head = _cells(line)
            i += 2
            rows = []
            while i < n and lines[i].strip() and "|" in lines[i]:
                rows.append(_cells(lines[i]))
                i += 1
            th = "".join(f'<th dir="auto">{inl(c)}</th>' for c in head)
            tb = "".join("<tr>" + "".join(f'<td dir="auto">{inl(c)}</td>' for c in r) + "</tr>" for r in rows)
            out.append(f"<table><thead><tr>{th}</tr></thead><tbody>{tb}</tbody></table>")
            continue
        m = _ITEM.match(line)
        if m:
            base = len(m.group(1))
            ordered = m.group(2)[0].isdigit()
            items = []
            while i < n:
                mm = _ITEM.match(lines[i])
                if mm and len(mm.group(1)) == base and mm.group(2)[0].isdigit() == ordered:
                    items.append([mm.group(3)])
                    i += 1
                elif lines[i].strip() and items and (len(lines[i]) - len(lines[i].lstrip()) > base):
                    items[-1].append(lines[i][base + 2:] if lines[i][:base + 2].strip() == "" else lines[i].strip())
                    i += 1
                elif not lines[i].strip() and i + 1 < n and items and (
                        len(lines[i + 1]) - len(lines[i + 1].lstrip()) > base) and lines[i + 1].strip():
                    items[-1].append("")
                    i += 1
                else:
                    break
            lis = []
            for it in items:
                first, rest = it[0], it[1:]
                box = re.match(r"^\[([ xX])\]\s+(.*)$", first)
                if box:
                    first = ("☑ " if box.group(1).lower() == "x" else "☐ ") + box.group(2)
                # leading paragraph lines until a nested block starts
                para = [first]
                while rest and rest[0].strip() and not _ITEM.match(rest[0]) and not _FENCE.match(rest[0]):
                    para.append(rest.pop(0).strip())
                inner = inl("\n".join(para))
                if rest:
                    inner += _blocks(rest, R)
                lis.append(f'<li dir="auto">{inner}</li>')
            tag = "ol" if ordered else "ul"
            out.append(f"<{tag}>{''.join(lis)}</{tag}>")
            continue
        para = []
        while i < n and lines[i].strip() and not (
                _FENCE.match(lines[i]) or _HEADING.match(lines[i]) or _HR.match(lines[i])
                or lines[i].lstrip().startswith(">") or _ITEM.match(lines[i])):
            para.append(lines[i].strip())
            i += 1
        out.append(f'<p dir="auto">{"<br>".join(inl(p) for p in para)}</p>')
    return "\n".join(out)


# ---------- export ----------

PRINT_CSS = """
@page { size: A4; margin: 16mm 15mm; }
* { box-sizing: border-box; }
body { font-family: 'Tajawal', 'Geeza Pro', 'Noto Naskh Arabic', sans-serif; font-size: 11.5pt;
       line-height: 1.75; color: #1d1d1f; margin: 0; }
h1, h2, h3, h4 { font-family: 'Cairo', 'Tajawal', sans-serif; line-height: 1.35; break-after: avoid; }
h1 { font-size: 20pt; } h2 { font-size: 15pt; } h3 { font-size: 13pt; }
code, pre { font-family: 'Fira Code', Menlo, monospace; font-size: 9.5pt; }
code { background: #f1f1f4; padding: 0 3px; border-radius: 3px; unicode-bidi: isolate; }
pre { direction: ltr; text-align: left; background: #f6f6f9; border: 1px solid #e3e3ea; border-radius: 6px;
      padding: 8px 10px; white-space: pre-wrap; word-break: break-word; break-inside: avoid; }
pre code { background: none; padding: 0; }
blockquote { margin: 6px 0; padding: 4px 12px; border-inline-start: 3px solid #8a7cf0; background: #f7f5ff; }
table { border-collapse: collapse; width: 100%; margin: 6px 0; }
th, td { border: 1px solid #d9d9e0; padding: 4px 6px; text-align: start; }
img { max-width: 100%; display: block; margin: 6px auto; break-inside: avoid; }
a { color: #4b3fc4; text-decoration: none; }
.title-page { height: 250mm; display: flex; flex-direction: column; justify-content: center; text-align: center;
              break-after: page; }
.title-page h1 { font-size: 30pt; margin: 0 0 8mm; }
.title-page .meta { color: #6b6b75; font-size: 12pt; }
.toc { break-after: page; }
.toc ol { list-style: none; padding: 0; }
.toc li { padding: 3px 0; border-bottom: 1px dotted #ccc; }
.day { break-before: page; }
.day:first-of-type { break-before: auto; }
.day-head { color: #4b3fc4; border-bottom: 2px solid #4b3fc4; padding-bottom: 2mm; }
.missing { color: #b00; }
"""
FONTS = ('<link href="https://fonts.googleapis.com/css2?family=Cairo:wght@700;800'
         '&family=Fira+Code:wght@500&family=Tajawal:wght@400;500;700;800&display=swap" rel="stylesheet">')
SCOPE_LABEL = {"day": "يوم", "week": "أسبوع", "chapter": "فصل", "volume": "المجلد كامل"}


def _img_resolver(vol, vdir):
    base = vdir.resolve()
    api_prefix = f"/api/notes/{vol}/assets/"

    def resolve(src):
        if re.match(r"^(https?:|data:image/)", src, re.I):
            return src
        s = unquote(src.split("?")[0].split("#")[0])
        if s.startswith(api_prefix):
            s = "assets/" + s[len(api_prefix):]
        if s.startswith("/") or ":" in s:
            return None
        p = (base / s).resolve()
        if base not in p.parents or not p.is_file():
            return None
        return p.as_uri()

    return resolve


def slugify(s):
    s = re.sub(r"[^\w\-]+", "-", s.strip(), flags=re.UNICODE).strip("-_")
    return s[:60] or "notes"


def build_export_html(vol, scope, days, title):
    folder = vol_folder(vol)
    if scope not in SCOPES:
        raise NotesError("bad scope")
    if not isinstance(days, list) or not days or len(days) > 999:
        raise NotesError("bad days")
    nums = []
    for d in days:
        n = parse_day(d)
        if n not in nums:
            nums.append(n)
    title = title if isinstance(title, str) and title.strip() else f"ملاحظات {folder}"
    title = title.strip()[:200]
    vdir = vol_dir(vol)
    R = _img_resolver(vol, vdir)
    sections, toc = [], []
    for n in nums:
        p = vdir / f"day-{n:02d}.md"
        if not p.is_file():
            continue
        body = md_to_html(p.read_text(encoding="utf-8"), R)
        sections.append(f'<section class="day" id="day-{n}"><h1 class="day-head" dir="auto">اليوم {n}</h1>\n{body}</section>')
        toc.append(f'<li><a href="#day-{n}">اليوم {n}</a></li>')
    if not sections:
        raise NotesError("no notes for these days")
    esc = html.escape(title)
    doc = f"""<!doctype html>
<html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>{esc}</title>{FONTS}<style>{PRINT_CSS}</style></head>
<body>
<div class="title-page"><h1 dir="auto">{esc}</h1>
<div class="meta">{html.escape(folder)} · {SCOPE_LABEL[scope]} · {len(sections)} يوم · {date.today().isoformat()}</div></div>
<nav class="toc"><h2>المحتويات</h2><ol>{''.join(toc)}</ol></nav>
{''.join(sections)}
</body></html>"""
    return doc, title


def chrome_pdf(html_doc, out_pdf):
    """Same invocation as tools/study-pdf/build.py chrome_pdf."""
    with tempfile.TemporaryDirectory() as td:
        src = Path(td) / "pages.html"
        src.write_text(html_doc, encoding="utf-8")
        subprocess.run([CHROME, "--headless=new", "--disable-gpu", "--no-pdf-header-footer",
                        "--virtual-time-budget=15000", f"--print-to-pdf={out_pdf}", src.as_uri()],
                       check=True, capture_output=True, timeout=180)


def export(vol, scope, days, title):
    doc, title = build_export_html(vol, scope, days, title)
    out_dir = NOTES_ROOT / "Exports"
    out_dir.mkdir(parents=True, exist_ok=True)
    name = f"{slugify(title)}-{date.today().isoformat()}.pdf"
    out = out_dir / name
    if out.exists():
        name = f"{slugify(title)}-{date.today().isoformat()}-{int(time.time()) % 100000}.pdf"
        out = out_dir / name
    try:
        chrome_pdf(doc, str(out))
    except (OSError, subprocess.SubprocessError):
        raise RuntimeError("تعذر طباعة الـ PDF عن طريق Chrome.") from None
    return {"url": f"/{NOTES_ROOT.name}/Exports/{quote(name)}", "file": name}
