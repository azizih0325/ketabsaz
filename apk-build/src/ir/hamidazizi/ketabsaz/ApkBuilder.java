package ir.hamidazizi.ketabsaz;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.math.BigInteger;
import java.security.KeyStore;
import java.security.MessageDigest;
import java.security.PrivateKey;
import java.security.Signature;
import java.security.cert.X509Certificate;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.zip.CRC32;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;
import java.util.zip.ZipOutputStream;

/**
 * کامپایلر APK درون برنامه ای.
 * قالب APK از پیش کامپایل شده را برمی دارد، محتوای کتاب / آیکون / نام بسته / عنوان را
 * داخل آن تزریق می کند و خروجی را با امضای دیجیتال (JAR Signing v1) امضا می نماید؛
 * نتیجه یک فایل APK کاملاً نصب شدنی است.
 *
 * کتاب ساز اندروید — حمید عزیزی
 */
public class ApkBuilder {

    /** جانگهدارهای داخل قالب (طول ثابت — جایگزینی بایت به بایت) */
    private static final String PKG_PLACEHOLDER = "ir.learnniko.bkXXXXXXXX";
    private static final String LBL_PLACEHOLDER = "کتابXXXXXXXXXXXXXXXXXXXX"; // ۲۴ کاراکتر

    public static class Result {
        public String path;
        public long size;
        public String pkg;
        public int versionCode;
    }

    /**
     * @param templateApk  ورودی قالب (assets/template/base.apk)
     * @param bookHtml     کل کتاب به صورت یک فایل HTML
     * @param iconPng      آیکون دلخواه (می تواند null باشد)
     * @param title        عنوان کتاب (برچسب برنامه)
     * @param keystore     فایل PKCS#12 کلید امضا
     * @param ksPass       رمز فایل کلید
     * @param alias        نام مستعار کلید
     * @param pkgSuffix    پسوند ثابت ۸ حرفی پکیج کتاب (از پروژه؛ ثابت می‌ماند تا آپدیت ممکن شود)
     * @param bookVersionCode کد نسخه ی کتاب خروجی (برای هر آپدیت بزرگ‌تر از قبلی)
     * @param out          فایل خروجی APK
     */
    public static Result build(InputStream templateApk, byte[] bookHtml, byte[] iconPng, String title,
                               InputStream keystore, String ksPass, String alias, String pkgSuffix, int bookVersionCode, File out) throws Exception {

        if (pkgSuffix == null || !pkgSuffix.matches("[0-9a-f]{8}")) pkgSuffix = hash8(title == null ? "book" : title);
        int newVersionCode = bookVersionCode >= 1 ? bookVersionCode : 1;
        String newPkg = "ir.learnniko.bk" + pkgSuffix;
        String newLabel = pad(title, LBL_PLACEHOLDER.length());

        /* ۱) خواندن قالب و تزریق محتوا */
        Map<String, byte[]> files = new LinkedHashMap<String, byte[]>();
        ZipInputStream zin = new ZipInputStream(templateApk);
        ZipEntry e;
        byte[] buf = new byte[16384];
        while ((e = zin.getNextEntry()) != null) {
            if (e.isDirectory()) continue;
            String name = e.getName();
            if (name.startsWith("META-INF/")) continue;              // امضای قبلی حذف می شود
            ByteArrayOutputStream bo = new ByteArrayOutputStream();
            int n;
            while ((n = zin.read(buf)) > 0) bo.write(buf, 0, n);
            byte[] data = bo.toByteArray();

            if (name.equals("AndroidManifest.xml")) {
                data = replaceUtf16(data, PKG_PLACEHOLDER, newPkg);
                data = replaceUtf16(data, LBL_PLACEHOLDER, newLabel);
                patchVersionCode(data, newVersionCode);
            } else if (name.equals("assets/book.html")) {
                data = bookHtml;
            } else if (iconPng != null && name.startsWith("res/mipmap") && name.endsWith("ic_launcher.png")) {
                data = iconPng;
            }
            files.put(name, data);
        }
        zin.close();
        if (!files.containsKey("assets/book.html")) files.put("assets/book.html", bookHtml);

        /* ۲) ساخت MANIFEST.MF */
        StringBuilder mf = new StringBuilder();
        mf.append("Manifest-Version: 1.0\r\nCreated-By: BookMaker 5.0 (Hamid Azizi)\r\n\r\n");
        Map<String, String> sectionDigests = new LinkedHashMap<String, String>();
        List<String> names = new ArrayList<String>(files.keySet());
        for (String name : names) {
            String section = "Name: " + name + "\r\nSHA-256-Digest: " + b64(sha256(files.get(name))) + "\r\n\r\n";
            String wrapped = wrap(section);
            mf.append(wrapped);
            sectionDigests.put(name, b64(sha256(wrapped.getBytes("UTF-8"))));
        }
        byte[] manifestBytes = mf.toString().getBytes("UTF-8");

        /* ۳) ساخت CERT.SF */
        StringBuilder sf = new StringBuilder();
        sf.append("Signature-Version: 1.0\r\nCreated-By: BookMaker 5.0 (Hamid Azizi)\r\n");
        sf.append("SHA-256-Digest-Manifest: ").append(b64(sha256(manifestBytes))).append("\r\n");
        sf.append("SHA-256-Digest-Manifest-Main-Attributes: ")
          .append(b64(sha256(mainAttributes(manifestBytes)))).append("\r\n\r\n");
        for (String name : names) {
            sf.append(wrap("Name: " + name + "\r\nSHA-256-Digest: " + sectionDigests.get(name) + "\r\n\r\n"));
        }
        byte[] sfBytes = sf.toString().getBytes("UTF-8");

        /* ۴) امضای دیجیتال (PKCS#7) */
        KeyStore ks = KeyStore.getInstance("PKCS12");
        ks.load(keystore, ksPass.toCharArray());
        PrivateKey key = (PrivateKey) ks.getKey(alias, ksPass.toCharArray());
        X509Certificate cert = (X509Certificate) ks.getCertificate(alias);
        Signature sig = Signature.getInstance("SHA256withRSA");
        sig.initSign(key);
        sig.update(sfBytes);
        byte[] signature = sig.sign();
        byte[] pkcs7 = pkcs7(cert, signature);

        /* ۵) نوشتن APK نهایی */
        OutputStream fos = new FileOutputStream(out);
        ZipOutputStream zos = new ZipOutputStream(fos);
        zos.setLevel(6);
        putEntry(zos, "META-INF/MANIFEST.MF", manifestBytes, false);
        putEntry(zos, "META-INF/CERT.SF", sfBytes, false);
        putEntry(zos, "META-INF/CERT.RSA", pkcs7, false);
        for (String name : names) {
            // resources.arsc باید بدون فشرده سازی ذخیره شود
            boolean stored = name.equals("resources.arsc");
            putEntry(zos, name, files.get(name), stored);
        }
        zos.finish();
        zos.close();
        fos.close();

        Result r = new Result();
        r.path = out.getAbsolutePath();
        r.size = out.length();
        r.pkg = newPkg;
        r.versionCode = newVersionCode;
        return r;
    }

