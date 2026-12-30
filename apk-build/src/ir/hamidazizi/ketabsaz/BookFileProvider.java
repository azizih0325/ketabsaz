package ir.hamidazizi.ketabsaz;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;

import java.io.File;

/** ContentProvider سبک برای اشتراک گذاری فایل های خروجی بدون وابستگی به AndroidX */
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

    @Override public boolean onCreate() { return true; }

    @Override
    public ParcelFileDescriptor openFile(Uri uri, String mode) {
        try {
            File f = fileOf(uri);
            return ParcelFileDescriptor.open(f, ParcelFileDescriptor.MODE_READ_ONLY);
        } catch (Exception e) {
            return null;
        }
    }

    @Override
    public Cursor query(Uri uri, String[] proj, String sel, String[] args, String sort) {
        File f = fileOf(uri);
        if (f == null) return null;
        MatrixCursor c = new MatrixCursor(new String[]{OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE});
        c.addRow(new Object[]{f.getName(), f.length()});
        return c;
    }

    @Override public String getType(Uri uri) { return "application/octet-stream"; }
    @Override public Uri insert(Uri uri, ContentValues v) { return null; }
    @Override public int delete(Uri uri, String s, String[] a) { return 0; }
    @Override public int update(Uri uri, ContentValues v, String s, String[] a) { return 0; }
}
