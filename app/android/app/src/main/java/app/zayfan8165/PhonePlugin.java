package app.zayfan8165;

import android.content.ClipData;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import android.view.WindowManager;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSArray;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.ArrayList;

/** What a page inside an app cannot do alone: keep files, share them, and keep the screen on. Used by public/js/phone.js. */
@CapacitorPlugin(name = "Phone")
public class PhonePlugin extends Plugin {

    private File folder() {
        File dir = new File(getContext().getCacheDir(), "out");
        dir.mkdirs();
        return dir;
    }

    /** Only the last part of the name counts, so a page can never write outside the folder. */
    private File file(String name) throws IOException {
        String safe = name == null ? "" : new File(name).getName();
        if (safe.isEmpty() || safe.equals(".") || safe.equals("..")) throw new IOException("name");
        return new File(folder(), safe);
    }

    /** Files from the last time have been saved or shared by now. */
    @PluginMethod
    public void clear(PluginCall call) {
        File[] old = folder().listFiles();
        if (old != null) for (File f : old) f.delete();
        call.resolve();
    }

    /** One piece of a file. A recording is too big to pass at once. */
    @PluginMethod
    public void write(PluginCall call) {
        try (OutputStream out = new FileOutputStream(file(call.getString("name")), true)) {
            out.write(Base64.decode(call.getString("data", ""), Base64.DEFAULT));
            call.resolve();
        } catch (IOException | IllegalArgumentException e) {
            call.reject(String.valueOf(e.getMessage()));
        }
    }

    /** Copies a written file to Downloads. Android 9 and older gets the share window. */
    @PluginMethod
    public void save(PluginCall call) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
            share(call);
            return;
        }
        ContentResolver store = getContext().getContentResolver();
        Uri to = null;
        try {
            File from = file(call.getString("name"));
            ContentValues about = new ContentValues();
            about.put(MediaStore.MediaColumns.DISPLAY_NAME, from.getName());
            about.put(MediaStore.MediaColumns.MIME_TYPE, call.getString("type", "application/octet-stream"));
            about.put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS);
            about.put(MediaStore.MediaColumns.IS_PENDING, 1);
            to = store.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, about);
            if (to == null) throw new IOException("downloads");
            try (InputStream in = new FileInputStream(from); OutputStream out = store.openOutputStream(to)) {
                if (out == null) throw new IOException("downloads");
                byte[] part = new byte[1 << 16];
                for (int n; (n = in.read(part)) > 0; ) out.write(part, 0, n);
            }
            ContentValues done = new ContentValues();
            done.put(MediaStore.MediaColumns.IS_PENDING, 0);
            store.update(to, done, null, null);
            from.delete();
            call.resolve();
        } catch (IOException | RuntimeException e) {
            if (to != null) store.delete(to, null, null);
            call.reject(String.valueOf(e.getMessage()));
        }
    }

    /** Opens the share window for written files: { names: [...] } or { name }. */
    @PluginMethod
    public void share(PluginCall call) {
        try {
            ArrayList<Uri> uris = new ArrayList<>();
            JSArray names = call.getArray("names");
            int count = names == null ? 1 : names.length();
            for (int i = 0; i < count; i++) {
                File f = file(names == null ? call.getString("name") : names.getString(i));
                uris.add(FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", f));
            }
            if (uris.isEmpty()) throw new IOException("names");
            Intent send = new Intent(uris.size() == 1 ? Intent.ACTION_SEND : Intent.ACTION_SEND_MULTIPLE);
            send.setType(call.getString("type", "*/*"));
            if (uris.size() == 1) send.putExtra(Intent.EXTRA_STREAM, uris.get(0));
            else send.putParcelableArrayListExtra(Intent.EXTRA_STREAM, uris);
            ClipData clip = ClipData.newRawUri("", uris.get(0));
            for (int i = 1; i < uris.size(); i++) clip.addItem(new ClipData.Item(uris.get(i)));
            send.setClipData(clip);
            send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            getActivity().startActivity(Intent.createChooser(send, null));
            call.resolve();
        } catch (Exception e) {
            call.reject(String.valueOf(e.getMessage()));
        }
    }

    @PluginMethod
    public void awake(PluginCall call) {
        boolean on = Boolean.TRUE.equals(call.getBoolean("on", false));
        getActivity().runOnUiThread(() -> {
            if (on) getActivity().getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            else getActivity().getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            call.resolve();
        });
    }
}
