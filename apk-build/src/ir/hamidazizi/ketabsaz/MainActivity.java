package ir.hamidazizi.ketabsaz;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ContentValues;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import android.view.KeyEvent;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import android.window.OnBackInvokedCallback;
import android.window.OnBackInvokedDispatcher;
import android.webkit.ConsoleMessage;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;
import android.print.PrintAttributes;
import android.print.PrintDocumentAdapter;
import android.print.PrintManager;
import android.content.Context;

import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;

/**
 * کتاب ساز اندروید — پوسته ی بومی WebView
 * گروه آموزشی لرن نیکو  |  www.learnniko.ir
 */
public class MainActivity extends Activity {

    private WebView web;
    private ValueCallback<Uri[]> filePathCallback;
    private static final int REQ_FILE = 1001;
    private static final int REQ_PERM = 1002;
    private long lastBack = 0;

    @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface"})
    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        setTheme(android.R.style.Theme_Material_Light_NoActionBar);

        /* ثبت آخرین کرش در فایل داخلی (بدون اطلاعات کاربر) برای خطایابی */
        final Thread.UncaughtExceptionHandler prev = Thread.getDefaultUncaughtExceptionHandler();
        Thread.setDefaultUncaughtExceptionHandler((t, e) -> {
            try {
                File f = new File(getFilesDir(), "last-crash.txt");
                FileOutputStream fo = new FileOutputStream(f);
                fo.write((android.util.Log.getStackTraceString(e)).getBytes("UTF-8"));
                fo.close();
            } catch (Exception ignore) { }
            if (prev != null) prev.uncaughtException(t, e);
        });

