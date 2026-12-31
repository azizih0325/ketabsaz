#!/usr/bin/env python3
"""ساخت PDFهای آزمون برای هارنس‌های درج PDF (tests/pdf-*.mjs)

خروجی‌ها در tests/tmp (نسبت به محل همین فایل):
  pdf-a.pdf, pdf-b.pdf   — برداری کوچک ۳ صفحه‌ای (بدون فونت؛ فقط مستطیل)
  pdf-big.pdf            — برداری ۲۵ صفحه‌ای
  stress-a/b.pdf         — ۱۵ صفحه عکس نویزی (~۸.۳MB) برای تست فشار
  huge-a/b.pdf           — ۵۰ صفحه عکس نویزی (~۳۸.۸MB) برای تست حافظه

وابستگی: pillow (فقط برای نسخه‌های عکسی)
"""
import io, os, random, sys
from pathlib import Path

OUT = str(Path(__file__).resolve().parent / 'tmp')
os.makedirs(OUT, exist_ok=True)

# ── بخش ۱: PDFهای برداری سبک ─────────────────────────────
def build_vector(pages):
    body = []
    n = 3
    page_ids = []
    for i in range(pages):
        page_ids.append(n); n += 2
    kids = " ".join("%d 0 R" % p for p in page_ids)
    body.append((1, "<< /Type /Catalog /Pages 2 0 R >>"))
    body.append((2, "<< /Type /Pages /Kids [%s] /Count %d >>" % (kids, pages)))
    for i, p in enumerate(page_ids):
        x = 60 + (i % 4) * 30
        s = ("q 0.%d 0.4 0.7 rg %d 500 300 240 re f Q\n" % (min(9, 2 + i), x)
             + "q 0.25 0.25 0.25 rg 80 260 435 10 re f Q\nq 0.25 0.25 0.25 rg 80 230 400 10 re f Q\n"
             + "q 0.25 0.25 0.25 rg 80 200 430 10 re f Q\nq 0.25 0.25 0.25 rg 80 170 410 10 re f Q\n")
        body.append((p, "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << >> /Contents %d 0 R >>" % (p + 1)))
        body.append((p + 1, "<< /Length %d >>\nstream\n%sendstream" % (len(s), s)))
    pdf = "%PDF-1.4\n"; offsets = {}
    for num, content in body:
        offsets[num] = len(pdf)
        pdf += "%d 0 obj\n%s\nendobj\n" % (num, content)
    xref = len(pdf); mx = max(offsets) + 1
    pdf += "xref\n0 %d\n0000000000 65535 f \n" % mx
    for i in range(1, mx):
        pdf += "%010d 00000 n \n" % offsets.get(i, 0)
    pdf += "trailer\n<< /Size %d /Root 1 0 R >>\nstartxref\n%d\n%%%%EOF" % (mx, xref)
    return pdf.encode('latin-1')

# ── بخش ۲: PDFهای عکسی نویزی (فشرده‌سازی‌سخت = حجم واقعی) ──
def build_noisy(pages, w=900, h=1260, seed=1, q=80):
    from PIL import Image
    rnd = random.Random(seed)
    out = {1: ("D", "<< /Type /Catalog /Pages 2 0 R >>")}
    img_ids = []; nxt = 4
    for i in range(pages):
        im = Image.new('RGB', (w, h)); px = im.load()
        step = 6 if pages <= 15 else 7
        for y in range(0, h, step):
            for x in range(0, w, step):
                c = (rnd.randint(0, 255), rnd.randint(0, 255), rnd.randint(0, 255))
                for dy in range(step):
                    for dx in range(step):
                        if x + dx < w and y + dy < h: px[x + dx, y + dy] = c
        jb = io.BytesIO(); im.save(jb, 'JPEG', quality=q); jb = jb.getvalue()
        out[nxt] = ("S", "<< /Type /XObject /Subtype /Image /Width %d /Height %d /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length %d >>" % (w, h, len(jb)), jb)
        img_ids.append(nxt); nxt += 1
    page_ids = []
    for i in range(pages): page_ids.append(nxt); nxt += 2
    kids = " ".join("%d 0 R" % p for p in page_ids)
    out[2] = ("D", "<< /Type /Pages /Kids [%s] /Count %d >>" % (kids, pages))
    for i, (iid, pid) in enumerate(zip(img_ids, page_ids)):
        s = "q 595 0 0 842 0 0 cm /Im%d Do Q\n" % i
        out[pid] = ("D", "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /XObject << /Im%d %d 0 R >> >> /Contents %d 0 R >>" % (i, iid, pid + 1))
        out[pid + 1] = ("S", "<< /Length %d >>" % len(s), s.encode('latin-1'))
    pdf = "%PDF-1.4\n"; offsets = {}
    for num in sorted(out):
        e = out[num]; offsets[num] = len(pdf)
        if e[0] == "D": pdf += "%d 0 obj\n%s\nendobj\n" % (num, e[1])
        else: pdf += "%d 0 obj\n%s\nstream\n" % (num, e[1]) + e[2].decode('latin-1') + "\nendstream\nendobj\n"
    xref = len(pdf); mx = max(offsets) + 1
    pdf += "xref\n0 %d\n0000000000 65535 f \n" % mx
    for i in range(1, mx): pdf += "%010d 00000 n \n" % offsets.get(i, 0)
    pdf += "trailer\n<< /Size %d /Root 1 0 R >>\nstartxref\n%d\n%%%%EOF" % (mx, xref)
    return pdf.encode('latin-1')

if __name__ == '__main__':
    w = lambda n, d: open(os.path.join(OUT, n), 'wb').write(d)
    w('pdf-a.pdf', build_vector(3))
    w('pdf-b.pdf', build_vector(3))
    w('pdf-big.pdf', build_vector(25))
    if '--all' in sys.argv:          # نسخه‌های حجیم فقط با درخواست
        w('stress-a.pdf', build_noisy(15, seed=7))
        w('stress-b.pdf', build_noisy(15, seed=9))
        w('huge-a.pdf', build_noisy(50, w=1100, h=1540, seed=21, q=82))
        w('huge-b.pdf', build_noisy(50, w=1100, h=1540, seed=23, q=82))
    for f in sorted(os.listdir(OUT)):
        if f.endswith('.pdf'):
            print("%-14s %10d بایت" % (f, os.path.getsize(os.path.join(OUT, f))))
    print("OK")
