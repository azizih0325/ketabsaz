#!/usr/bin/env python3
"""ساخت payloadهای Base64 برای GitHub Secrets از روی Vault خارج از ریپو.

این اسکریپت فقط روی ماشین مالک اجرا می‌شود و خروجی‌اش (فایل‌های Base64)
فقط داخل Vault می‌ماند — هرگز داخل ریپو قرار نمی‌گیرد.

ورودی‌ها (پیش‌فرض در ../private-vault نسبت به ریشه‌ی ریپو):
  hamid-release.jks      کلید انتشار برنامه اصلی
  book-template-key.p12  کلید قالب کتاب (همان key.p12 داخل assets)
و اجزای key/cert/issuer/serial — اول از template.js فعلی ریپو خوانده می‌شوند؛
اگر آن نسخه خالی از کلید باشد (حالت عادی بعد از 6.13.0)، از
<vault>/book-template-bundle.json خوانده می‌شوند. اگر هیچ‌کدام در دسترس نباشند
اسکریپت با خطای واضح می‌ایستد تا bundle اشتباه ساخته نشود.

خروجی‌ها (در <vault>/secrets-payload/):
  RELEASE_KEYSTORE_BASE64.txt       → Secret با همین نام در GitHub
  BOOK_TEMPLATE_BUNDLE_BASE64.txt   → Secret با همین نام در GitHub

گذرواژه‌های کلیدها در این اسکریپت نیستند؛ آن‌ها را جدا و مستقیم در
Settings → Secrets → Actions گیت‌هاب وارد کنید:
  RELEASE_KEYSTORE_PASSWORD ، RELEASE_KEY_PASSWORD (و RELEASE_KEY_ALIAS در صورت نیاز)
"""
import base64
import json
import os
import re
import sys


def main():
    repo = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    vault = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(repo), "private-vault")
    out_dir = os.path.join(vault, "secrets-payload")
    os.makedirs(out_dir, exist_ok=True)

    release_ks = os.path.join(vault, "hamid-release.jks")
    p12_path = os.path.join(vault, "book-template-key.p12")
    template_js = os.path.join(repo, "android-app/www/template.js")
    for p in (release_ks, p12_path, template_js):
        if not os.path.isfile(p):
            sys.exit(f"فایل لازم پیدا نشد: {p}")

    text = open(template_js, encoding="utf-8").read()
    m = re.search(r"APKTPL\s*=\s*(\{.*\})\s*;?\s*$", text, re.S)
    if not m:
        sys.exit("template.js معتبر نیست (APKTPL پیدا نشد)")
    tpl = json.loads(m.group(1))
    fields = ("key", "cert", "issuer", "serial")
    if any(not tpl.get(f) for f in fields):
        vault_bundle = os.path.join(vault, "book-template-bundle.json")
        if not os.path.isfile(vault_bundle):
            sys.exit(
                "template.js خالی از کلید است و " + vault_bundle + " هم نیست؛ "
                "bundle را از نسخه‌ی قبلی template.js (قبل از خالی‌سازی) بسازید."
            )
        tpl = json.load(open(vault_bundle, encoding="utf-8"))
        missing = [f for f in fields if not tpl.get(f)]
        if missing:
            sys.exit("bundle داخل Vault ناقص است: " + ",".join(missing))

    bundle = {
        "key": tpl["key"],
        "cert": tpl["cert"],
        "issuer": tpl["issuer"],
        "serial": tpl["serial"],
        "p12_b64": base64.b64encode(open(p12_path, "rb").read()).decode(),
    }

    outputs = {
        "RELEASE_KEYSTORE_BASE64.txt": base64.b64encode(open(release_ks, "rb").read()).decode(),
        "BOOK_TEMPLATE_BUNDLE_BASE64.txt": base64.b64encode(
            json.dumps(bundle, separators=(",", ":")).encode()).decode(),
    }
    for name, content in outputs.items():
        path = os.path.join(out_dir, name)
        with open(path, "w", encoding="utf-8") as f:
            f.write(content + "\n")
        os.chmod(path, 0o600)
        print(f"{name} ({len(content)} کاراکتر) -> {path}")
    print("تمام شد. محتوای این فایل‌ها را در GitHub Secrets پیست کنید؛ خودشان را جایی کامیت نکنید.")


if __name__ == "__main__":
    main()
