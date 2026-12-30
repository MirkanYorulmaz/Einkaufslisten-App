package io.github.mirkanyorulmaz.laufliste;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNotEquals;
import static org.junit.Assert.assertTrue;

import android.app.Activity;
import android.app.Instrumentation;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.Typeface;
import android.net.Uri;
import android.util.Base64;
import androidx.core.content.FileProvider;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.function.Function;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;
import org.junit.After;
import org.junit.Test;
import org.junit.runner.RunWith;

/** Die eigenen Android-Bausteine aus native/, aufgerufen über die App: Dateien, Kassenbon und Rezeptseiten */
@RunWith(AndroidJUnit4.class)
public class BausteineTest extends Geraet {

    private static final String GIFT = "Einkaufsliste aus der App Laufliste\n2 Käse\n\nLL2:" + Base64.encodeToString("[\"L\",[],[[\"Käse\",\"kaese\",\"\",2,\"\"]]]".getBytes(StandardCharsets.UTF_8), Base64.NO_WRAP) + ".";

    private Instrumentation.ActivityMonitor watcher;

    @After
    public void nichtMehrAbfangen() {
        if (watcher != null) device.removeMonitor(watcher);
        watcher = null;
    }

    /** Fängt Fenster anderer Apps ab. null heißt: nicht abfangen, Android entscheidet. */
    private List<Intent> intercept(Function<Intent, Instrumentation.ActivityResult> answer) {
        List<Intent> seen = new CopyOnWriteArrayList<>();
        watcher = new Instrumentation.ActivityMonitor() {
            @Override
            public Instrumentation.ActivityResult onStartActivity(Intent intent) {
                seen.add(intent);
                return answer.apply(intent);
            }
        };
        device.addMonitor(watcher);
        return seen;
    }

    private File file(String name, byte[] content) throws IOException {
        File file = new File(context.getCacheDir(), name);
        Files.write(file.toPath(), content);
        return file;
    }

    private Uri share(File file) {
        return FileProvider.getUriForFile(context, context.getPackageName() + ".fileprovider", file);
    }

    private Intent opened(Uri uri) {
        return new Intent(Intent.ACTION_VIEW).setDataAndType(uri, "application/json").addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
    }

    private String textAt(Uri uri) throws IOException {
        try (InputStream in = context.getContentResolver().openInputStream(uri)) {
            return DateiPlugin.textOf(in);
        }
    }

    // ---------- Datei ----------
    @Test
    public void angetippteDateiStartetDieAppUndWirdImportiert() throws IOException {
        start(opened(share(file("geschenk.json", GIFT.getBytes(StandardCharsets.UTF_8)))));
        waitFor("document.querySelector('#sheet').innerText.includes('Käse')");
        tap("[data-do=gift-run]");
        waitFor("document.querySelector('.items b').textContent === 'Käse' && document.querySelector('.items .qty span').textContent === '2'");
    }

