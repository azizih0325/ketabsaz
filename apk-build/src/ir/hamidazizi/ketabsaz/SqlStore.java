package ir.hamidazizi.ketabsaz;

import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import android.webkit.JavascriptInterface;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;

/**
 * ذخیره ساز SQLite بومی — جایگزین سقف کوچک localStorage برای کتاب های بزرگ.
 * بدون هیچ وابستگی خارجی؛ فقط SQLite خود اندروید.
 * سیاست امنیتی: از JS فقط متدهای از پیش تعریف شده صدا زده می شوند (SQL خام نمی پذیرد).
 */
public class SqlStore {
    private SQLiteDatabase db;

    public SqlStore(Context c) {
        try {
            File f = new File(c.getFilesDir(), "bookmaker.db");
            db = SQLiteDatabase.openOrCreateDatabase(f, null);
            db.execSQL("CREATE TABLE IF NOT EXISTS meta(k TEXT PRIMARY KEY, v TEXT)");
            db.execSQL("CREATE TABLE IF NOT EXISTS projects(name TEXT PRIMARY KEY, json TEXT NOT NULL)");
            db.execSQL("CREATE TABLE IF NOT EXISTS versions(pname TEXT, t INTEGER, j TEXT)");
            db.execSQL("CREATE TABLE IF NOT EXISTS trash(t INTEGER, j TEXT)");
            db.execSQL("CREATE INDEX IF NOT EXISTS vi ON versions(pname)");
        } catch (Throwable t) {
            db = null;
        }
    }

    @JavascriptInterface
    public String ready() {
        try {
            return (db != null && db.isOpen()) ? "1" : "0";
        } catch (Throwable t) {
            return "0";
        }
    }

    @JavascriptInterface
    public boolean mergePut(String json) {
        /* مسیر خام: بدون درخت org.json — مقدارها همان رشته ی اصلی درج می شوند (حافظه چند برابر نمی شود) */
        try {
            JsonSplit.Pair[] ps = JsonSplit.top(json);
            if (ps != null) return upsertRaw(json, ps);
        } catch (Throwable ignore) { }
        try {
            db.beginTransaction();
            JSONObject o = new JSONObject(json);
            JSONArray ks = o.names();
            if (ks != null)
                for (int i = 0; i < ks.length(); i++) {
                    String k = ks.getString(i);
                    db.execSQL("DELETE FROM projects WHERE name=?", new Object[]{k});
                    ContentValues cv = new ContentValues();
                    cv.put("name", k);
                    cv.put("json", o.getJSONObject(k).toString());
                    db.insert("projects", null, cv);
                }
            db.setTransactionSuccessful();
            db.endTransaction();
            return true;
        } catch (Throwable t) {
            try { db.endTransaction(); } catch (Throwable t2) { }
            return false;
        }
    }

    /** درج/به روز رسانی جفت‌های خام (بدون پارس مقدارها) */
    private boolean upsertRaw(CharSequence src, JsonSplit.Pair[] ps) {
        try {
            db.beginTransaction();
            for (JsonSplit.Pair pr : ps) {
                db.execSQL("DELETE FROM projects WHERE name=?", new Object[]{pr.key});
                ContentValues cv = new ContentValues();
                cv.put("name", pr.key);
                cv.put("json", src.subSequence(pr.start, pr.end).toString());
                db.insert("projects", null, cv);
            }
            db.setTransactionSuccessful();
            db.endTransaction();
            return true;
        } catch (Throwable t) {
            try { db.endTransaction(); } catch (Throwable t2) { }
            return false;
        }
    }

    /** حذف جراحی‌وار پروژه‌ها — بدون بازنویسی کل دیتابیس (کتاب‌های حجیم) */
    @JavascriptInterface
    public boolean removeProjects(String namesJson) {
        try {
            JSONArray a = new JSONArray(namesJson);
            db.beginTransaction();
            for (int i = 0; i < a.length(); i++)
                db.execSQL("DELETE FROM projects WHERE name=?", new Object[]{a.getString(i)});
            db.setTransactionSuccessful();
            db.endTransaction();
            return true;
        } catch (Throwable t) {
            try { db.endTransaction(); } catch (Throwable t2) { }
            return false;
        }
    }

