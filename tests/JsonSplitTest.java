import ir.hamidazizi.ketabsaz.JsonSplit;

public class JsonSplitTest {
    static int pass = 0, fail = 0;

    static void ok(boolean cond, String name) {
        if (cond) { pass++; System.out.println("  ok " + name); }
        else { fail++; System.out.println("  FAIL " + name); }
    }

    static JsonSplit.Pair[] p(CharSequence json) { return JsonSplit.top(json); }

    public static void main(String[] args) {
        /* ۱ — شیء خالی */
        ok(p("{}").length == 0, "empty object");
        ok(p("  { }  ").length == 0, "empty object + ws");

        /* ۲ — یک کلید ساده */
        JsonSplit.Pair[] a = p("{\"کتاب\":{\"name\":\"x\"}}");
        ok(a != null && a.length == 1, "single key len");
        ok(a[0].key.equals("کتاب"), "unicode key");
        ok("{\"کتاب\":{\"name\":\"x\"}}".substring(a[0].start, a[0].end).equals("{\"name\":\"x\"}"), "raw value span");

        /* ۳ — چند کلید؛ مقدار رشته‌ای/عددی/بولی/null */
        String j3 = "{\"a\":\"s\",\"b\":123,\"c\":true,\"d\":null}";
        JsonSplit.Pair[] b = p(j3);
        ok(b != null && b.length == 4, "four scalars");
        ok(j3.substring(b[1].start, b[1].end).equals("123"), "number raw");
        ok(j3.substring(b[2].start, b[2].end).equals("true"), "true raw");
        ok(j3.substring(b[3].start, b[3].end).equals("null"), "null raw");

        /* ۴ — رشته‌های بدجنس: آکولاد/کاما/کوتیشن/اسکیپ داخل مقدار و کلید */
        String j4 = "{\"k\\\"ey\":{\"x\":\"a}b{c,d\\\\e\\\"f\"},\"z\":[1,2,{\"}\":\"{\"}]}";
        JsonSplit.Pair[] c = p(j4);
        ok(c != null && c.length == 2, "brace/quote/escape survival");
        ok(c[0].key.equals("k\"ey"), "escaped key unescape");
        ok(j4.substring(c[1].start, c[1].end).equals("[1,2,{\"}\":\"{\"}]"), "array with nested braces");

        /* ۵ — HTML حقیقی مثل پروژه‌های کتاب‌ساز (کوتیشن‌های داخلی) */
        String j5 = "{\"کتاب من\":{\"chapters\":[{\"html\":\"<p class=\\\"a\\\">سلام { دنیا } , پایان</p>\"}]}}";
        JsonSplit.Pair[] d = p(j5);
        ok(d != null && d.length == 1 && d[0].key.equals("کتاب من"), "realistic project");
        String val5 = j5.substring(d[0].start, d[0].end);
        ok(val5.startsWith("{\"chapters\":[{\"html\":\"<p class=\\\"a\\\">") && val5.endsWith("}]}"), "html value raw span");

        /* ۶ — ورودی خراب → null (fallback به org.json) */
        ok(p("") == null, "empty string invalid");
        ok(p("null") == null, "null literal invalid");
        ok(p("[1,2]") == null, "array top-level invalid");
        ok(p("{\"a\":}") == null, "missing value invalid");
        ok(p("{\"a\" 1}") == null, "missing colon invalid");
        ok(p("{\"a\":1,,\"b\":2}") == null, "double comma invalid");
        ok(p("{\"a\":1") == null, "unterminated invalid");
        ok(p("hello") == null, "garbage invalid");

        /* ۷ — مقادیر عددی منفی/اعشاری/نماد علمی */
        String j7 = "{\"x\":-12.5e3,\"y\":+0.5}";
        JsonSplit.Pair[] e = p(j7);
        ok(e != null && j7.substring(e[0].start, e[0].end).equals("-12.5e3"), "negative float");

        /* ۸ — کلید با \\uXXXX */
        JsonSplit.Pair[] f = p("{\"\\u06a9\\u062a\\u0627\\u0628\":1}");
        ok(f != null && f[0].key.equals("کتاب"), "unicode-escape key");

        /* ۹ — StringBuilder هم مثل String کار می‌کند (مسیر putAllEnd بدون toString) */
        JsonSplit.Pair[] g = p(new StringBuilder("{\"sb\":{\"deep\":{\"x\":[\"]\\\"\"]}}}"));
        ok(g != null && g.length == 1 && g[0].key.equals("sb"), "CharSequence/StringBuilder input");

        /* ۱۰ — فاصله‌ها بین اجزا */
        JsonSplit.Pair[] h = p("{ \"a\" : { \"b\" : 1 } , \"c\" : 2 }");
        ok(h != null && h.length == 2 && h[1].key.equals("c"), "ws everywhere");

        System.out.println(fail == 0 ? ("ALL " + pass + " PASS") : (fail + " FAILED of " + (pass + fail)));
        System.exit(fail == 0 ? 0 : 1);
    }
}