    /* ================= کمکی ها ================= */

    private static void putEntry(ZipOutputStream zos, String name, byte[] data, boolean stored) throws Exception {
        ZipEntry z = new ZipEntry(name);
        if (stored) {
            z.setMethod(ZipEntry.STORED);
            z.setSize(data.length);
            z.setCompressedSize(data.length);
            CRC32 c = new CRC32();
            c.update(data);
            z.setCrc(c.getValue());
        } else {
            z.setMethod(ZipEntry.DEFLATED);
        }
        z.setTime(1000000000000L);
        zos.putNextEntry(z);
        zos.write(data);
        zos.closeEntry();
    }

    /** بخش سرآیند MANIFEST.MF (تا اولین خط خالی) */
    private static byte[] mainAttributes(byte[] manifest) throws Exception {
        String s = new String(manifest, "UTF-8");
        int i = s.indexOf("\r\n\r\n");
        return s.substring(0, i + 4).getBytes("UTF-8");
    }

    /** شکستن خطوط طبق استاندارد JAR (حداکثر ۷۲ بایت) */
    private static String wrap(String section) throws Exception {
        StringBuilder out = new StringBuilder();
        for (String line : section.split("\r\n", -1)) {
            if (line.length() == 0) { out.append("\r\n"); continue; }
            byte[] b = line.getBytes("UTF-8");
            if (b.length <= 72) { out.append(line).append("\r\n"); continue; }
            int pos = 0;
            boolean first = true;
            while (pos < b.length) {
                int len = Math.min(first ? 72 : 71, b.length - pos);
                // مرز کاراکتر UTF-8 را نشکن
                while (len > 1 && (b[pos + len] & 0xC0) == 0x80 && pos + len < b.length) len--;
                out.append(first ? "" : " ").append(new String(b, pos, len, "UTF-8")).append("\r\n");
                pos += len;
                first = false;
            }
        }
        // حذف \r\n اضافی انتهایی که split ایجاد می کند
        if (out.length() >= 2 && section.endsWith("\r\n")) out.setLength(out.length() - 2);
        return out.toString();
    }

