package io.github.mirkanyorulmaz.laufliste;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.ContentResolver;
import android.content.Intent;
import android.net.Uri;
import androidx.activity.result.ActivityResult;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

/** Dateien der App verschicken, speichern und entgegennehmen. Der Inhalt wird erst in der Oberfläche geprüft. */
@CapacitorPlugin(name = "Datei")
public class DateiPlugin extends Plugin {

    private static final String TYPE = "application/json";
    static final int MAX_BYTES = 2_000_000;
    private static final long DAY = 24L * 60 * 60 * 1000;
    private static final String[] WHATSAPP = { "com.whatsapp", "com.whatsapp.w4b" };

    private Uri incoming;

    /** Verschickt den Text als Datei, auf Wunsch gleich mit WhatsApp. Ohne WhatsApp öffnet sich die Auswahl des Handys. */
    @PluginMethod
    public void send(PluginCall call) {
        Uri uri;
        try {
            uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", store(call));
        } catch (IOException | IllegalArgumentException e) {
            call.reject("Die Datei konnte nicht angelegt werden.");
            return;
        }
        Intent intent = new Intent(Intent.ACTION_SEND);
        intent.setType(TYPE);
        intent.putExtra(Intent.EXTRA_STREAM, uri);
        intent.setClipData(ClipData.newRawUri("", uri));
        intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        if (Boolean.TRUE.equals(call.getBoolean("whatsapp", false))) {
            for (String app : WHATSAPP) {
                try {
                    getActivity().startActivity(new Intent(intent).setPackage(app));
                    call.resolve();
                    return;
                } catch (ActivityNotFoundException | SecurityException e) {
                    // nicht installiert, nächste Möglichkeit
                }
            }
        }
        getActivity().startActivity(Intent.createChooser(intent, null));
        call.resolve();
    }

    /** Fragt nach dem Speicherort und schreibt die Datei dorthin. */
    @PluginMethod
    public void save(PluginCall call) {
        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType(TYPE);
        intent.putExtra(Intent.EXTRA_TITLE, safeName(call.getString("name", "")));
        try {
            startActivityForResult(call, intent, "saved");
        } catch (ActivityNotFoundException e) {
            call.reject("Auf diesem Handy lässt sich kein Speicherort wählen.");
        }
    }

    @ActivityCallback
    private void saved(PluginCall call, ActivityResult result) {
        if (call == null) return;
        Uri uri = result.getData() == null ? null : result.getData().getData();
        if (result.getResultCode() != Activity.RESULT_OK || uri == null) {
            call.resolve(new JSObject().put("saved", false));
            return;
        }
        // Der Ort kann in einer Cloud liegen. Eigener Thread, damit die Oberfläche nicht einfriert.
        new Thread(() -> {
            try (OutputStream out = getContext().getContentResolver().openOutputStream(uri, "wt")) {
                out.write(bytesOf(call));
            } catch (IOException | RuntimeException e) {
                call.reject("Die Datei konnte nicht gespeichert werden.");
                return;
            }
            call.resolve(new JSObject().put("saved", true));
        }).start();
    }

    /** Gibt den Inhalt der Datei zurück, mit der die App geöffnet wurde, und vergisst sie danach. */
    @PluginMethod
    public void take(PluginCall call) {
        final Uri uri;
        synchronized (this) {
            uri = incoming;
            incoming = null;
        }
        if (uri == null) {
            call.resolve(new JSObject());
            return;
        }
        // Eigener Thread, damit das Speichern nicht wartet, bis eine Cloud die Datei geladen hat
        new Thread(() -> {
            JSObject answer = new JSObject();
            try {
                answer.put("text", read(uri));
            } catch (IOException | RuntimeException e) {
                answer.put("failed", true);
            }
            call.resolve(answer);
        }).start();
    }

    /** Kommt beim Start und bei laufender App. Gelesen wird erst, wenn die Oberfläche danach fragt. */
    @Override
    protected void handleOnNewIntent(Intent intent) {
        super.handleOnNewIntent(intent);
        // Aus der Übersicht der letzten Apps geöffnet: die Datei von damals nicht noch einmal anbieten
        if ((intent.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0) return;
        Uri uri = null;
        if (Intent.ACTION_VIEW.equals(intent.getAction())) uri = intent.getData();
        else if (Intent.ACTION_SEND.equals(intent.getAction())) uri = streamOf(intent);
        // Nur Freigaben anderer Apps, keine Pfade: sonst ließen sich eigene Dateien der App unterschieben
        if (uri == null || !ContentResolver.SCHEME_CONTENT.equals(uri.getScheme())) return;
        synchronized (this) {
            incoming = uri;
        }
        // Dreht oder erneuert Android das Fenster, soll die Datei nicht wiederkommen
        getActivity().setIntent(new Intent(Intent.ACTION_MAIN));
        notifyListeners("incoming", new JSObject());
    }

    @SuppressWarnings("deprecation")
    private static Uri streamOf(Intent intent) {
        try {
            return intent.getParcelableExtra(Intent.EXTRA_STREAM);
        } catch (RuntimeException e) {
            return null;
        }
    }

    private String read(Uri uri) throws IOException {
        try (InputStream in = getContext().getContentResolver().openInputStream(uri)) {
            return textOf(in);
        }
    }

    static String textOf(InputStream in) throws IOException {
        if (in == null) throw new IOException("leer");
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] buffer = new byte[16384];
        for (int n; (n = in.read(buffer)) > 0; ) {
            out.write(buffer, 0, n);
            if (out.size() > MAX_BYTES) throw new IOException("zu groß");
        }
        return new String(out.toByteArray(), StandardCharsets.UTF_8);
    }

    private File store(PluginCall call) throws IOException {
        File folder = new File(getContext().getCacheDir(), "teilen");
        if (!folder.isDirectory() && !folder.mkdirs()) throw new IOException("kein Ordner");
        // Die letzte Datei könnte WhatsApp noch lesen, ältere werden nicht mehr gebraucht
        File[] old = folder.listFiles();
        if (old != null) for (File f : old) if (f.lastModified() < System.currentTimeMillis() - DAY) f.delete();
        File file = new File(folder, safeName(call.getString("name", "")));
        try (OutputStream out = new FileOutputStream(file)) {
            out.write(bytesOf(call));
        }
        return file;
    }

    private static byte[] bytesOf(PluginCall call) {
        return call.getString("text", "").getBytes(StandardCharsets.UTF_8);
    }

    /** Der Name kommt aus der Oberfläche. Ohne Schrägstriche kann er den Ordner nicht verlassen. */
    static String safeName(String wanted) {
        String name = wanted.replaceAll("[^A-Za-z0-9.-]", "-");
        return name.isEmpty() || name.startsWith(".") ? "Laufliste.json" : name;
    }
}
