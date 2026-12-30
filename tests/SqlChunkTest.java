import java.sql.*;

/**
 * تأیید معنای SQL خواندن تکه‌ای (length + substr) — همان الگوریتم readBigText در SqlStore.java
 * روی SQLite واقعی (sqlite-jdbc) با متن‌های حجیم فارسی/ایموجی/base64.
 */
public class SqlChunkTest {
    static int pass = 0, fail = 0;
    static final int SQLCH = 400 * 1024;   /* همان ثابت SqlStore */

    static void ok(boolean c, String name) {
        if (c) { pass++; System.out.println("  ok " + name); }
        else { fail++; System.out.println("  FAIL " + name); }
    }

    /** عین readBigText از SqlStore.java */
    static String readBigText(Connection cn, String table, String kcol, String kval, String col) throws Exception {
        try (PreparedStatement ps = cn.prepareStatement("SELECT length(" + col + ") FROM " + table + " WHERE " + kcol + "=?")) {
            ps.setString(1, kval);
            try (ResultSet rs = ps.executeQuery()) {
                if (!rs.next()) return null;
                int len = rs.getInt(1);
                if (len <= 0) return "";
                StringBuilder sb = new StringBuilder(len);
                for (int off = 1; off <= len; off += SQLCH) {
                    try (PreparedStatement p2 = cn.prepareStatement("SELECT substr(" + col + ", " + off + ", " + SQLCH + ") FROM " + table + " WHERE " + kcol + "=?")) {
                        p2.setString(1, kval);
                        try (ResultSet r2 = p2.executeQuery()) {
                            if (!r2.next()) return null;
                            String piece = r2.getString(1);
                            if (piece == null) return null;
                            sb.append(piece);
                        }
                    }
                }
                return sb.toString();
            }
        }
    }

