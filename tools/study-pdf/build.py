#!/usr/bin/env python3
"""Build a single study PDF for one roadmap volume.

Each study day becomes: a guide page -> the actual book pages -> a problems/recall page
(-> answer pages at chapter end). Guide pages are rendered from HTML with headless Chrome,
then interleaved with book page ranges via pypdf. Output stays local (gitignored).

Usage: python3 tools/study-pdf/build.py vol1_cpp
"""
import html
import json
import re
import subprocess
import sys
import tempfile
from pathlib import Path

from pypdf import PdfReader, PdfWriter

ROOT = Path(__file__).resolve().parents[2]
HERE = Path(__file__).resolve().parent
CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
FONTS = ('<link href="https://fonts.googleapis.com/css2?family=Cairo:wght@700;800'
         '&family=Fira+Code:wght@500&family=Tajawal:wght@400;500;700;800&display=swap" rel="stylesheet">')
AR_DIGITS = str.maketrans("0123456789", "٠١٢٣٤٥٦٧٨٩")


LATIN = re.compile(r"[A-Za-z0-9*#\\'\"<>(\[{][A-Za-z0-9+#:/<>&.,'\"\\_\-=*\[\]{}()!? ]*[A-Za-z0-9+)\]}'\">*]|[A-Za-z]")


def e(s):
    """Escape text and isolate Latin/code runs so RTL layout doesn't reorder them (e.g. C++, '\\n')."""
    s, out, pos = str(s), [], 0
    for m in LATIN.finditer(s):
        out.append(html.escape(s[pos:m.start()]))
        out.append(f'<bdi dir="ltr">{html.escape(m.group(0))}</bdi>')
        pos = m.end()
    out.append(html.escape(s[pos:]))
    return "".join(out)


def ar(n):
    return str(n).translate(AR_DIGITS)


def prob_url(src, pid):
    if src == "lc":
        return f"https://leetcode.com/problems/{pid}/"
    contest, idx = pid[:-1], pid[-1]
    return f"https://codeforces.com/problemset/problem/{contest}/{idx}"


def prob_label(src, pid, name):
    num = f"CF {pid} — " if src == "cf" else ""
    return f'<a href="{prob_url(src, pid)}"><span class="ltr">{e(num + name)}</span></a>'


def tag(src):
    return f'<span class="tag {src}">{"LeetCode" if src == "lc" else "Codeforces"}</span>'


def li(items, cls="clean"):
    if not items:
        return ""
    return f'<ul class="{cls}">' + "".join(f"<li>{e(i)}</li>" for i in items) + "</ul>"


class Pages:
    """Collects generated HTML pages, remembering each one's index."""

    def __init__(self):
        self.html = []

    def add(self, body, cls=""):
        self.html.append(f'<section class="page {cls}">{body}</section>')
        return len(self.html) - 1


def foot(vol, d=None):
    left = f"اليوم {ar(d['day'])} | الأسبوع {ar(d['week'])}" if d else ""
    return f'<div class="foot"><span>{e(vol["title"])}</span><span>{left}</span></div>'


def head(d, label):
    return (f'<div class="kicker">الأسبوع {ar(d["week"])} | اليوم {ar(d["day"])} | {label}</div>'
            f'<h1>{e(d["title"])}</h1>')


def timeline(kind):
    if kind == "practice":
        return ('<div class="timeline"><div class="slot s-solve" style="flex:5">🧩 مسائل<small>ساعتين ونص</small></div>'
                '<div class="slot s-recall">🧠 مراجعة<small>٣٠ دقيقة</small></div></div>')
    return ('<div class="timeline"><div class="slot s-read">📖 قراءة<small>ساعة ونص</small></div>'
            '<div class="slot s-solve">🧩 مسائل<small>ساعة</small></div>'
            '<div class="slot s-recall">🧠 مراجعة<small>٣٠ دقيقة</small></div></div>')


def guide_page(vol, d):
    books = vol["books"]
    reads = ""
    for r in d.get("read", []):
        n = r["to"] - r["from"] + 1
        reads += (f'<div class="kv"><b>الكتاب</b><span class="ltr">{e(books[r["book"]]["name"])}</span>'
                  f'<b>ابدأ من</b><span>{e(r["start"])}</span>'
                  f'<b>وقف عند</b><span>{e(r["stop"])}</span>'
                  f'<b>الصفحات</b><span>{ar(n)} صفحة — موجودين بعد الصفحة دي على طول</span></div>')
    body = head(d, "خطة اليوم") + timeline(d["kind"])
    body += f'<h2>📖 هتقرا إيه</h2><div class="box read">{reads}</div>'
    if d.get("focus"):
        body += f'<h2>🎯 ركّز على</h2><div class="box">{li(d["focus"])}</div>'
    if d.get("skim"):
        body += f'<h2>⏩ عدّي بسرعة</h2><div class="box">{li(d["skim"], "clean skim")}</div>'
    if d.get("note"):
        body += f'<div class="box warn">💡 {e(d["note"])}</div>'
    body += ('<div class="box warn">قاعدة القراءة: أي كود في الكتاب اكتبه بإيدك وشغّله — متنسخش. '
             'لو وقفت عند فكرة أكتر من ١٠ دقايق علّم عليها وكمّل، وارجعلها في وقت المراجعة.</div>')
    return body + foot(vol, d)


