package ir.hamidazizi.ketabsaz;

/**
 * تجزیه‌گر سطح‌بالای JSON — فقط کلیدها و «بازهٔ خام» مقدارها را می‌شمارد.
 * دلیل وجودش: پارس کامل JSON کتاب‌های حجیم (ده‌ها مگابایت) با org.json درخت کامل
 * می‌ساخت و چند برابر حافظه می‌گرفت؛ در ذخیره‌سازی تکه‌ای، Error حافظهٔ بی‌پاسخ
 * برنامه را خاموش می‌کرد. این کلاس هیچ درختی نمی‌سازد و مقدار را خام برمی‌گرداند.
 * فقط وابسته به java.* — بدون اندروید؛ روی JVM معمولی هم تست می‌شود.
 */
public final class JsonSplit {
    private JsonSplit() { }

    /** یک جفت سطح‌بالای شیء JSON: کلید + بازهٔ مقدار خام در متن ورودی */
    public static final class Pair {
        public final String key;
        public final int start, end;
        public Pair(String k, int s, int e) { key = k; start = s; end = e; }
    }

    /**
     * اسکن سطح‌بالای یک شیء JSON.
     * ورودی خوانا → آرایهٔ جفت‌ها (شیء خالی → آرایهٔ صفرعضوی).
     * ورودی نامعتبر → null؛ فراخوان باید به مسیر org.json برگردد.
     */
    public static Pair[] top(CharSequence s) {
        if (s == null) return null;
        int n = s.length(), i = skipWs(s, 0);
        if (i >= n || s.charAt(i) != '{') return null;
        i = skipWs(s, i + 1);
        java.util.ArrayList<Pair> out = new java.util.ArrayList<Pair>();
        if (i < n && s.charAt(i) == '}') return out.toArray(new Pair[0]);
        while (true) {
            i = skipWs(s, i);
            if (i >= n || s.charAt(i) != '"') return null;
            int ks = i;
            int ke = scanString(s, i);
            if (ke < 0) return null;
            String key = unescape(s, ks, ke);
            i = skipWs(s, ke);
            if (i >= n || s.charAt(i) != ':') return null;
            i = skipWs(s, i + 1);
            if (i >= n) return null;
            int ve = scanValue(s, i);
            if (ve < 0) return null;
            out.add(new Pair(key, i, ve));
            i = skipWs(s, ve);
            if (i < n && s.charAt(i) == ',') { i++; continue; }
            if (i < n && s.charAt(i) == '}') return out.toArray(new Pair[out.size()]);
            return null;
        }
    }

    private static int skipWs(CharSequence s, int i) {
        int n = s.length();
        while (i < n) {
            char c = s.charAt(i);
            if (c == ' ' || c == '\t' || c == '\n' || c == '\r') i++;
            else break;
        }
        return i;
    }

    /** s[i] باید '"' باشد؛ اندیسِ بعد از رشتهٔ بسته را برمی‌گرداند یا -1 */
    private static int scanString(CharSequence s, int i) {
        int n = s.length();
        i++;
        while (i < n) {
            char c = s.charAt(i);
            if (c == '\\') { i += 2; continue; }
            if (c == '"') return i + 1;
            i++;
        }
        return -1;
    }

    /** پایان مقدار (شیء/آرایه/رشته/عدد/بولی/null) را برمی‌گرداند یا -1 */
    private static int scanValue(CharSequence s, int i) {
        int n = s.length();
        char c = s.charAt(i);
        if (c == '"') return scanString(s, i);
        if (c == ',' || c == '}' || c == ']') return -1;   /* مقدار جا افتاده */
        if (c == '{' || c == '[') {
            int depth = 0;
            while (i < n) {
                char d = s.charAt(i);
                if (d == '"') { int e = scanString(s, i); if (e < 0) return -1; i = e; continue; }
                if (d == '{' || d == '[') depth++;
                else if (d == '}' || d == ']') { depth--; if (depth == 0) return i + 1; }
                i++;
            }
            return -1;
        }
        /* عدد/بولی/null — تا کاما، فاصله یا بستن */
        while (i < n) {
            char d = s.charAt(i);
            if (d == ',' || d == '}' || d == ' ' || d == '\t' || d == '\n' || d == '\r') return i;
            i++;
        }
        return i;
    }

    /** کلید خام بین ks..ke را از حالت escape خارج می‌کند */
    private static String unescape(CharSequence s, int ks, int ke) {
        StringBuilder sb = new StringBuilder();
        int last = ke - 1;                          /* اندیس " پایانی */
        for (int i = ks + 1; i < last; i++) {
            char c = s.charAt(i);
            if (c != '\\') { sb.append(c); continue; }
            i++;
            if (i >= last) break;
            char e = s.charAt(i);
            if (e == 'u' && i + 4 < last) {
                try {
                    sb.append((char) Integer.parseInt(s.subSequence(i + 1, i + 5).toString(), 16));
                    i += 4;
                } catch (Throwable t) { sb.append(e); }
            }
            else if (e == 'n') sb.append('\n');
            else if (e == 't') sb.append('\t');
            else if (e == 'r') sb.append('\r');
            else if (e == 'b') sb.append('\b');
            else if (e == 'f') sb.append('\f');
            else sb.append(e);                      /* \"  \\  \/  و هر چیز دیگر */
        }
        return sb.toString();
    }
}
