#!/usr/bin/env bash
# ساخت AAB — کتاب ساز اندروید (پس از build.sh) — مسیر اصلی گرفتن AAB، Gradle است: ./gradlew :apk-build:bundleRelease
set -e
SDK="${SDK:-$HOME/.cache/sdk/sdk/android-13}"
AAPT2="$SDK/aapt2"; OUT=build; PR=proto
BT="${BT:-/tmp/bundletool.jar}"
KS="${RELEASE_KS:-$HOME/release-key/hamid-release.jks}"
KSPASS="${KSPASS:-}" # فقط از env خوانده می‌شود
VER="${1:-6.15.0}"

echo "» ۱/۴ لینک منابع با proto-format"
rm -rf $PR/extracted && mkdir -p $PR/extracted
$AAPT2 link -o $PR/base.apk \
  --manifest AndroidManifest.xml -I "$SDK/android.jar" -A assets \
  --java $PR/gen --min-sdk-version 23 --target-sdk-version 35 \
  --version-code 51 --version-name "$VER" --proto-format \
  $OUT/compiled/res.zip

echo "» ۲/۴ ساخت ماژول base"
cd $PR/extracted
unzip -qo ../base.apk
mkdir -p manifest dex
mv AndroidManifest.xml manifest/ 2>/dev/null || true
cp ../../$OUT/dex/classes.dex dex/
cd .. && rm -f base.zip
(cd extracted && zip -qr ../base.zip .)
cd ..

echo "» ۳/۴ build-bundle"
rm -f bookmaker-$VER.aab
java -jar "$BT" build-bundle --modules=$PR/base.zip --output=bookmaker-$VER.aab

echo "» ۴/۴ امضای AAB با کلید انتشار"
if [ -z "$KSPASS" ]; then echo "✘ خطا: متغیر KSPASS تنظیم نشده است"; exit 1; fi
jarsigner -keystore "$KS" -storepass "$KSPASS" bookmaker-$VER.aab bookmaker >/dev/null 2>&1
echo "✔ AAB ساخته شد: bookmaker-$VER.aab"