def problems_table(probs):
    rows = "".join(
        f'<tr><td><span class="chk"></span></td><td>{prob_label(s, p, n)}</td><td>{tag(s)}</td><td>{e(idea)}</td></tr>'
        for s, p, n, idea in probs)
    return ('<table class="probs"><tr><th></th><th>المسألة</th><th>الموقع</th><th>هتتدرب على</th></tr>'
            f"{rows}</table>")


def recall_block(qs):
    return "".join(f'<div class="q">❓ {e(q)}<div class="lines"></div></div>' for q in qs)


def spaced_problem(days, d):
    """Pick a problem from ~3 study days earlier for spaced re-solving."""
    earlier = [x for x in days if x["day"] <= d["day"] - 3 and x.get("problems")]
    if not earlier:
        return None
    src = earlier[-1]
    return src["problems"][0]


def solve_page(vol, d, days):
    body = head(d, "وقت المسائل والمراجعة")
    body += (f'<h2>🧩 وقت المسائل — افتح اللينك وحل</h2><div class="box solve">{problems_table(d["problems"])}'
             '<p style="margin-top:2mm;font-size:11pt;color:var(--muted)">كل مسألة: حاول ٢٥–٤٠ دقيقة لوحدك. '
             'لو اتزنقت شوف الـ Hint بس، وبعد ما تحل اقرا أحسن حل في الـ Discussion/Editorial وقارن.</p></div>')
    if d.get("exercises"):
        body += (f'<div class="box solve">✍️ <b>تمارين الكتاب:</b> {e(d["exercises"])}<br>'
                 f'<small>{e(vol["starred_note"])}</small></div>')
    if d.get("extra"):
        body += f'<div class="box solve">🛠️ <b>كود بإيدك:</b> {e(d["extra"])}</div>'
    body += f'<h2>🧠 المراجعة — جاوب من دماغك</h2><div class="box recall">{recall_block(d.get("recall", []))}'
    sp = spaced_problem(days, d)
    if sp:
        body += f'<div>🔁 حل تاني من غير ما تبص: {prob_label(sp[0], sp[1], sp[2])}</div>'
    body += "</div>"
    if d.get("answers"):
        body += '<div class="box warn">📕 الصفحات اللي جاية فيها إجابات أسئلة وتمارين الفصل. متفتحهاش غير بعد ما تحل.</div>'
    return body + foot(vol, d)


def practice_page(vol, d, days):
    body = head(d, "يوم مسائل") + timeline("practice")
    body += f'<div class="box">{li(d.get("focus", []))}</div>'
    body += f'<h2>🧩 المسائل</h2><div class="box solve">{problems_table(d["problems"])}</div>'
    body += f'<h2>🧠 المراجعة</h2><div class="box recall">{recall_block(d.get("recall", []))}</div>'
    return body + foot(vol, d)


def review_page(vol, d):
    body = head(d, "مراجعة + يوتيوب")
    body += ('<div class="timeline"><div class="slot s-recall" style="flex:2">🧠 مراجعة<small>ساعة ونص</small></div>'
             '<div class="slot s-read" style="flex:2">🎥 فيديو<small>ساعة ونص</small></div></div>')
    redo = "".join(f'<tr><td><span class="chk"></span></td><td>{prob_label(s, p, n)}</td><td>{tag(s)}</td></tr>'
                   for s, p, n in d.get("redo", []))
    body += (f'<h2>🔁 حل تاني من الصفر (من غير ما تبص على حلك القديم)</h2>'
             f'<div class="box solve"><table class="probs">{redo}</table></div>')
    body += f'<h2>🧠 أسئلة المراجعة</h2><div class="box recall">{li(d.get("recall", []))}</div>'
    if d.get("checklist"):
        items = "".join(f'<tr><td><span class="chk"></span></td><td>{e(c)}</td></tr>' for c in d["checklist"])
        body += f'<h2>✅ Checkpoint</h2><div class="box"><table class="probs">{items}</table></div>'
    if d.get("video"):
        body += (f'<h2>🎥 فيديو الأسبوع</h2><div class="box warn"><b>الموضوع:</b> {e(d["video"])}<br>'
                 '<b>الشكل:</b> ٣٠ ثانية: المشكلة ← الشرح بالرسم ← live code ← ملخص في ٣ نقط. '
                 'متصرفش أكتر من ساعة ونص على التسجيل والمونتاج.</div>')
    body += '<div class="box">😴 بكره راحة — مفيش مذاكرة. الراحة جزء من الخطة.</div>'
    return body + foot(vol, d)


