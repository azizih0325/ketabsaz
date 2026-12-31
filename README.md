# کتاب ساز اندروید — نسخه ۶.۱۵.۰

سازنده کتاب الکترونیکی فارسی، کاملاً آفلاین و موبایل‌محور: روی خود گوشی کتاب می‌سازد و خروجی‌های APK نصب‌شدنی اندروید، EPUB 3، DOCX، متن/Markdown، HTML، CHM (پروژه)، و بسته‌های iOS/Windows/PWA می‌دهد. سازنده: حمید عزیزی (گروه آموزشی لرن نیکو).

## معماری و ماژول‌ها

```
MainActivity (WebView نیتیو اندروید)
 └─ android_asset/www/index.html
     ├─ app.js            هسته ویرایشگر سازنده و رابط (IIFE با آبجکت سراسری app)
     ├─ persian.js        نرمال‌سازی فارسی + تاریخ شمسی
     ├─ sha256.js         هش SHA-256 خالص JS (برای PIN برنامه)
     ├─ qr.js             سازنده QR آفلاین (دست‌نویس)
     ├─ backup-crypto.js  رمزنگاری AES-GCM + PBKDF2 (پشتیبان رمزدار و سرفصل رمزنگاری‌شده)
     ├─ sanitize.js       پاک‌سازی HTML هنگام Import (حذف script/iframe/handler)
     ├─ bookgen.js        موتور تولید کتاب خروجی تک‌فایل HTML (خواننده + رمزگشایی سرفصل)
     ├─ exporters.js      خروجی‌های EPUB/CHM/HTML/TXT/DOCX/iOS/Windows/PWA
     ├─ apkbuilder.js     سازنده APK درون‌مرورگری (امضای JAR v1 با WebCrypto)
     ├─ template.js       قالب APK کتاب (فیلدهای کلید در ریپو خالی‌اند و موقع بیلد از Secret تزریق می‌شوند) — SECURITY.md را ببینید
     ├─ zip.js / pako.js / pdfjs.js / pdfworker.js   کتابخانه‌ها (ZIP، inflate برای DOCX، PDF)
     └─ style.css / manifest.json / sw.js / فونت وزیر
apk-build/                 پوسته نیتیو + بیلد
 ├─ src/.../MainActivity.java   WebView + پل AndroidBridge
 ├─ src/.../SqlStore.java       ذخیره SQLite بومی (انتقال تکه‌ای داده حجیم)
 ├─ src/.../ApkBuilder.java     کامپایل و امضای APK کتاب در نیتیو
 ├─ src/.../JsonSplit.java      پارسر خام سطح‌بالای JSON (بدون درخت حافظه‌خور)
 ├─ src/.../BookFileProvider.java اشتراک امن فایل خروجی (فقط مسیرهای مجاز برنامه)
 ├─ assets/template/base.apk    قالب APK کتاب (key.p12 فقط موقع بیلد تزریق می‌شود)
 └─ build.gradle / build.sh / build-aab.sh
tests/                     تست‌های خودکار
```

ذخیره‌سازی پروژه‌ها سه لایه دارد: localStorage سبک، SQLite بومی (`SqlStore`)، و انتقال تکه‌ای داده‌های حجیم برای دورزدن سقف‌های پلتفرم (CursorWindow و پل WebView). از JS هیچ SQL خامی پذیرفته نمی‌شود.

## پیش‌نیازها

- JDK 17 (برای Gradle) — بیلد دستی fallback با JDK 11 هم کار می‌کند.
- Android SDK شامل platform 35 و build-tools 35 (شامل `aapt2`، `d8`، `zipalign`، `apksigner`، `android.jar`).
- Gradle 8.11.1 برای بیلد اصلی (در CI خودکار نصب می‌شود؛ برای اولین توسعه محلی کافی است یک بار `gradle wrapper --gradle-version 8.11.1 --distribution-type bin` اجرا شود تا `gradlew` ساخته شود).
- bundletool فقط برای مسیر دستی AAB (`build-aab.sh`).

## کلیدها و Secrets (بیلد گیت‌هاب)

هیچ فایل کلیدی در ریپو نیست. کلیدها فقط در Vault خارج از ریپو نگه داشته می‌شوند و موقع بیلد در CI از GitHub Secrets (`Settings → Secrets and variables → Actions`) تزریق می‌شوند:

| Secret | مقدار |
|---|---|
| `RELEASE_KEYSTORE_BASE64` | Base64 فایل `hamid-release.jks` — ساخت با `python3 scripts/make_secret_payloads.py <vault>` |
| `RELEASE_KEYSTORE_PASSWORD` | گذرواژه کلید انتشار (مستقیم در گیت‌هاب وارد شود؛ در سورس/چت نوشته نشود) |
| `RELEASE_KEY_PASSWORD` | گذرواژه کلید (alias) — اگر خالی باشد از گذرواژه کی‌استور استفاده می‌شود |
| `RELEASE_KEY_ALIAS` | اختیاری؛ پیش‌فرض `bookmaker` |
| `BOOK_TEMPLATE_BUNDLE_BASE64` | Base64 باندل JSON کلید قالب کتاب (`key/cert/issuer/serial` + `p12_b64`) — همان اسکریپت بالا می‌سازد |

CI **همیشه بیلد Release** می‌سازد و APK امضاشده با نام `ketabsaz-6.15.0-release-apk` آپلود می‌کند؛ بیلد Debug در CI ساخته نمی‌شود. اگر Secret کلید انتشار تنظیم نشده باشد، جاب اندروید عمداً با خطای واضح متوقف می‌شود. (اگر Secret کلید قالب کتاب تنظیم نشده باشد، ریلیز ساخته می‌شود ولی قابلیت ساخت APK کتاب داخل برنامه غیرفعال است.)

## ساخت با Gradle (مسیر اصلی)

0. (برای بیلد محلی کامل) کلید قالب کتاب را تزریق کنید: `python3 scripts/inject_template_key.py --bundle <bundle.json>` — خروجی تزریق‌شده را هرگز کامیت نکنید.
1. SDK را مشخص کنید (`local.properties` با `sdk.dir=...` یا متغیر `ANDROID_HOME`).
2. کپی `android-app/www/` به `apk-build/assets/www/` به‌صورت خودکار توسط تسک `syncWebAssets` انجام می‌شود.
3. `gradle :apk-build:assembleDebug` (یا `./gradlew :apk-build:assembleDebug` پس از ساخت wrapper)
4. خروجی: `apk-build/build/outputs/apk/debug/`

بیلد انتشار (امضا فقط از متغیرهای محیطی؛ هیچ گذرواژه‌ای در سورس نیست):

```bash
export RELEASE_KEYSTORE=/path/to/hamid-release.jks
export RELEASE_KEYSTORE_PASSWORD=...
export RELEASE_KEY_ALIAS=bookmaker
export RELEASE_KEY_PASSWORD=...
gradle :apk-build:assembleRelease   # یا :apk-build:bundleRelease برای AAB
```

## ساخت دستی بدون Gradle (fallback)

0. کلید قالب کتاب را تزریق کنید (مرحله ۰ بخش Gradle)؛ بدون آن `build.sh` برای محافظت از قابلیت «ساخت APK کتاب» متوقف می‌شود.
1. محتوای `android-app/www/` را در `apk-build/assets/www/` کپی کنید (مهم!).
2. `cd apk-build && bash build.sh` — ابزارها از پوشه `$SDK` خوانده می‌شوند (پیش‌فرض: `$HOME/.cache/sdk/sdk/android-13`؛ با `SDK=/path` تغییر دهید). JDK 17+ ترجیح داده می‌شود (`JAVA_HOME`).
3. امضای انتشار: اگر فایل کلید انتشار باشد، گذرواژه باید در env باشد: `RELEASE_KS=/path/key.jks RELEASE_PASS=... bash build.sh`؛ وگرنه یک کلید محلی موقت روی همان ماشین ساخته می‌شود (فایل `keystore.jks` دیگر در ریپو نیست).
4. ساخت AAB دستی: `bash build-aab.sh 6.15.0` (بعد از build.sh و با `KSPASS=...`).

مشخصات فعلی: minSdk=23 (اندروید ۶+)، targetSdk=36، versionCode=51، versionName=6.15.0.
`assets/template/base.apk` در ریپو است، اما `key.p12` و فیلدهای کلید `template.js` فقط موقع بیلد تزریق می‌شوند (بخش Secrets بالا).

## اجرای تست‌ها (روی هر ماشین، با مسیر نسبی)

از ریشه ریپو:

```bash
cd tests && npm install && node upgrade.mjs
# انتظار: همه تست‌ها موفق (آخر خط: «نتیجه: ... موفق • ۰ ناموفق»)
```

تست‌های جاوا:

```bash
mkdir -p /tmp/ktests/ir/hamidazizi/ketabsaz
cp apk-build/src/ir/hamidazizi/ketabsaz/JsonSplit.java /tmp/ktests/ir/hamidazizi/ketabsaz/
cp tests/JsonSplitTest.java tests/SqlChunkTest.java /tmp/ktests/
cd /tmp/ktests && javac -encoding UTF-8 ir/hamidazizi/ketabsaz/JsonSplit.java JsonSplitTest.java && java JsonSplitTest
# SqlChunkTest روی SQLite واقعی اجرا می‌شود:
curl -fsSL -o /tmp/sqlite-jdbc.jar https://repo1.maven.org/maven2/org/xerial/sqlite-jdbc/3.46.1.3/sqlite-jdbc-3.46.1.3.jar
curl -fsSL -o /tmp/slf4j-api.jar https://repo1.maven.org/maven2/org/slf4j/slf4j-api/2.0.16/slf4j-api-2.0.16.jar
javac -encoding UTF-8 -cp /tmp/sqlite-jdbc.jar SqlChunkTest.java && java -cp .:/tmp/sqlite-jdbc.jar:/tmp/slf4j-api.jar SqlChunkTest
```

ابزار ساخت PDF تست فشار: `python3 tests/mkpdfs.py` (خروجی در `tests/tmp/`).

CI گیت‌هاب (`.github/workflows/ci.yml`) هر سه گروه تست JS/جاوا و بیلد Gradle را در هر push اجرا می‌کند.

## امنیت

نکات امنیتی، ریسک کلید مشترک امضای کتاب‌های خروجی و روش نگهداری کلیدها در [SECURITY.md](SECURITY.md) آمده است. خلاصه: قفل سرفصل دو نوع است — «قفل نمایشی» (رمز داخل فایل کتاب است) و «رمزنگاری واقعی AES-GCM» (متن و رمز در فایل نیست و فقط در خروجی کتاب باز می‌شود).

## تغییرات نسخه ۶.۱۵.۰

- مهاجرت به Android SDK 36: ‏`compileSdk` و `targetSdk` برابر ۳۶، ارتقای AGP به 8.11.1 و Gradle به 8.11.1؛ دکمه برگشت اندروید به `OnBackInvokedCallback` مهاجرت کرد چون در targetSdk 36 رویداد قدیمی برگشت (`KEYCODE_BACK`) دیگر فراخوانی نمی‌شود.

## تغییرات نسخه ۶.۱۴.۰

- ایمپورت کامل Word (DOCX): عکس‌های داخل سند، جدول‌ها و قالب‌بندی بولد/کج/زیرخط اجرا منتقل می‌شود.
- ایمپورت کتاب EPUB به‌صورت پروژه تازه با سرفصل‌ها و عکس‌های داخلی کتاب.
- پکیج ثابت و کد نسخه (versionCode) قابل تنظیم برای کتاب‌های خروجی APK؛ خواننده‌های قبلی کتاب می‌توانند نسخه تازه را به‌صورت آپدیت بگیرند.
- شروع سریع: چهار قالب آماده کتاب (رمان، جزوه آموزشی، شعر و ادبیات، کاتالوگ و محصولات) از منوی کشو.

## تغییرات نسخه ۶.۱۳.۱

- آماده‌سازی آپدیت انتشار در مایکت (versionCode ۴۹، بالاتر از نسخه منتشرشده ۴۸)؛ CI فقط ریلیز امضاشده با کلید انتشار (`hamid-release`) می‌سازد.
- رفع دو اشکال تست JS و خطای `setup-android` در CI.

## تغییرات نسخه ۶.۱۳.۰

- ارتقای targetSdk به ۳۵ و مهاجرت بیلد اصلی به Gradle + JDK 17 (اسکریپت دستی به‌عنوان fallback می‌ماند)؛ حذف گذرواژه هاردکد کلید انتشار از اسکریپت‌ها.
- یکسان‌سازی نسخه در همه جا: APP_VER، Bridge.version()، مانیفست، کش Service Worker و اسکریپت‌های بیلد (6.13.0 / versionCode 46).
- `sandbox="allow-scripts allow-modals"` برای iframeهای پیش‌نمایش و پاک‌سازی HTML هنگام Import (`sanitize.js`).
- سفیدفهرست مسیرها در BookFileProvider؛ `allowBackup=false` و `usesCleartextTraffic=false`.
- قفل سرفصل: نام‌گذاری شفاف «قفل نمایشی» + رمزنگاری واقعی AES-GCM سرفصل‌ها (فیلد `enc`) با رمزگشایی در خواننده خروجی؛ هشدار خروجی‌های ناسازگار (EPUB/DOCX/...).
- ماژولار شدن: استخراج `persian.js`، `sha256.js`، `qr.js`، `backup-crypto.js` و `sanitize.js` از app.js.
- یکسان‌سازی رفتار دو سازنده APK کتاب (پسوند پکیج بر مبنای روز و هش FNV-1a؛ پدینگ عنوان با فاصله).
- CI گیت‌هاب برای تست JS، تست جاوا و بیلد اندروید؛ مسیرهای تست‌ها نسبی شد.
