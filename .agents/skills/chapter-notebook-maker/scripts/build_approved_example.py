#!/usr/bin/env python3
"""Build the approved one-page design example. Requires Pillow and reportlab."""
from pathlib import Path
import argparse
import shutil
from PIL import Image
from reportlab.pdfgen import canvas
from reportlab.lib.pagesizes import A4
from reportlab.lib.colors import HexColor


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output-dir", type=Path, required=True)
    args = parser.parse_args()
    artwork = Path(__file__).resolve().parents[1] / "assets/approved-notebook-page.png"
    out = args.output_dir.resolve()
    out.mkdir(parents=True, exist_ok=True)
    stem = "Lafore_Ch2_Integer_Division_Example"
    targets = [out / (stem + ext) for ext in (".png", ".pdf", ".html")]
    if any(p.exists() for p in targets):
        parser.error("Example outputs already exist; choose a new output directory to preserve them.")
    png, pdf, html = targets
    shutil.copy2(artwork, png)
    with Image.open(png) as image:
        iw, ih = image.size
    width, height = A4
    scale = min(width / iw, height / ih)
    c = canvas.Canvas(str(pdf), pagesize=A4)
    c.setTitle("C++ Chapter 2 — Integer division — handwritten example")
    c.setFillColor(HexColor("#fdfbf7"))
    c.rect(0, 0, width, height, fill=1, stroke=0)
    c.drawImage(str(png), (width-iw*scale)/2, (height-ih*scale)/2,
                width=iw*scale, height=ih*scale, mask="auto")
    c.showPage()
    c.save()
    html.write_text("""<!doctype html>
<html lang="ar" dir="rtl"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>كشكول C++ — القسمة الصحيحة</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#e9e6df;color:#15264a;font-family:Arial,sans-serif}
main{max-width:900px;margin:auto}figure{margin:0}img{display:block;width:100%;height:auto}
.transcript{background:#fffdf7;padding:28px;line-height:1.9;margin:24px 0}summary{cursor:pointer;font-weight:bold}
pre{direction:ltr;text-align:left;unicode-bidi:isolate;white-space:pre-wrap;background:#f0f3f5;padding:16px;font-size:16px}
a{color:#086475}.notice{padding:12px 24px;background:#fffdf7;font-size:14px}
@page{size:A4;margin:0}@media print{body{background:#fdfbf7}main{max-width:none}.notice,.transcript{display:none}img{width:auto;height:297mm;max-width:210mm;margin:auto}}
</style><main>
<div class="notice">نموذج صفحة واحدة من الفصل الثاني — نسخة تحافظ على الرسم المعتمد. النص داخل الصورة والـPDF غير قابل للبحث؛ النص القابل للنسخ موجود أسفل الصفحة. <a href="Lafore_Ch2_Integer_Division_Example.pdf">فتح PDF</a></div>
<figure><img src="Lafore_Ch2_Integer_Division_Example.png" alt="صفحة بخط يدوي تشرح أن قسمة int على int تسبق تحويل الناتج إلى double. النص والكود متاحان بعد الصورة."></figure>
<section class="transcript"><h1>النص والكود القابلان للنسخ</h1>
<p>القسمة: نوع العملية قبل نوع النتيجة. بص على نوع الأرقام الأول، مش المتغير اللي هيستقبل الناتج.</p>
<pre><code>int a = 5;
int b = 2;
double x = a / b;  // 2.0</code></pre>
<p>الاتنين int، فالقسمة صحيحة: 5 / 2 تنتج int قيمته 2، وبعدها يتحول إلى double قيمته 2.0. الجزء الكسري اتشال قبل التخزين.</p>
<h2>طب نخلي الناتج 2.5 إزاي؟</h2>
<pre><code>double y = static_cast&lt;double&gt;(a) / b;  // 2.5</code></pre>
<p>حوّل طرف قبل القسمة؛ الطرف الآخر يتحول ضمن العملية. نوع المتغير مش بيغيّر العملية اللي حصلت قبله.</p>
<h2>اختبر نفسك</h2><pre><code>double z = 7 / 2;</code></pre>
<details><summary>اعرض الإجابة بعد المحاولة</summary><p>القيمة 3.0؛ لأن 7 و2 من نوع int، فالعملية تنتج 3 ثم تتحول إلى double.</p></details>
<p>المصدر: Robert Lafore، Object-Oriented Programming in C++، الطبعة الرابعة، Chapter 2، Arithmetic Operators، صفحة PDF 86 / مطبوعة 60. الأمثلة هنا تعليمية إضافية، وليست نقلًا حرفيًا لأكواد الكتاب. static_cast شرح حديث مضاف.</p>
<p>تنبيه للتعميم: القسمة الصحيحة في C++ الحديث تحذف الجزء الكسري باتجاه الصفر، وليست تقريبًا لأسفل دائمًا. الأمثلة هنا موجبة والمقسوم عليه غير صفر.</p>
</section></main></html>""", encoding="utf-8")
    for path in targets:
        print(path)


if __name__ == "__main__":
    main()