def project_page(vol, d):
    body = head(d, "يوم المشروع")
    body += f'<div class="box">{li(d.get("focus", []))}</div>'
    body += f'<h2>🛠️ المتطلبات</h2><div class="box solve">{li(d["project"])}</div>'
    body += f'<h2>🧠 بعد ما تخلص</h2><div class="box recall">{recall_block(d.get("recall", []))}</div>'
    return body + foot(vol, d)


def cover_page(vol, stats):
    return (f'<div class="kicker" style="color:#94a3b8">خطة المذاكرة — تحت إشراف المينتور</div>'
            f'<h1>{e(vol["title"])}</h1><div class="sub">{e(vol["subtitle"])}</div>'
            '<div class="stats">'
            f'<div class="stat"><b>{ar(stats["weeks"])}</b><span>أسابيع</span></div>'
            f'<div class="stat"><b>{ar(stats["days"])}</b><span>يوم مذاكرة</span></div>'
            f'<div class="stat"><b>{ar(stats["problems"])}</b><span>مسألة</span></div>'
            f'<div class="stat"><b>{ar(3)}</b><span>ساعات في اليوم</span></div></div>'
            '<div class="foot"><span>نسخة شخصية للمذاكرة — متتنشرش</span><span></span></div>')


def rules_page(vol):
    return ('<div class="kicker">قبل ما تبدأ</div><h1>إزاي تستخدم الملف ده</h1>'
            '<h2>📅 شكل اليوم</h2><div class="box">'
            + timeline("study") +
            '<ul class="clean"><li>كل يوم بيبدأ بصفحة «خطة اليوم» — بعدها صفحات الكتاب نفسها — بعدها صفحة «وقت المسائل».</li>'
            '<li>استخدم الـ Bookmarks (الفهرس الجانبي في الـ PDF viewer) عشان تروح لأي يوم.</li>'
            '<li>٥ أيام مذاكرة، اليوم السادس مراجعة + فيديو يوتيوب، اليوم السابع راحة.</li></ul></div>'
            '<h2>📏 القواعد</h2><div class="box"><ul class="clean rules">'
            '<li>ممنوع تغيّر الخطة قبل الـ Checkpoint في آخر المجلد.</li>'
            '<li>ممنوع AI يحلّلك المسألة. مسموح بعد ٤٠ دقيقة محاولة، أو بعد ما تحل عشان تقارن.</li>'
            '<li>كل كود في الكتاب يتكتب بإيدك ويتشغّل.</li>'
            '<li>علّم ✓ على كل مسألة تحلها — الملف ده هو الـ tracker بتاعك.</li>'
            '<li>لو فاتك يوم: كمّل من مكانك، متحاولش «تعوّض» يومين في يوم.</li></ul></div>'
            '<h2>⚙️ التجهيز (يوم صفر)</h2><div class="box"><ul class="clean">'
            '<li>Compiler: على الماك شغّل <code>xcode-select --install</code> (clang). '
            'ملحوظة: <code>#include &lt;bits/stdc++.h&gt;</code> مش موجودة مع clang — اكتب الـ includes بنفسك أو نزّل gcc بـ <code>brew install gcc</code>.</li>'
            '<li>Editor: VS Code + C/C++ extension، أو CLion.</li>'
            '<li>اعمل حساب على leetcode.com و codeforces.com.</li>'
            '<li>اعمل repo على GitHub اسمه cpp-journey وارفع حلولك فيه كل يوم.</li></ul></div>'
            + foot(vol))


def chrome_pdf(html_doc, out_pdf):
    with tempfile.TemporaryDirectory() as td:
        src = Path(td) / "pages.html"
        src.write_text(html_doc, encoding="utf-8")
        subprocess.run([CHROME, "--headless=new", "--disable-gpu", "--no-pdf-header-footer",
                        "--virtual-time-budget=15000", f"--print-to-pdf={out_pdf}", src.as_uri()],
                       check=True, capture_output=True)


