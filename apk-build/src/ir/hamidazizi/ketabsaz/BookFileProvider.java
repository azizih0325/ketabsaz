package ir.hamidazizi.ketabsaz;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.Environment;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;

import java.io.File;
import java.io.FileNotFoundException;
import java.util.ArrayList;
import java.util.List;

/** ContentProvider سبک برای اشتراک گذاری فایل های خروجی بدون وابستگی به AndroidX.
 *  از نسخه ۶.۱۳.۰ فقط فایل‌های داخل مسیرهای مجاز برنامه (داخلی، خروجی خارجی برنامه،
 *  کش و پوشه عمومی Download) قابل خواندن‌اند؛ مسیر دلخواه بیرون از این‌ها رد می‌شود. */
public class BookFileProvider extends ContentProvider {

    public static final String AUTH = "ir.hamidazizi.ketabsaz.fileprovider";

    public static Uri uriFor(Context ctx, File f) {
        return Uri.parse("content://" + AUTH + "/dl/" + Uri.encode(f.getAbsolutePath()));
    }

    private File fileOf(Uri uri) {
        String p = uri.getPath();
        if (p == null) return null;
        if (p.startsWith("/dl/")) p = p.substring(4);
        return new File(Uri.decode(p));
    }

    /** پوشه‌های مجاز: فقط خروجی‌های خود برنامه و Download عمومی */
    private List<File> allowedRoots() {
        List<File> roots = new ArrayList<File>();
        Context c = getContext();
        if (c != null) {
            if (c.getFilesDir() != null) roots.add(c.getFilesDir());
            if (c.getCacheDir() != null) roots.add(c.getCacheDir());
            try {
                File ext = c.getExternalFilesDir(null);
                if (ext != null) roots.add(ext);
            } catch (Exception ignore) { }
        }
        try {
            roots.add(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS));
        } catch (Exception ignore) { }
        return roots;
    }

    private boolean isAllowed(File f) {
        if (f == null) return false;
        try {
            String path = f.getCanonicalPath();
            for (File root : allowedRoots()) {
                String rp = root.getCanonicalPath();
                if (path.equals(rp) || path.startsWith(rp + File.separator)) return true;
            }
        } catch (Exception e) {
            return false;
        }
        return false;
    }

    @Override public boolean onCreate() { return true; }

    @Override
    public ParcelFileDescriptor openFile(Uri uri, String mode) {
        try {
            File f = fileOf(uri);
            if (!isAllowed(f)) throw new FileNotFoundException("مسیر خارج از پوشه‌های مجاز برنامه است");
            return ParcelFileDescriptor.open(f, ParcelFileDescriptor.MODE_READ_ONLY);
        } catch (Exception e) {
            return null;
        }
    }

    @Override
    public Cursor query(Uri uri, String[] proj, String sel, String[] args, String sort) {
        File f = fileOf(uri);
        if (!isAllowed(f)) return null;
        MatrixCursor c = new MatrixCursor(new String[]{OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE});
        c.addRow(new Object[]{f.getName(), f.length()});
        return c;
    }

    @Override public String getType(Uri uri) { return "application/octet-stream"; }
    @Override public Uri insert(Uri uri, ContentValues v) { return null; }
    @Override public int delete(Uri uri, String s, String[] a) { return 0; }
    @Override public int update(Uri uri, ContentValues v, String s, String[] a) { return 0; }
}