    private static byte[] sha256(byte[] d) throws Exception {
        return MessageDigest.getInstance("SHA-256").digest(d);
    }

    /** یکسان با apkbuilder.js: FNV-1a سی‌ودوبیتی (سرریز int در جاوا = Math.imul در JS) */
    private static String hash8(String s) {
        int h = 0x811c9dc5;
        for (int i = 0; i < s.length(); i++) { h ^= s.charAt(i); h *= 16777619; }
        String x = Integer.toHexString(h);
        while (x.length() < 8) x = "0" + x;
        return x.substring(0, 8);
    }

    private static String pad(String s, int len) {
        if (s == null) s = "کتاب";
        s = s.replaceAll("\\s+", " ").trim(); /* یکسان با apkbuilder.js */
        if (s.length() > len) s = s.substring(0, len);
        StringBuilder b = new StringBuilder(s);
        while (b.length() < len) b.append(' ');
        return b.toString();
    }


    /* ---------- پچ versionCode در AndroidManifest باینری ---------- */

    private static int u16le(byte[] d, int o) {
        return (d[o] & 0xFF) | ((d[o + 1] & 0xFF) << 8);
    }

    private static long u32le(byte[] d, int o) {
        return (d[o] & 0xFFL) | ((d[o + 1] & 0xFFL) << 8) | ((d[o + 2] & 0xFFL) << 16) | ((d[o + 3] & 0xFFL) << 24);
    }

    private static int[] utf8Var(byte[] d, int p) {
        if ((d[p] & 0x80) != 0) return new int[]{((d[p] & 0x7F) << 8) | (d[p + 1] & 0xFF), p + 2};
        return new int[]{d[p] & 0xFF, p + 1};
    }

    private static void patchVersionCode(byte[] data, int vc) throws Exception {
        int vcIdx = -1;
        List<String> strings = new ArrayList<String>();
        int off = 8;
        while (off + 8 <= data.length) {
            int type = u16le(data, off);
            long sizeL = u32le(data, off + 4);
            if (sizeL < 8 || off + sizeL > data.length) break;
            int size = (int) sizeL;
            if (type == 0x0001) {
                long countL = u32le(data, off + 8);
                long flags = u32le(data, off + 16);
                long stringsStart = u32le(data, off + 20);
                boolean utf8 = (flags & 0x100) != 0;
                int sbase = off + (int) stringsStart;
                for (int i = 0; i < countL; i++) {
                    int p = sbase + (int) u32le(data, off + 28 + i * 4);
                    String str;
                    if (utf8) {
                        int[] r = utf8Var(data, utf8Var(data, p)[1]);
                        str = new String(data, r[1], r[0], "UTF-8");
                    } else {
                        int len = u16le(data, p); p += 2;
                        if ((len & 0x8000) != 0) { len = ((len & 0x7FFF) << 16) | u16le(data, p); p += 2; }
                        str = new String(data, p, len * 2, "UTF-16LE");
                    }
                    strings.add(str);
                    if ("versionCode".equals(str)) vcIdx = i;
                }
            } else if (type == 0x0102 && vcIdx > -1) {
                long nameIdxL = u32le(data, off + 20);
                String elName = nameIdxL < strings.size() ? strings.get((int) nameIdxL) : "";
                if ("manifest".equals(elName)) {
                    int attrStart = u16le(data, off + 24), attrSize = u16le(data, off + 26), attrCount = u16le(data, off + 28);
                    int aBase = off + 16 + attrStart;
                    for (int a = 0; a < attrCount; a++) {
                        int ao = aBase + a * attrSize;
                        if (ao + 20 > data.length) break;
                        if (u32le(data, ao + 4) == vcIdx) {
                            int vo = ao + 16;
                            data[vo] = (byte) vc;
                            data[vo + 1] = (byte) (vc >> 8);
                            data[vo + 2] = (byte) (vc >> 16);
                            data[vo + 3] = (byte) (vc >> 24);
                            return;
                        }
                    }
                }
            }
            off += size;
        }
        throw new Exception("قالب APK از تنظیم نسخه کتاب پشتیبانی نمی‌کند");
    }