def build(vol_id):
    vol = json.loads((HERE / "volumes" / f"{vol_id}.json").read_text(encoding="utf-8"))
    days = vol["days"]
    readers = {k: PdfReader(ROOT / b["path"]) for k, b in vol["books"].items()}
    stats = {"weeks": max(d["week"] for d in days),
             "days": len(days),
             "problems": sum(len(d.get("problems", [])) for d in days)}

    pages = Pages()
    idx_cover = pages.add(cover_page(vol, stats), "cover")
    idx_rules = pages.add(rules_page(vol))
    plan = []  # per day: list of (kind, payload)
    for d in days:
        items = []
        if d["kind"] == "study":
            items.append(("gen", pages.add(guide_page(vol, d)), "خطة اليوم"))
            for r in d["read"]:
                items.append(("book", r, "القراءة"))
            items.append(("gen", pages.add(solve_page(vol, d, days)), "وقت المسائل"))
            if d.get("answers"):
                items.append(("book", d["answers"], "الإجابات"))
        elif d["kind"] == "practice":
            items.append(("gen", pages.add(practice_page(vol, d, days)), "المسائل"))
        elif d["kind"] == "review":
            items.append(("gen", pages.add(review_page(vol, d)), "المراجعة"))
        elif d["kind"] == "project":
            items.append(("gen", pages.add(project_page(vol, d)), "المشروع"))
        plan.append((d, items))

    css = (HERE / "templates" / "style.css").read_text(encoding="utf-8")
    doc = (f'<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8">{FONTS}'
           f"<style>{css}</style></head><body>{''.join(pages.html)}</body></html>")

    out = ROOT / vol["output"]
    out.parent.mkdir(parents=True, exist_ok=True)
    gen_pdf = out.with_suffix(".guides.pdf")
    chrome_pdf(doc, gen_pdf)
    gen = PdfReader(gen_pdf)
    if len(gen.pages) != len(pages.html):
        sys.exit(f"Guide pages overflowed: expected {len(pages.html)} pages, Chrome produced {len(gen.pages)}. "
                 "Shorten the longest day's content.")

    w = PdfWriter()

    def add_gen(i):
        w.add_page(gen.pages[i])
        return len(w.pages) - 1

    def add_book(r):
        rd = readers[r["book"]]
        first = len(w.pages)
        for p in range(r["from"] - 1, r["to"]):
            w.add_page(rd.pages[p])
        return first

    w.add_outline_item("الغلاف", add_gen(idx_cover))
    w.add_outline_item("إزاي تستخدم الملف", add_gen(idx_rules))
    week_nodes = {}
    day_pages = {}
    read_pages = {}
    for d, items in plan:
        start = len(w.pages)
        day_pages[d["day"]] = start + 1
        if d["week"] not in week_nodes:
            week_nodes[d["week"]] = w.add_outline_item(f"الأسبوع {d['week']}", start)
        parts = []
        for kind, payload, label in items:
            pos = add_gen(payload) if kind == "gen" else add_book(payload)
            parts.append((label, pos))
            if label == "القراءة":
                n = payload["to"] - payload["from"] + 1
                read_pages.setdefault(d["day"], []).append([pos + 1, pos + n])
        day_node = w.add_outline_item(f"اليوم {d['day']} — {d['title']}", start, parent=week_nodes[d["week"]])
        if len(parts) > 1:
            for label, pos in parts:
                w.add_outline_item(label, pos, parent=day_node)

    w.page_mode = "/UseOutlines"
    w.compress_identical_objects(remove_duplicates=True, remove_unreferenced=True)
    with open(out, "wb") as f:
        w.write(f)
    gen_pdf.unlink()
    export_tracker_data(vol, day_pages, read_pages)
    print(f"OK {out.relative_to(ROOT)}: {len(w.pages)} pages, {stats}")


def export_tracker_data(vol, day_pages, read_pages):
    """Write the day plan (with PDF page numbers) for the daily tracker page (daily.js)."""
    days = []
    for d in vol["days"]:
        x = {k: v for k, v in d.items() if k != "answers"}
        x["pdfPage"] = day_pages[d["day"]]
        if d["day"] in read_pages:
            x["readPages"] = read_pages[d["day"]]
        sp = spaced_problem(vol["days"], d) if d["kind"] == "study" else None
        if sp:
            x["spaced"] = sp[:3]
        days.append(x)
    data = {"id": vol["id"], "title": vol["title"], "pdf": vol["output"],
            "books": {k: b["name"] for k, b in vol["books"].items()}, "days": days}
    path = ROOT / "study-days-data.js"
    path.write_text("// Generated by tools/study-pdf/build.py — do not edit by hand.\n"
                    f"window.STUDY_VOLUME = {json.dumps(data, ensure_ascii=False)};\n", encoding="utf-8")


if __name__ == "__main__":
    build(sys.argv[1] if len(sys.argv) > 1 else "vol1_cpp")
