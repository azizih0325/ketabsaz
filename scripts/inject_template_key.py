#!/usr/bin/env python3
"""تزریق کلید قالب کتاب از یک bundle (خروجی CI Secret) به فایل‌های بیلد.

bundle یک JSON است با فیلدهای:
  key, cert, issuer, serial   (Base64 — همان فیلدهای APKTPL در template.js)
  p12_b64                     (Base64 فایل key.p12 برای مسیر جاوا/Assets)

این اسکریپت فقط روی نسخه‌ی کاریِ فایل‌ها در CI (یا بیلد محلی) اجرا می‌شود؛
خروجی آن هرگز نباید کامیت شود. سورس ریپو template.js را با فیلدهای خالی نگه می‌دارد.

مثال:
  python3 scripts/inject_template_key.py --bundle /tmp/bundle.json
  python3 scripts/inject_template_key.py --bundle /tmp/bundle.json \
      --template android-app/www/template.js \
      --p12-out apk-build/assets/template/key.p12
"""
import argparse
import base64
import json
import os
import re
import sys


def load_template(path):
    text = open(path, encoding="utf-8").read()
    m = re.search(r"APKTPL\s*=\s*(\{.*\})\s*;?\s*$", text, re.S)
    if not m:
        sys.exit("template.js معتبر نیست (APKTPL پیدا نشد)")
    return json.loads(m.group(1))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--bundle", required=True, help="مسیر فایل JSON باندل کلید قالب")
    ap.add_argument("--template", default="android-app/www/template.js")
    ap.add_argument("--p12-out", default="apk-build/assets/template/key.p12")
    args = ap.parse_args()

    bundle = json.load(open(args.bundle, encoding="utf-8"))
    for field in ("key", "cert", "issuer", "serial", "p12_b64"):
        if not bundle.get(field):
            sys.exit(f"فیلد {field} در باندل خالی است")

    tpl = load_template(args.template)
    for field in ("key", "cert", "issuer", "serial"):
        # صحت Base64 را بررسی کن، ولی محتوای کلید را هرگز چاپ نکن
        base64.b64decode(bundle[field], validate=True)
        tpl[field] = bundle[field]

    header = (
        "/* داده های قالب APK — تولید خودکار؛ فیلدهای کلید موقع بیلد از Secret تزریق می‌شوند.\n"
        "   این فایلِ تزریق‌شده را کامیت نکنید؛ نسخه‌ی ریپو فیلدهای کلیدش خالی است. */\n"
    )
    with open(args.template, "w", encoding="utf-8") as f:
        f.write(header + "var APKTPL = " + json.dumps(tpl, separators=(",", ":")) + ";\n")

    p12 = base64.b64decode(bundle["p12_b64"], validate=True)
    os.makedirs(os.path.dirname(args.p12_out) or ".", exist_ok=True)
    with open(args.p12_out, "wb") as f:
        f.write(p12)
    os.chmod(args.p12_out, 0o600)

    print(f"template.js تزریق شد: key={len(tpl['key'])} cert={len(tpl['cert'])} "
          f"issuer={len(tpl['issuer'])} serial={len(tpl['serial'])} کاراکتر Base64")
    print(f"key.p12 نوشته شد: {len(p12)} بایت -> {args.p12_out}")


if __name__ == "__main__":
    main()