    private static final int SQLCH = 400 * 1024;   /* تکه ی خواندن — حداکثر ~۱٫۶MB بایت UTF-8، زیر سقف CursorWindow */

    /**
     * خواندن یک ستون متنی حجیم بدون محدودیت CursorWindow اندروید (~۲MB در هر ردیف).
     * ردیف کتاب‌های بزرگ (صفحات PDF و ...) از پشت Cursor قابل خواندن نیستند؛
     * این‌جا با length + substr تکه تکه (مثل خود SQL) خوانده و یکجا می‌شود.
     * خطا → null (فراخوان باید دیتابیس را «خوانده نشد» بگیرد، نه «خالی»).
     */
    private String readBigText(String table, String kcol, String kval, String col) {
        try {
            Cursor c = db.rawQuery("SELECT length(" + col + ") FROM " + table + " WHERE " + kcol + "=?", new String[]{kval});
            boolean has = c.moveToFirst();
            int len = has ? c.getInt(0) : 0;
            c.close();
            if (!has) return null;
            if (len <= 0) return "";
            StringBuilder sb = new StringBuilder(len);
            for (int off = 1; off <= len; off += SQLCH) {
                c = db.rawQuery("SELECT substr(" + col + ", " + off + ", " + SQLCH + ") FROM " + table + " WHERE " + kcol + "=?", new String[]{kval});
                if (!c.moveToFirst()) { c.close(); return null; }
                String piece = c.getString(0);
                c.close();
                if (piece == null) return null;
                sb.append(piece);
            }
            return sb.toString();
        } catch (Throwable t) {
            return null;
        }
    }

    /** تعداد پروژه های ذخیره‌شده — نگهبان JS برای تفکیک «دیتابیس خالی» از «خوانده نشد» */
    @JavascriptInterface
    public int count() {
        try {
            Cursor c = db.rawQuery("SELECT COUNT(*) FROM projects", null);
            int n = c.moveToFirst() ? c.getInt(0) : 0;
            c.close();
            return n;
        } catch (Throwable t) {
            return -1;
        }
    }

    @JavascriptInterface
    public String getAll() {
        /* دوختن خام سطرها — بدون پارس org.json و بدون سقف ردیف CursorWindow (~۲MB) */
        StringBuilder sb = new StringBuilder();
        sb.append('{');
        try {
            java.util.ArrayList<String> names = new java.util.ArrayList<String>();
            Cursor c = db.rawQuery("SELECT name FROM projects", null);
            while (c.moveToNext()) names.add(c.getString(0));
            c.close();
            boolean first = true;
            for (String nm : names) {
                String js = readBigText("projects", "name", nm, "json");
                if (js == null) return "";            /* خطای خواندن — نگهبان JS فعال می شود */
                if (!first) sb.append(',');
                first = false;
                sb.append('"').append(escJson(nm)).append('"').append(':').append(js);
            }
        } catch (Throwable t) {
            return "";
        }
        sb.append('}');
        return sb.toString();
    }

    /** گریزاندن نام پروژه برای قرارگیری به عنوان کلید JSON */
    private static String escJson(String x) {
        if (x == null) return "";
        StringBuilder sb = new StringBuilder(x.length() + 8);
        for (int i = 0; i < x.length(); i++) {
            char c = x.charAt(i);
            if (c == '"' || c == '\\') sb.append('\\').append(c);
            else if (c == '\n') sb.append("\\n");
            else if (c == '\r') sb.append("\\r");
            else if (c == '\t') sb.append("\\t");
            else if (c < 0x20) sb.append(String.format("\\u%04x", (int) c));
            else sb.append(c);
        }
        return sb.toString();
    }