    @Test
    public void dateiBeiLaufenderAppUndNurEinmal() throws IOException, JSONException {
        start();
        Intent intent = opened(share(file("geschenk.json", GIFT.getBytes(StandardCharsets.UTF_8)))).setClass(context, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        context.startActivity(intent);
        waitFor("document.querySelector('#sheet').innerText.includes('Käse')");
        assertFalse("danach vergessen", plugin("Capacitor.Plugins.Datei.take()").getJSONObject("value").has("text"));
    }

    @Test
    public void unlesbareZuGrosseUndFremdeAdressen() throws IOException {
        start(opened(share(file("riesig.json", new byte[DateiPlugin.MAX_BYTES + 1]))));
        waitFor("document.querySelector('#toast').innerText.includes('ließ sich nicht öffnen')");
        schliessen();
        start(opened(Uri.parse("content://gibt.es.nicht/x")));
        waitFor("document.querySelector('#toast').innerText.includes('ließ sich nicht öffnen')");
        schliessen();
        // Ein Pfad statt einer Freigabe könnte auf die eigenen Daten der App zeigen und wird gar nicht erst gelesen
        start(opened(Uri.fromFile(file("geschenk.json", GIFT.getBytes(StandardCharsets.UTF_8)))));
        assertEquals("", js("document.querySelector('#toast').innerText"));
        assertEquals(false, js("document.querySelector('#sheet').open"));
    }

    @Test
    public void sendenGibtNurDieEineDateiFrei() throws IOException, JSONException {
        start();
        // WhatsApp ist auf dem Testgerät nicht installiert, dann öffnet sich die Auswahl des Handys
        List<Intent> seen = intercept(i -> Intent.ACTION_CHOOSER.equals(i.getAction()) ? new Instrumentation.ActivityResult(Activity.RESULT_OK, null) : null);
        assertFalse(plugin("Capacitor.Plugins.Datei.send({ name: '../../Käse.json', text: 'Käse', whatsapp: true })").has("error"));
        assertEquals("com.whatsapp", seen.get(0).getPackage());
        Intent sent = seen.get(seen.size() - 1).getParcelableExtra(Intent.EXTRA_INTENT);
        Uri uri = sent.getParcelableExtra(Intent.EXTRA_STREAM);
        assertEquals("content", uri.getScheme());
        assertFalse(uri.toString(), uri.getPath().contains(".."));
        assertNotEquals(0, sent.getFlags() & Intent.FLAG_GRANT_READ_URI_PERMISSION);
        assertEquals(0, sent.getFlags() & Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
        assertEquals("Käse", textAt(uri));
    }

    @Test
    public void speichernSchreibtAnDenGewaehltenOrtUndKenntAbbrechen() throws IOException, JSONException {
        start();
        File target = file("ziel.json", "alter, längerer Inhalt".getBytes(StandardCharsets.UTF_8));
        Intent chosen = new Intent().setData(share(target));
        boolean[] cancel = { false };
        List<Intent> seen = intercept(i -> !Intent.ACTION_CREATE_DOCUMENT.equals(i.getAction()) ? null : cancel[0] ? new Instrumentation.ActivityResult(Activity.RESULT_CANCELED, null) : new Instrumentation.ActivityResult(Activity.RESULT_OK, chosen));
        String save = "Capacitor.Plugins.Datei.save({ name: 'Liste.json', text: 'neu: Öl' })";
        assertTrue(plugin(save).getJSONObject("value").getBoolean("saved"));
        assertEquals("Liste.json", seen.get(0).getStringExtra(Intent.EXTRA_TITLE));
        assertEquals("neu: Öl", textAt(share(target)));
        cancel[0] = true;
        assertFalse(plugin(save).getJSONObject("value").getBoolean("saved"));
        cancel[0] = false;
        chosen.setData(Uri.parse("content://gibt.es.nicht/x"));
        assertTrue(plugin(save).has("error"));
    }

    // ---------- Kassenbon ----------
    private static byte[] receipt() {
        Bitmap picture = Bitmap.createBitmap(900, 1100, Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(picture);
        canvas.drawColor(Color.WHITE);
        Paint ink = new Paint(Paint.ANTI_ALIAS_FLAG);
        ink.setTypeface(Typeface.MONOSPACE);
        ink.setTextSize(44);
        String[][] rows = { { "Vollmilch", "1,15" }, { "Bananen", "1,79" }, { "Kaffee", "6,99" }, { "Zwischensumme", "9,93" }, { "SUMME EUR", "9,93" }, { "Bar", "20,00" }, { "Rückgeld", "10,07" } };
        for (int i = 0; i < rows.length; i++) {
            canvas.drawText(rows[i][0], 60, 150 + i * 110, ink);
            canvas.drawText(rows[i][1], 660, 150 + i * 110, ink);
        }
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        picture.compress(Bitmap.CompressFormat.PNG, 100, out);
        return out.toByteArray();
    }

    @Test
    public void texterkennungLiestDenBonOhneInternet() throws JSONException {
        start();
        String data = "data:image/png;base64," + Base64.encodeToString(receipt(), Base64.NO_WRAP);
        JSONArray lines = plugin("Capacitor.Plugins.Bon.read({ data: '" + data + "' })").getJSONObject("value").getJSONArray("lines");
        assertTrue(lines.toString(), lines.toString().contains("SUMME"));
        for (int i = 0; i < lines.length(); i++) assertEquals("vier Ecken", 4, lines.getJSONObject(i).getJSONArray("p").length());
        for (String bad : new String[] { "", "kein Bild", "data:image/png;base64,AAAA", "data:image/png;base64,***" }) assertTrue(bad, plugin("Capacitor.Plugins.Bon.read({ data: '" + bad + "' })").has("error"));
    }

    @Test
    public void bonAuswaehlenTraegtDenEndbetragEin() throws IOException {
        start();
        tap("[data-do=demo]");
        tap("#start [data-do=shop]");
        tap(".walk .tick");
        tap(".bar [data-do=finish]");
        Uri picture = share(file("bon.png", receipt()));
        intercept(i -> new Instrumentation.ActivityResult(Activity.RESULT_OK, new Intent().setData(picture)));
        tap("[data-do=bill-pick]:not([data-arg])");
        waitFor("document.querySelector('#t-sum').value === '9,93'");
        assertTrue(js("document.querySelector('#bill').innerText").toString().contains("Erkannt"));
        // Das Foto des Bons übersteht das Speichern in der Datenbank der App
        tap(".sheet-foot .btn:last-child");
        waitFor("document.querySelector('#toast').innerText.includes('In der Historie gespeichert')");
        saved("\"photo\":");
        nichtMehrAbfangen();   // sonst würde auch der Neustart der App selbst abgefangen
        schliessen();
        start();
        tap("nav [data-arg=historie]");
        tap(".trip");
        waitFor("document.querySelector('.slip img').naturalHeight > 1000");
    }

    // ---------- Rezeptseiten ----------
    @Test
    public void rezeptseitenNurVerschluesseltUndMitKlarerAbsage() throws JSONException {
        start();
        for (String method : new String[] { "get", "image" }) for (String url : new String[] { "", "http://beispiel.de/", "file:///etc/hosts", "https://127.0.0.1:1/", "https://localhost/", "https://10.0.2.2/", "https://gibt.es.nicht.invalid/" }) {
            JSONObject answer = plugin("Capacitor.Plugins.Seite." + method + "({ url: '" + url + "' })");
            assertTrue(method + " " + url + " " + answer, answer.has("error"));
        }
    }
}
