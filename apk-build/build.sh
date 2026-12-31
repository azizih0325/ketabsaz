#!/bin/bash
# ساخت APK بدون Gradle (fallback) — با JDK 17+ و ابزارهای Android SDK 35
# مسیر اصلی بیلد: Gradle (به ریشه ریپو و README مراجعه کنید)
set -e
for j in "$JAVA_HOME" /usr/lib/jvm/jdk-17 /usr/lib/jvm/java-21-openjdk-amd64 /usr/lib/jvm/default-java /usr/lib/jvm/jdk-11; do
  if [ -n "$j" ] && [ -x "$j/bin/javac" ]; then export PATH="$j/bin:$PATH"; break; fi
done
SDK="${SDK:-$HOME/.cache/sdk/sdk/android-13}" # پوشه‌ای شامل aapt2/d8/zipalign/apksigner/android.jar نسخه ۳۵ (با متغیر SDK قابل تغییر است)
# کلید انتشار (در صورت وجود، به جای کلید دیباگ استفاده می شود)
RELEASE_KS="${RELEASE_KS:-$HOME/release-key/hamid-release.jks}"
RELEASE_PASS="${RELEASE_PASS:-}" # گذرواژه کلید انتشار فقط از محیط (env) خوانده می‌شود؛ هرگز در سورس هاردکد نکنید
RELEASE_ALIAS="${RELEASE_ALIAS:-bookmaker}"
AAPT2="$SDK/aapt2"; D8="$SDK/d8"; ZIPALIGN="$SDK/zipalign"; APKSIGNER="$SDK/apksigner"
ANDROID_JAR="$SDK/android.jar"
OUT=build; APP=bookmaker
rm -rf $OUT && mkdir -p $OUT/{compiled,gen,classes,dex}

# محافظ: قالب کامپایل کتاب و کلید امضا باید موجود باشند (بازسازی ۶.۷.۱)
if [ ! -f assets/template/base.apk ] || [ ! -f assets/template/key.p12 ]; then
  echo "✘ خطا: assets/template/base.apk یا key.p12 موجود نیست — بدون این ها کامپایل کتاب داخل برنامه می شکند!"; echo "  کلید در ریپو نیست؛ از Vault تزریق کنید: python3 ../scripts/inject_template_key.py --bundle <bundle.json>"; exit 1
fi

echo "» ۱/۶ کامپایل منابع"
$AAPT2 compile --dir res -o $OUT/compiled/res.zip

echo "» ۲/۶ لینک منابع + assets"
$AAPT2 link -o $OUT/base.apk \
  --manifest AndroidManifest.xml \
  -I "$ANDROID_JAR" \
  -A assets \
  --java $OUT/gen \
  --min-sdk-version 23 --target-sdk-version 35 \
  --version-code 47 --version-name 6.13.1 \
  --auto-add-overlay \
  $OUT/compiled/res.zip

echo "» ۳/۶ کامپایل جاوا"
javac -source 8 -target 8 -nowarn -encoding UTF-8 \
  -bootclasspath "$ANDROID_JAR:$SDK/core-lambda-stubs.jar" -classpath "$ANDROID_JAR:$SDK/core-lambda-stubs.jar" \
  -d $OUT/classes $(find src $OUT/gen -name "*.java")

echo "» ۴/۶ تبدیل به DEX"
$D8 --lib "$ANDROID_JAR" --min-api 23 --output $OUT/dex $(find $OUT/classes -name "*.class")

echo "» ۵/۶ بسته بندی"
cp $OUT/base.apk $OUT/$APP-unsigned.apk
(cd $OUT/dex && zip -q ../$APP-unsigned.apk classes.dex)
$ZIPALIGN -f -p 4 $OUT/$APP-unsigned.apk $OUT/$APP-aligned.apk

echo "» ۶/۶ امضا"
if [ -f "$RELEASE_KS" ]; then
  if [ -z "$RELEASE_PASS" ]; then echo "✘ خطا: متغیر RELEASE_PASS تنظیم نشده است (گذرواژه کلید انتشار فقط از env خوانده می‌شود)"; exit 1; fi
  echo "» امضا با کلید انتشار: $RELEASE_KS"
  KS="$RELEASE_KS"; KSPASS="$RELEASE_PASS"; KSALIAS="$RELEASE_ALIAS"
else
  echo "» کلید انتشار پیدا نشد؛ امضا با کلید محلی"
  if [ ! -f keystore.jks ]; then
    keytool -genkeypair -keystore keystore.jks -alias bookmaker -keyalg RSA -keysize 2048 \
      -validity 10000 -storepass 123456 -keypass 123456 \
      -dname "CN=Hamid Azizi, OU=BookMaker, O=BookMaker, L=Tehran, C=IR"
  fi
  KS="keystore.jks"; KSPASS="123456"; KSALIAS="bookmaker"
fi
$APKSIGNER sign --ks "$KS" --ks-pass "pass:$KSPASS" --key-pass "pass:$KSPASS" --ks-key-alias "$KSALIAS" \
  --v1-signing-enabled true --v2-signing-enabled true --v3-signing-enabled true \
  --out $OUT/$APP-signed.apk $OUT/$APP-aligned.apk
$APKSIGNER verify --print-certs $OUT/$APP-signed.apk | head -4
cp $OUT/$APP-signed.apk "../کتاب-ساز-اندروید.apk"
ls -la "../کتاب-ساز-اندروید.apk"
echo "✔ APK ساخته شد"
