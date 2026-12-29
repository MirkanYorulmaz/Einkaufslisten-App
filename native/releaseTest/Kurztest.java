package io.github.mirkanyorulmaz.laufliste.kurztest;

import android.app.Activity;
import android.app.Instrumentation;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.Typeface;
import android.os.Bundle;
import android.os.SystemClock;
import android.util.Base64;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.WebView;
import java.io.ByteArrayOutputStream;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Prüft die fertige, verkleinerte APK: Startet sie, und sind alle Android-Bausteine noch da? R8 entfernt, was es für unbenutzt hält,
 * das merkt man erst hier. Benutzt nur Klassen von Android selbst, denn alles andere heißt in der fertigen APK anders oder fehlt.
 */
public class Kurztest extends Instrumentation {

    private static final long PATIENCE = 60_000;
    private WebView web;
    private Activity app;

    @Override
    public void onCreate(Bundle arguments) {
        super.onCreate(arguments);
        start();
    }

    @Override
    public void onStart() {
        Bundle result = new Bundle();
        try {
            check();
            result.putString("ergebnis", "BESTANDEN");
        } catch (Throwable e) {
            result.putString("ergebnis", "GESCHEITERT " + android.util.Log.getStackTraceString(e));
        }
        finish(Activity.RESULT_OK, result);
    }

    private void check() throws Exception {
        launch();
        // Speichern und nach einem Neustart wiederfinden
        js("document.querySelector('#entry').value = 'Zorbfix'; document.querySelector('form.add').requestSubmit(); 1");
        waitFor("[...document.querySelectorAll('.items b')].some(b => b.textContent === 'Zorbfix')");
        expect(plugin("Preferences.get({ key: 'laufliste.v1' })").getJSONObject("value").getString("value").contains("Zorbfix"), "Liste ist nicht gespeichert");
        Activity old = app;
        runOnMainSync(old::finish);
        for (long end = SystemClock.uptimeMillis() + PATIENCE; !old.isDestroyed() && SystemClock.uptimeMillis() < end; ) SystemClock.sleep(50);
        launch();
        waitFor("[...document.querySelectorAll('.items b')].some(b => b.textContent === 'Zorbfix')");

        // Texterkennung samt Sprachmodell
        String lines = answer("Bon.read({ data: '" + receipt() + "' })");
        expect(lines.contains("SUMME") && lines.contains("9,93"), "Kassenbon falsch gelesen: " + lines);

        // Jeder weitere Baustein antwortet, ein entfernter meldet „not implemented“
        answer("Datei.take()");
        answer("KeepAwake.keepAwake()");
        answer("KeepAwake.allowSleep()");
        answer("SpeechRecognition.available()");
        answer("App.getInfo()");
        String refused = plugin("Seite.get({ url: 'https://127.0.0.1/' })").getString("error");
        expect(refused.contains("nicht erreichbar"), "Rezeptseite: " + refused);
        String clipboard = plugin("Clipboard.read()").toString();   // darf leer sein
        expect(!clipboard.contains("not implemented"), clipboard);
    }

    private void launch() {
        app = startActivitySync(new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK).setClassName(getTargetContext(), "io.github.mirkanyorulmaz.laufliste.MainActivity"));
        runOnMainSync(() -> web = find(app.getWindow().getDecorView()));
        expect(web != null, "Keine Oberfläche");
        waitFor("document.querySelector('nav.tabs')");
    }

    private static WebView find(View view) {
        if (view instanceof WebView) return (WebView) view;
        if (view instanceof ViewGroup) for (int i = 0; i < ((ViewGroup) view).getChildCount(); i++) {
            WebView found = find(((ViewGroup) view).getChildAt(i));
            if (found != null) return found;
        }
        return null;
    }

    private static void expect(boolean ok, String text) {
        if (!ok) throw new AssertionError(text);
    }

    private Object js(String code) {
        CountDownLatch ready = new CountDownLatch(1);
        AtomicReference<String> answer = new AtomicReference<>();
        runOnMainSync(() ->
            web.evaluateJavascript(code, value -> {
                answer.set(value);
                ready.countDown();
            })
        );
        try {
            expect(ready.await(PATIENCE, TimeUnit.MILLISECONDS), "Keine Antwort der Oberfläche");
            return new JSONArray("[" + answer.get() + "]").get(0);
        } catch (Exception e) {
            throw new AssertionError(e);
        }
    }

    private void waitFor(String condition) {
        for (long end = SystemClock.uptimeMillis() + PATIENCE; SystemClock.uptimeMillis() < end; SystemClock.sleep(100)) {
            if (Boolean.TRUE.equals(js("(() => { try { return !!(" + condition + "); } catch { return false; } })()"))) return;
        }
        throw new AssertionError("Nicht eingetreten: " + condition + "\nZu sehen war: " + js("document.body.innerText.slice(0, 1000)"));
    }

    private JSONObject plugin(String call) throws Exception {
        js("window.answer = null; Promise.resolve().then(() => Capacitor.Plugins." + call + ").then(value => { window.answer = { value }; }, e => { window.answer = { error: String(e.message || e) }; }); 1");
        waitFor("window.answer");
        return new JSONObject((String) js("JSON.stringify(window.answer)"));
    }

    private String answer(String call) throws Exception {
        JSONObject answer = plugin(call);
        expect(!answer.has("error"), call.substring(0, Math.min(40, call.length())) + ": " + answer.optString("error"));
        return answer.toString();
    }

    private static String receipt() {
        Bitmap picture = Bitmap.createBitmap(900, 700, Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(picture);
        canvas.drawColor(Color.WHITE);
        Paint ink = new Paint(Paint.ANTI_ALIAS_FLAG);
        ink.setTypeface(Typeface.MONOSPACE);
        ink.setTextSize(44);
        String[][] rows = { { "Vollmilch", "1,15" }, { "Bananen", "1,79" }, { "Kaffee", "6,99" }, { "SUMME EUR", "9,93" } };
        for (int i = 0; i < rows.length; i++) {
            canvas.drawText(rows[i][0], 60, 150 + i * 110, ink);
            canvas.drawText(rows[i][1], 660, 150 + i * 110, ink);
        }
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        picture.compress(Bitmap.CompressFormat.PNG, 100, out);
        return "data:image/png;base64," + Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP);
    }
}