        setupWeb();
        /* برگشت پیش‌بینی‌شده (اندروید ۱۳ به بالا): در targetSdk 36 رویداد قدیمی KEYCODE_BACK و onBackPressed دیگر صدا زده نمی‌شوند */
        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                    OnBackInvokedDispatcher.PRIORITY_DEFAULT,
                    new OnBackInvokedCallback() {
                        @Override public void onBackInvoked() { handleBack(); }
                    });
        }
        askPermissions();
        web.loadUrl("file:///android_asset/www/index.html");
    }

    /** ساخت و پیکربندی WebView — هم در آغاز و هم پس از کرش رندر دوباره صدا زده می شود */
    @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface"})
    private void setupWeb() {
        Window w = getWindow();
        w.addFlags(WindowManager.LayoutParams.FLAG_DRAWS_SYSTEM_BAR_BACKGROUNDS);
        if (Build.VERSION.SDK_INT >= 21) w.setStatusBarColor(Color.parseColor("#14567f"));

        web = new WebView(this);
        setContentView(web);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setAllowFileAccess(true);
        s.setAllowContentAccess(true);
        s.setLoadWithOverviewMode(true);
        s.setUseWideViewPort(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setJavaScriptCanOpenWindowsAutomatically(true);
        if (Build.VERSION.SDK_INT >= 21) s.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
        /* دیباگ فقط روی نسخه ی دیباگ؛ در نسخه ی منتشر شده خاموش می ماند */
        boolean dbg = (getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0;
        if (dbg && Build.VERSION.SDK_INT >= 19) WebView.setWebContentsDebuggingEnabled(true);
        web.setBackgroundColor(Color.parseColor("#eef3f8"));

        web.addJavascriptInterface(new Bridge(), "AndroidBridge");
        web.addJavascriptInterface(new SqlStore(this), "SqlStore");

        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView v, String url) {
                return external(url);
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                return external(r.getUrl().toString());
            }

            private boolean external(String url) {
                if (url.startsWith("http://") || url.startsWith("https://") || url.startsWith("mailto:")
                        || url.startsWith("tel:")) {
                    try {
                        startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)));
                    } catch (Exception e) { /* ignore */ }
                    return true;
                }
                return false;
            }

            /** بازیابی خودکار پس از کرش فرایند رندر (اندروید ۸+) بدون بسته شدن برنامه */
            @Override
            public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) {
                try { v.destroy(); } catch (Exception ignore) { }
                web = null;
                runOnUiThread(() -> {
                    setupWeb();
                    web.loadUrl("file:///android_asset/www/index.html");
                    toast("یک خطای گرافیکی رخ داد؛ برنامه بازیابی شد");
                });
                return true;
            }
        });

        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
                if (filePathCallback != null) filePathCallback.onReceiveValue(null);
                filePathCallback = cb;
                try {
                    Intent i = p.createIntent();
                    i.addCategory(Intent.CATEGORY_OPENABLE);
                    startActivityForResult(Intent.createChooser(i, "انتخاب فایل"), REQ_FILE);
                    return true;
                } catch (Exception e) {
                    filePathCallback = null;
                    toast("امکان باز کردن فایل منیجر نیست");
                    return false;
                }
            }

            @Override
            public boolean onConsoleMessage(ConsoleMessage m) {
                return true;
            }
        });
    }

    /* ---- چرخه ی حیات: صرفه جویی cpu/باتری در پس زمینه و آزادسازی منابع ---- */
    @Override
    protected void onPause() {
        super.onPause();
        if (web != null) { web.onPause(); web.pauseTimers(); }
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (web != null) { web.onResume(); web.resumeTimers(); }
    }

    @Override
    protected void onDestroy() {
        if (web != null) {
            try { web.destroy(); } catch (Exception ignore) { }
            web = null;
        }
        super.onDestroy();
    }

    private void askPermissions() {
        if (Build.VERSION.SDK_INT >= 23 && Build.VERSION.SDK_INT <= 28) {
            if (checkSelfPermission(Manifest.permission.WRITE_EXTERNAL_STORAGE) != PackageManager.PERMISSION_GRANTED) {
                requestPermissions(new String[]{Manifest.permission.WRITE_EXTERNAL_STORAGE,
                        Manifest.permission.READ_EXTERNAL_STORAGE}, REQ_PERM);
            }
        }
    }

    @Override
    protected void onActivityResult(int req, int res, Intent data) {
        if (req == REQ_FILE) {
            if (filePathCallback == null) return;
            Uri[] out = null;
            if (res == RESULT_OK && data != null) {
                if (data.getDataString() != null) {
                    out = new Uri[]{Uri.parse(data.getDataString())};
                } else if (data.getClipData() != null) {
                    int n = data.getClipData().getItemCount();
                    out = new Uri[n];
                    for (int i = 0; i < n; i++) out[i] = data.getClipData().getItemAt(i).getUri();
                }
            }
            filePathCallback.onReceiveValue(out);
            filePathCallback = null;
        } else {
            super.onActivityResult(req, res, data);
        }
    }

    @Override
    public boolean onKeyDown(int code, KeyEvent e) {
        /* مسیر قدیمی برای اندروید کمتر از ۱۳؛ در ۱۳ به بالا OnBackInvokedCallback جای آن را می‌گیرد */
        if (code == KeyEvent.KEYCODE_BACK) {
            handleBack();
            return true;
        }
        return super.onKeyDown(code, e);
    }

    /** منطق مشترک دکمه ی برگشت: ابتدا لایه‌های وب، سپس تب‌ها، و در پایان تأیید دوضرب برای خروج */
    private void handleBack() {
        if (web == null) { confirmExit(); return; }
        // ابتدا به لایه ی وب اطلاع بده
        web.evaluateJavascript(
            "(function(){try{if(document.querySelector('.mask')){document.querySelectorAll('.mask').forEach(function(m){m.remove()});return 'handled'}"
          + "if(document.getElementById('drawer').classList.contains('open')){app.drawer(false);return 'handled'}"
          + "if(app && app.tab && app.tab()!==0){app.go(0);return 'handled'}}catch(x){}return 'exit'})()",
            value -> {
                if (value != null && value.contains("exit")) confirmExit();
            });
    }

    private void confirmExit() {
        long now = System.currentTimeMillis();
        if (now - lastBack < 2200) {
            finish();
        } else {
            lastBack = now;
            toast("برای خروج دوباره دکمه ی بازگشت را بزنید");
        }
    }

    private void toast(final String m) {
        runOnUiThread(() -> Toast.makeText(MainActivity.this, m, Toast.LENGTH_SHORT).show());
    }

    /* ==================== پل ارتباطی JavaScript ↔ Android ==================== */
    public class Bridge {

        /** ذخیره ی خروجی در پوشه ی Download و بازگرداندن مسیر/URI */
        @JavascriptInterface
        public String saveFile(String name, String base64) {
            try {
                byte[] data = Base64.decode(base64, Base64.DEFAULT);
                String mime = guessMime(name);
                if (Build.VERSION.SDK_INT >= 29) {
                    ContentValues cv = new ContentValues();
                    cv.put(MediaStore.Downloads.DISPLAY_NAME, name);
                    cv.put(MediaStore.Downloads.MIME_TYPE, mime);
                    cv.put(MediaStore.Downloads.IS_PENDING, 1);
                    Uri uri = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, cv);
                    if (uri == null) return "ERR: امکان ساخت فایل نیست";
                    OutputStream os = getContentResolver().openOutputStream(uri);
                    os.write(data);
                    os.close();
                    cv.clear();
                    cv.put(MediaStore.Downloads.IS_PENDING, 0);
                    getContentResolver().update(uri, cv, null, null);
                    toast("ذخیره شد در Download: " + name);
                    return uri.toString();
                } else {
                    File dir = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS);
                    if (!dir.exists()) dir.mkdirs();
                    File f = new File(dir, name);
                    FileOutputStream fos = new FileOutputStream(f);
                    fos.write(data);
                    fos.close();
                    toast("ذخیره شد: " + f.getAbsolutePath());
                    return f.getAbsolutePath();
                }
            } catch (Throwable e) {
                return "ERR: " + e.getMessage();
            }
        }

        /* ==================== انتقال تکه‌ای داده‌های بزرگ — بدون سقف حجم ====================
           JS داده را تکه‌تکه (xferChunk) می‌فرستد و عملیات سنگین این‌جا با کل داده اجرا می‌شود. */
        private final StringBuilder xfer = new StringBuilder();
        private boolean xferFailed = false;

        @JavascriptInterface
        public void xferBegin() { xfer.setLength(0); xferFailed = false; }

        @JavascriptInterface
        public void xferChunk(String s) {
            /* زره: Error حافظه در این نقطه قبلا بدون پاسخ می ماند و برنامه را خاموش می کرد */
            try { if (s != null) xfer.append(s); }
            catch (Throwable t) { xferFailed = true; xfer.setLength(0); }
        }

        /** ذخیره ی فایل از داده ی تکه‌ای شده — بدون محدودیت حجم */
        @JavascriptInterface
        public String saveFileXfer(String name) {
            if (xferFailed) { xfer.setLength(0); return "ERR: کمبود حافظه برای این حجم"; }
            String b64 = xfer.toString();
            xfer.setLength(0);
            return saveFile(name, b64);
        }

        /** کامپایل و امضای APK کتاب از داده ی تکه‌ای شده — بدون محدودیت حجم */
        @JavascriptInterface
        public String buildApkXfer(String title, String iconB64, String fileName, String pkgSuffix, int versionCode) {
            if (xferFailed) { xfer.setLength(0); return "ERR: کمبود حافظه برای این حجم"; }
            String b64 = xfer.toString();
            xfer.setLength(0);
            return buildApk(b64, title, iconB64, fileName, pkgSuffix, versionCode);
        }

        /** چاپ/ذخیره ی PDF از سند چاپی تکه‌ای شده — بدون محدودیت حجم */
        @JavascriptInterface
        public void printHtmlXfer(final String title) {
            if (xferFailed) { xfer.setLength(0); toast("چاپ انجام نشد — کمبود حافظه"); return; }
            String html = xfer.toString();
            xfer.setLength(0);
            printHtml(html, title);
        }

        @JavascriptInterface
        public void shareFile(String path) {
            try {
                Uri uri = toUri(path);
                Intent i = new Intent(Intent.ACTION_SEND);
                i.setType(guessMime(path));
                i.putExtra(Intent.EXTRA_STREAM, uri);
                i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                startActivity(Intent.createChooser(i, "ارسال خروجی کتاب"));
            } catch (Exception e) {
                toast("خطا در اشتراک گذاری: " + e.getMessage());
            }
        }

        @JavascriptInterface
        public void openFile(String path) {
            try {
                Uri uri = toUri(path);
                Intent i = new Intent(Intent.ACTION_VIEW);
                i.setDataAndType(uri, guessMime(path));
                i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
                startActivity(i);
            } catch (Exception e) {
                toast("برنامه ای برای باز کردن این فایل نصب نیست");
            }
        }

        @JavascriptInterface
        public void shareText(String text) {
            Intent i = new Intent(Intent.ACTION_SEND);
            i.setType("text/plain");
            i.putExtra(Intent.EXTRA_TEXT, text);
            startActivity(Intent.createChooser(i, "اشتراک گذاری"));
        }

        @JavascriptInterface
        public void statusBar(final String color) {
            if (Build.VERSION.SDK_INT < 21) return;
            runOnUiThread(() -> {
                try {
                    getWindow().setStatusBarColor(Color.parseColor(color));
                } catch (Exception ignored) { }
            });
        }

        /** کامپایل و امضای APK کتاب — خروجی: JSON */
        @JavascriptInterface
        public String buildApk(String htmlB64, String title, String iconB64, String fileName, String pkgSuffix, int versionCode) {
            try {
                byte[] html = Base64.decode(htmlB64, Base64.DEFAULT);
                byte[] icon = (iconB64 != null && iconB64.length() > 0) ? Base64.decode(iconB64, Base64.DEFAULT) : null;
                int bookVc = versionCode >= 1 ? versionCode : 1;
                File dir = new File(getExternalFilesDir(null), "apk");
                if (!dir.exists()) dir.mkdirs();
                File out = new File(dir, fileName == null || fileName.length() == 0 ? "book.apk" : fileName);
                ApkBuilder.Result r = ApkBuilder.build(
                        getAssets().open("template/base.apk"), html, icon, title,
                        getAssets().open("template/key.p12"), "bookmaker", "bookkey", pkgSuffix, bookVc, out);
                // یک نسخه هم در پوشه ی Download کاربر
                try {
                    byte[] apk = readAll(new java.io.FileInputStream(out));
                    saveToDownloads(out.getName(), apk);
                } catch (Exception ignore) { }
                return "{\"path\":\"" + r.path.replace("\\", "/") + "\",\"pkg\":\"" + r.pkg + "\",\"size\":" + r.size + ",\"versionCode\":" + r.versionCode + "}";
            } catch (Throwable e) {
                return "{\"error\":\"" + String.valueOf(e.getMessage()).replace('"', ' ') + "\"}";
            }
        }

        /** نصب فایل APK ساخته شده */
        @JavascriptInterface
        public void installApk(final String path) {
            runOnUiThread(() -> {
                try {
                    if (Build.VERSION.SDK_INT >= 26 && !getPackageManager().canRequestPackageInstalls()) {
                        Intent perm = new Intent(android.provider.Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                                Uri.parse("package:" + getPackageName()));
                        startActivity(perm);
                        toast("لطفاً اجازه ی نصب برنامه را فعال و دوباره تلاش کنید");
                        return;
                    }
                    Uri uri = toUri(path);
                    Intent i = new Intent(Intent.ACTION_VIEW);
                    i.setDataAndType(uri, "application/vnd.android.package-archive");
                    i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
                    startActivity(i);
                } catch (Exception e) {
                    toast("خطا در نصب: " + e.getMessage());
                }
            });
        }

        @JavascriptInterface
        public void toastMsg(String m) { toast(m); }

        /** چاپ/ذخیره PDF از سند چاپی کتاب — کاملاً آفلاین از طریق Android Print Framework */
        @JavascriptInterface
        public void printHtml(final String html, final String title) {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    try {
                        final WebView pv = new WebView(MainActivity.this);
                        pv.getSettings().setJavaScriptEnabled(false);
                        pv.setWebViewClient(new WebViewClient() {
                            @Override
                            public void onPageFinished(WebView v, String url) {
                                try {
                                    PrintManager pm = (PrintManager) getSystemService(Context.PRINT_SERVICE);
                                    PrintDocumentAdapter ad = v.createPrintDocumentAdapter(title);
                                    PrintAttributes at = new PrintAttributes.Builder()
                                            .setMediaSize(PrintAttributes.MediaSize.ISO_A4)
                                            .setColorMode(PrintAttributes.COLOR_MODE_COLOR)
                                            .build();
                                    pm.print(title, ad, at);
                                } catch (Throwable t) {
                                    Toast.makeText(MainActivity.this, "چاپ باز نشد", Toast.LENGTH_SHORT).show();
                                }
                            }
                        });
                        pv.layout(0, 0, 1190, 1684);
                        pv.loadDataWithBaseURL(null, html, "text/html", "utf-8", null);
                    } catch (Throwable t) {
                        Toast.makeText(MainActivity.this, "چاپ باز نشد", Toast.LENGTH_SHORT).show();
                    }
                }
            });
        }

        @JavascriptInterface
        public String version() { return "6.15.0"; /* یکسان با APP_VER در app.js */ }

        @JavascriptInterface
        public void exitApp() { runOnUiThread(MainActivity.this::finish); }
    }

    private static byte[] readAll(java.io.InputStream in) throws Exception {
        java.io.ByteArrayOutputStream bo = new java.io.ByteArrayOutputStream();
        byte[] b = new byte[16384];
        int n;
        while ((n = in.read(b)) > 0) bo.write(b, 0, n);
        in.close();
        return bo.toByteArray();
    }

    private void saveToDownloads(String name, byte[] data) throws Exception {
        if (Build.VERSION.SDK_INT >= 29) {
            ContentValues cv = new ContentValues();
            cv.put(MediaStore.Downloads.DISPLAY_NAME, name);
            cv.put(MediaStore.Downloads.MIME_TYPE, "application/vnd.android.package-archive");
            Uri uri = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, cv);
            if (uri != null) {
                OutputStream os = getContentResolver().openOutputStream(uri);
                os.write(data);
                os.close();
            }
        } else {
            File dir = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS);
            if (!dir.exists()) dir.mkdirs();
            FileOutputStream fo = new FileOutputStream(new File(dir, name));
            fo.write(data);
            fo.close();
        }
    }

    private Uri toUri(String path) {
        if (path.startsWith("content://")) return Uri.parse(path);
        File f = new File(path);
        if (Build.VERSION.SDK_INT >= 24) {
            return BookFileProvider.uriFor(this, f);
        }
        return Uri.fromFile(f);
    }

    private static String guessMime(String name) {
        String n = name.toLowerCase();
        if (n.endsWith(".zip")) return "application/zip";
        if (n.endsWith(".epub")) return "application/epub+zip";
        if (n.endsWith(".chm")) return "application/vnd.ms-htmlhelp";
        if (n.endsWith(".html") || n.endsWith(".htm")) return "text/html";
        if (n.endsWith(".txt") || n.endsWith(".md")) return "text/plain";
        if (n.endsWith(".json")) return "application/json";
        if (n.endsWith(".apk")) return "application/vnd.android.package-archive";
        if (n.endsWith(".pdf")) return "application/pdf";
        return "*/*";
    }
}