    @JavascriptInterface
    public boolean putAll(String json) {
        /* مسیر خام: جایگزینی کامل، بدون درخت org.json */
        try {
            JsonSplit.Pair[] ps = JsonSplit.top(json);
            if (ps != null) {
                db.beginTransaction();
                db.execSQL("DELETE FROM projects");
                for (JsonSplit.Pair pr : ps) {
                    ContentValues cv = new ContentValues();
                    cv.put("name", pr.key);
                    cv.put("json", json.substring(pr.start, pr.end));
                    db.insert("projects", null, cv);
                }
                db.setTransactionSuccessful();
                db.endTransaction();
                return true;
            }
        } catch (Throwable t) {
            try { db.endTransaction(); } catch (Throwable t2) { }
            return false;
        }
        try {
            db.beginTransaction();
            db.execSQL("DELETE FROM projects");
            JSONObject o = new JSONObject(json);
            JSONArray ks = o.names();
            if (ks != null)
                for (int i = 0; i < ks.length(); i++) {
                    String k = ks.getString(i);
                    ContentValues cv = new ContentValues();
                    cv.put("name", k);
                    cv.put("json", o.getJSONObject(k).toString());
                    db.insert("projects", null, cv);
                }
            db.setTransactionSuccessful();
            db.endTransaction();
            return true;
        } catch (Throwable t) {
            try { db.endTransaction(); } catch (Throwable t2) { }
            return false;
        }
    }

    @JavascriptInterface
    public String getVersions(String n) {
        JSONArray a = new JSONArray();
        try {
            Cursor c = db.rawQuery("SELECT t, j FROM versions WHERE pname=? ORDER BY rowid", new String[]{n});
            while (c.moveToNext()) {
                JSONObject x = new JSONObject();
                x.put("t", c.getLong(0));
                x.put("j", c.getString(1));
                a.put(x);
            }
            c.close();
        } catch (Throwable t) { }
        return a.toString();
    }

    @JavascriptInterface
    public String listVersions() {
        JSONArray a = new JSONArray();
        try {
            Cursor c = db.rawQuery("SELECT DISTINCT pname FROM versions", null);
            while (c.moveToNext()) a.put(c.getString(0));
            c.close();
        } catch (Throwable t) { }
        return a.toString();
    }

    @JavascriptInterface
    public boolean putVersions(String n, String json) {
        try {
            db.beginTransaction();
            db.execSQL("DELETE FROM versions WHERE pname=?", new Object[]{n});
            JSONArray a = new JSONArray(json);
            for (int i = 0; i < a.length(); i++) {
                ContentValues cv = new ContentValues();
                cv.put("pname", n);
                cv.put("t", a.getJSONObject(i).getLong("t"));
                cv.put("j", a.getJSONObject(i).getString("j"));
                db.insert("versions", null, cv);
            }
            db.setTransactionSuccessful();
            db.endTransaction();
            return true;
        } catch (Throwable t) {
            try { db.endTransaction(); } catch (Throwable t2) { }
            return false;
        }
    }

    @JavascriptInterface
    public boolean putVersionsBulk(String json) {
        try {
            db.beginTransaction();
            db.execSQL("DELETE FROM versions");
            JSONArray a = new JSONArray(json);
            for (int i = 0; i < a.length(); i++) {
                JSONObject e = a.getJSONObject(i);
                String n = e.getString("n");
                JSONArray l = e.getJSONArray("l");
                for (int k = 0; k < l.length(); k++) {
                    ContentValues cv = new ContentValues();
                    cv.put("pname", n);
                    cv.put("t", l.getJSONObject(k).getLong("t"));
                    cv.put("j", l.getJSONObject(k).getString("j"));
                    db.insert("versions", null, cv);
                }
            }
            db.setTransactionSuccessful();
            db.endTransaction();
            return true;
        } catch (Throwable t) {
            try { db.endTransaction(); } catch (Throwable t2) { }
            return false;
        }
    }

    @JavascriptInterface
    public String getTrash() {
        JSONArray a = new JSONArray();
        try {
            Cursor c = db.rawQuery("SELECT t, j FROM trash ORDER BY rowid", null);
            while (c.moveToNext()) {
                JSONObject x = new JSONObject();
                x.put("t", c.getLong(0));
                x.put("j", c.getString(1));
                a.put(x);
            }
            c.close();
        } catch (Throwable t) { }
        return a.toString();
    }