    /** جایگزینی رشته ی UTF-16LE با طول یکسان داخل AndroidManifest باینری */
    private static byte[] replaceUtf16(byte[] data, String from, String to) throws Exception {
        byte[] f = from.getBytes("UTF-16LE");
        byte[] t = to.getBytes("UTF-16LE");
        if (f.length != t.length) throw new Exception("طول جانگهدار برابر نیست: " + from);
        outer:
        for (int i = 0; i + f.length <= data.length; i++) {
            for (int j = 0; j < f.length; j++) if (data[i + j] != f[j]) continue outer;
            System.arraycopy(t, 0, data, i, t.length);
            i += f.length - 1;
        }
        return data;
    }

    /* ---------- Base64 (بدون وابستگی به API 26) ---------- */
    private static final char[] B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/".toCharArray();

    private static String b64(byte[] d) {
        StringBuilder s = new StringBuilder();
        for (int i = 0; i < d.length; i += 3) {
            int b = (d[i] & 0xFF) << 16;
            if (i + 1 < d.length) b |= (d[i + 1] & 0xFF) << 8;
            if (i + 2 < d.length) b |= (d[i + 2] & 0xFF);
            s.append(B64[(b >> 18) & 63]).append(B64[(b >> 12) & 63]);
            s.append(i + 1 < d.length ? B64[(b >> 6) & 63] : '=');
            s.append(i + 2 < d.length ? B64[b & 63] : '=');
        }
        return s.toString();
    }

    /* ---------- ساخت ساختار DER برای PKCS#7 ---------- */
    private static byte[] der(int tag, byte[] content) {
        ByteArrayOutputStream o = new ByteArrayOutputStream();
        o.write(tag);
        int len = content.length;
        if (len < 128) o.write(len);
        else {
            int n = len < 256 ? 1 : len < 65536 ? 2 : len < 16777216 ? 3 : 4;
            o.write(0x80 | n);
            for (int i = n - 1; i >= 0; i--) o.write((len >> (8 * i)) & 0xFF);
        }
        o.write(content, 0, content.length);
        return o.toByteArray();
    }

    private static byte[] cat(byte[]... parts) {
        ByteArrayOutputStream o = new ByteArrayOutputStream();
        for (byte[] p : parts) o.write(p, 0, p.length);
        return o.toByteArray();
    }

    private static byte[] oid(int[] parts) {
        ByteArrayOutputStream o = new ByteArrayOutputStream();
        o.write(parts[0] * 40 + parts[1]);
        for (int i = 2; i < parts.length; i++) {
            int v = parts[i];
            byte[] tmp = new byte[5];
            int k = 0;
            do { tmp[k++] = (byte) (v & 0x7F); v >>= 7; } while (v > 0);
            for (int j = k - 1; j >= 0; j--) o.write(tmp[j] | (j > 0 ? 0x80 : 0));
        }
        return der(0x06, o.toByteArray());
    }

    private static final int[] OID_SHA256 = {2, 16, 840, 1, 101, 3, 4, 2, 1};
    private static final int[] OID_RSA = {1, 2, 840, 113549, 1, 1, 1};
    private static final int[] OID_DATA = {1, 2, 840, 113549, 1, 7, 1};
    private static final int[] OID_SIGNED = {1, 2, 840, 113549, 1, 7, 2};

    private static byte[] algId(int[] o) {
        return der(0x30, cat(oid(o), new byte[]{0x05, 0x00}));
    }

    private static byte[] integer(BigInteger v) {
        return der(0x02, v.toByteArray());
    }

    private static byte[] pkcs7(X509Certificate cert, byte[] signature) throws Exception {
        byte[] certDer = cert.getEncoded();
        byte[] issuer = cert.getIssuerX500Principal().getEncoded();
        byte[] serial = integer(cert.getSerialNumber());

        byte[] signerInfo = der(0x30, cat(
                integer(BigInteger.ONE),
                der(0x30, cat(issuer, serial)),
                algId(OID_SHA256),
                algId(OID_RSA),
                der(0x04, signature)));

        byte[] signedData = der(0x30, cat(
                integer(BigInteger.ONE),
                der(0x31, algId(OID_SHA256)),
                der(0x30, oid(OID_DATA)),
                der(0xA0, certDer),
                der(0x31, signerInfo)));

        return der(0x30, cat(oid(OID_SIGNED), der(0xA0, signedData)));
    }
}