    public static void main(String[] a) throws Exception {
        Class.forName("org.sqlite.JDBC");
        try (Connection cn = DriverManager.getConnection("jdbc:sqlite::memory:")) {
            try (Statement st = cn.createStatement()) {
                st.executeUpdate("CREATE TABLE projects(name TEXT PRIMARY KEY, json TEXT NOT NULL)");
            }

            /* ۱ — متن حجیم فارسی ~۳٫۵MB (UTF-8 دوبایتی) */
            StringBuilder fa = new StringBuilder();
            String chunkFa = "{\"chapters\":[{\"html\":\"<p>سلام دنیا — کتاب ساز اندروید، فصلِ اول؛ متنِ آزمایشی ۱۲۳۴۵۶۷۸۹۰</p>\"}]}";
            while (fa.length() < 3 * 1024 * 1024) fa.append(chunkFa);
            String faJson = "{\"کتاب من\":" + fa + "}";

            /* ۲ — base64 خالص ~۶MB (تک‌بایتی) — شبیه صفحات PDF */
            StringBuilder b64 = new StringBuilder();
            while (b64.length() < 6 * 1024 * 1024) b64.append("QUJDREVGR0hJSktMTU5PUFFSU1RVVldYWVphYmNkZWZnaGlqa2xtbm9wcXJzdHV2d3h5ejAxMjM0NTY3ODk=");
            String b64Json = "{\"data\":\"" + b64 + "\"}";

            /* ۳ — ایموجی‌دان (۴بایتی/جفت‌دزینه) — مرز تکه‌ها باید جفت‌ها را نشکند یا بشکند و درست ببندد */
            StringBuilder em = new StringBuilder();
            String emoji = "😀🎉📖🚀🌟";
            while (em.length() < 900 * 1024) em.append(emoji);
            String emJson = "{\"emoji\":\"" + em + "\"}";

            /* ۴ — رشته‌های بدجنس با escape */
            String tricky = "{\"k\":\"a\\\"b\\\\c\\nد}،{\"}".replace("\\\"", "\"").replace("\\\\", "\\") + "ط".repeat(500000);

            try (PreparedStatement ins = cn.prepareStatement("INSERT INTO projects(name, json) VALUES(?, ?)")) {
                ins.setString(1, "فارسی"); ins.setString(2, faJson); ins.executeUpdate();
                ins.setString(1, "بی۶۴"); ins.setString(2, b64Json); ins.executeUpdate();
                ins.setString(1, "ایموجی"); ins.setString(2, emJson); ins.executeUpdate();
                ins.setString(1, "بدجنس"); ins.setString(2, tricky); ins.executeUpdate();
                ins.setString(1, "خالی"); ins.setString(2, ""); ins.executeUpdate();
            }

            /* کنترل: خواندن مستقیم (روی دسکتاپ سقف پنجره نیست) */
            String directFa, directB64, directEm, directTr;
            try (Statement st = cn.createStatement()) {
                try (ResultSet rs = st.executeQuery("SELECT json FROM projects WHERE name='فارسی'")) { rs.next(); directFa = rs.getString(1); }
                try (ResultSet rs = st.executeQuery("SELECT json FROM projects WHERE name='بی۶۴'")) { rs.next(); directB64 = rs.getString(1); }
                try (ResultSet rs = st.executeQuery("SELECT json FROM projects WHERE name='ایموجی'")) { rs.next(); directEm = rs.getString(1); }
                try (ResultSet rs = st.executeQuery("SELECT json FROM projects WHERE name='بدجنس'")) { rs.next(); directTr = rs.getString(1); }
            }

            /* خواندن تکه‌ای — باید بایت‌به‌بایت (کاراکتر‌به‌کاراکتر) برابر باشد */
            String chunkedFa = readBigText(cn, "projects", "name", "فارسی", "json");
            String chunkedB64 = readBigText(cn, "projects", "name", "بی۶۴", "json");
            String chunkedEm = readBigText(cn, "projects", "name", "ایموجی", "json");
            String chunkedTr = readBigText(cn, "projects", "name", "بدجنس", "json");
            String empty = readBigText(cn, "projects", "name", "خالی", "json");

            ok(faJson.length() > 3 * 1024 * 1024, "متن فارسی واقعا حجیم است (" + faJson.length() / 1048576 + "MB)");
            ok(directFa.equals(chunkedFa), "فارسی ۳٫۵MB: خواندن تکه‌ای == مستقیم (" + chunkedFa.length() + " کاراکتر)");
            ok(directB64.equals(chunkedB64), "base64 ۶MB: خواندن تکه‌ای == مستقیم (" + chunkedB64.length() + " کاراکتر)");
            ok(directEm.equals(chunkedEm), "ایموجی‌دان: خواندن تکه‌ای == مستقیم (" + chunkedEm.length() + " کاراکتر، مرز جفت‌دزینه‌ها سالم)");
            ok(directTr.equals(chunkedTr), "رشته بدجنس + نیم‌میليون ت: تکه‌ای == مستقیم");
            ok(empty != null && empty.isEmpty(), "ردیف خالی: \"\" (نه null)");
            ok(readBigText(cn, "projects", "name", "نبود", "json") == null, "کلید ناموجود: null");

            /* شمارش */
            try (Statement st = cn.createStatement(); ResultSet rs = st.executeQuery("SELECT COUNT(*) FROM projects")) {
                rs.next();
                ok(rs.getInt(1) == 5, "count() = ۵ ردیف");
            }

            /* جایگزینی (مسیر mergePut): حذف+درج دوباره همان ردیف حجیم */
            try (Statement st = cn.createStatement()) {
                st.executeUpdate("DELETE FROM projects WHERE name='فارسی'");
            }
            try (PreparedStatement ins = cn.prepareStatement("INSERT INTO projects(name, json) VALUES(?, ?)")) {
                ins.setString(1, "فارسی"); ins.setString(2, faJson + "X"); ins.executeUpdate();
            }
            ok((faJson + "X").equals(readBigText(cn, "projects", "name", "فارسی", "json")), "بازنویسی حجیم (mergePut) و بازخوانی تکه‌ای سالم");
        }
        System.out.println(fail == 0 ? ("ALL " + pass + " PASS") : (fail + " FAILED of " + (pass + fail)));
        System.exit(fail == 0 ? 0 : 1);
    }
}