    @JavascriptInterface
    public boolean putTrash(String json) {
        try {
            db.beginTransaction();
            db.execSQL("DELETE FROM trash");
            JSONArray a = new JSONArray(json);
            for (int i = 0; i < a.length(); i++) {
                ContentValues cv = new ContentValues();
                cv.put("t", a.getJSONObject(i).getLong("t"));
                cv.put("j", a.getJSONObject(i).getString("j"));
                db.insert("trash", null, cv);
            }
            db.setTransactionSuccessful();
            db.endTransaction();
            return true;
        } catch (Throwable t) {
            try { db.endTransaction(); } catch (Throwable t2) { }
            return false;
        }
    }

    @JavascriptInterface
    public String getMeta(String k) {
        try {
            Cursor c = db.rawQuery("SELECT v FROM meta WHERE k=?", new String[]{k});
            String v = c.moveToFirst() ? c.getString(0) : "";
            c.close();
            return v;
        } catch (Throwable t) {
            return "";
        }
    }

    @JavascriptInterface
    public boolean putMeta(String k, String v) {
        try {
            ContentValues cv = new ContentValues();
            cv.put("k", k);
            cv.put("v", v);
            db.insertWithOnConflict("meta", null, cv, SQLiteDatabase.CONFLICT_REPLACE);
            return true;
        } catch (Throwable t) {
            return false;
        }
    }

    /* ==================== انتقال تکه‌ای داده‌های بزرگ — بدون سقف حجم ====================
       پل WebView روی رشته‌های خیلی بزرگ (~۵۰MB) خطا می‌دهد؛ داده تکه‌ای می‌آید و این‌جا یک‌جا می‌شود. */
    private final StringBuilder acc = new StringBuilder();
    private String pendingRead = null;
    private boolean putFailed = false;

    @JavascriptInterface
    public void putBegin() { acc.setLength(0); putFailed = false; }

    @JavascriptInterface
    public void putChunk(String s) {
        /* زره: کمبود حافظه این‌جا هرگز نباید برنامه را بکشد — قبلاً Errorِ بی‌پاسخ = خاموشی خاموش برنامه */
        try { if (s != null) acc.append(s); }
        catch (Throwable t) { putFailed = true; acc.setLength(0); }
    }

    @JavascriptInterface
    public boolean putAllEnd() {
        if (putFailed) { acc.setLength(0); return false; }
        try {
            JsonSplit.Pair[] ps = JsonSplit.top(acc);
            if (ps != null) {
                boolean ok = false;
                db.beginTransaction();
                try {
                    db.execSQL("DELETE FROM projects");
                    for (JsonSplit.Pair pr : ps) {
                        ContentValues cv = new ContentValues();
                        cv.put("name", pr.key);
                        cv.put("json", acc.substring(pr.start, pr.end));
                        db.insert("projects", null, cv);
                    }
                    db.setTransactionSuccessful();
                    ok = true;
                } finally {
                    try { db.endTransaction(); } catch (Throwable t2) { }
                }
                acc.setLength(0);
                return ok;
            }
            String js = acc.toString();
            acc.setLength(0);
            return putAll(js);
        } catch (Throwable t) {
            acc.setLength(0);
            return false;
        }
    }

    @JavascriptInterface
    public boolean mergePutEnd() {
        if (putFailed) { acc.setLength(0); return false; }
        try {
            JsonSplit.Pair[] ps = JsonSplit.top(acc);
            if (ps != null) {
                boolean ok = upsertRaw(acc, ps);
                acc.setLength(0);
                return ok;
            }
            String js = acc.toString();
            acc.setLength(0);
            return mergePut(js);
        } catch (Throwable t) {
            acc.setLength(0);
            return false;
        }
    }

    /** آماده‌سازی خواندن کل داده‌ها؛ طول کل رشته را برمی‌گرداند */
    @JavascriptInterface
    public int readBegin() {
        try {
            pendingRead = getAll();
            return pendingRead.length();
        } catch (Throwable t) {
            pendingRead = null;
            return 0;
        }
    }

    @JavascriptInterface
    public String readSlice(int off, int len) {
        try {
            if (pendingRead == null || off < 0 || off >= pendingRead.length()) return "";
            return pendingRead.substring(off, Math.min(pendingRead.length(), off + Math.max(0, len)));
        } catch (Throwable t) {
            return "";
        }
    }

    @JavascriptInterface
    public void readEnd() { pendingRead = null; }
}
