# راهنمای بیلد — کتاب ساز اندروید 6.12.2

## پیش‌نیازها
- JDK 11+، zip/unzip
- Android build-tools 33.0.2 + platform-33 (فایل‌های aapt2, d8, zipalign, apksigner, lib/, lib64/, core-lambda-stubs.jar, android.jar در یک پوشه)
- bundletool (github.com/google/bundletool)

## ساخت APK
1. محتوای `android-app/www/` را در `apk-build/assets/www/` کپی کنید (مهم!)
2. `cd apk-build && bash build.sh`
3. اگر `~/release-key/hamid-release.jks` موجود باشد با کلید انتشار امضا می‌شود، وگرنه keystore.jks محلی (123456)

## ساخت AAB
4. `bash build-aab.sh 6.12.2` (باید بعد از build.sh اجرا شود)

## نکته‌ها
- minSdk=23 (اندروید ۶+)، versionCode=45
- assets/template/base.apk و key.p12 برای «ساخت APK کتاب» داخل برنامه لازم‌اند — build.sh بدون آن‌ها متوقف می‌شود
- تست: `cd tests && npm install jsdom && node upgrade.mjs` → ۵۳۳/۰
