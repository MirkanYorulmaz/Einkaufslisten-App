package io.github.mirkanyorulmaz.laufliste;

import static org.junit.Assert.assertTrue;
import static org.junit.Assert.fail;

import android.app.Activity;
import android.app.Instrumentation;
import android.content.Context;
import android.content.Intent;
import android.os.SystemClock;
import android.view.MotionEvent;
import android.webkit.WebView;
import androidx.test.platform.app.InstrumentationRegistry;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;
import org.junit.After;
import org.junit.Before;

/** Startet die echte App auf einem Gerät und bedient ihre Oberfläche. Grundlage der Gerätetests. */
abstract class Geraet {

    private static final long PATIENCE = 60_000;

    final Instrumentation device = InstrumentationRegistry.getInstrumentation();
    final Context context = device.getTargetContext();
    MainActivity app;

    @Before
    public void leer() {
        context.getSharedPreferences("CapacitorStorage", Context.MODE_PRIVATE).edit().clear().commit();
    }

    @After
    public void schliessen() {
        if (app == null) return;
        Activity old = app;
        app = null;
        device.runOnMainSync(old::finish);
        for (long end = SystemClock.uptimeMillis() + PATIENCE; !old.isDestroyed() && SystemClock.uptimeMillis() < end; ) SystemClock.sleep(50);
    }

    void start() {
        start(new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER));
    }

    void start(Intent intent) {
        app = (MainActivity) device.startActivitySync(intent.setClass(context, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        waitFor("!!document.querySelector('nav.tabs')");
        // Vor dem ersten gezeichneten Bild verschluckt die Oberfläche Berührungen
        js("requestAnimationFrame(() => requestAnimationFrame(() => { window.painted = true; })); 1");
        waitFor("window.painted");
        // Was von den Berührungen ankommt, steht bei einem Fehler in der Meldung
        js("window.touches = []; for (const type of ['pointerdown', 'pointerup', 'pointercancel', 'contextmenu', 'click', 'scroll', 'resize']) window.addEventListener(type, e => window.touches.push(Math.round(performance.now()) + ' ' + type + ' ' + (e.clientX === undefined ? scrollY : Math.round(e.clientX) + ',' + Math.round(e.clientY) + ' ' + (e.target.closest?.('[data-do]')?.dataset.do || e.target.nodeName))), true); 1");
    }

    /** Wartet, bis die App das geschrieben hat, und gibt alles Gespeicherte zurück. Die Oberfläche ist schneller als der Speicher. */
    String saved(String part) {
        String saved = "";
        for (long end = SystemClock.uptimeMillis() + PATIENCE; SystemClock.uptimeMillis() < end; SystemClock.sleep(100)) {
            saved = context.getSharedPreferences("CapacitorStorage", Context.MODE_PRIVATE).getString("laufliste.v1", "");
            if (saved.contains(part)) return saved;
        }
        throw new AssertionError("Nicht gespeichert: " + part + "\n" + saved);
    }

    private WebView web() {
        return app.getBridge().getWebView();
    }

    /** Führt JavaScript in der App aus und gibt das Ergebnis zurück */
    Object js(String code) {
        CountDownLatch ready = new CountDownLatch(1);
        AtomicReference<String> answer = new AtomicReference<>();
        device.runOnMainSync(() ->
            web().evaluateJavascript(code, value -> {
                answer.set(value);
                ready.countDown();
            })
        );
        try {
            assertTrue("Keine Antwort auf: " + code, ready.await(PATIENCE, TimeUnit.MILLISECONDS));
            return new JSONArray("[" + answer.get() + "]").get(0);
        } catch (InterruptedException | JSONException e) {
            throw new AssertionError(code, e);
        }
    }

    void waitFor(String condition) {
        for (long end = SystemClock.uptimeMillis() + PATIENCE; SystemClock.uptimeMillis() < end; SystemClock.sleep(100)) {
            if (Boolean.TRUE.equals(js("(() => { try { return !!(" + condition + "); } catch { return false; } })()"))) return;
        }
        fail("Nicht eingetreten: " + condition + "\nBerührungen: " + js("(window.touches || []).slice(-25).join(' | ')") + "\nZu sehen war: " + js("document.body.innerText.slice(0, 1500)"));
    }

    /** Ruft einen Android-Baustein so auf, wie es die App tut. Ein Fehler steht in „error“. */
    JSONObject plugin(String call) throws JSONException {
        js("window.answer = null; Promise.resolve().then(() => " + call + ").then(value => { window.answer = { value }; }, e => { window.answer = { error: String(e.message || e) }; }); 1");
        waitFor("window.answer");
        return new JSONObject((String) js("JSON.stringify(window.answer)"));
    }

    /** Tippt mit einem echten Finger-Ereignis auf die Mitte des Elements */
    void tap(String selector) {
        float[] at = spot(selector);
        touch(MotionEvent.ACTION_DOWN, at[0], at[1], 0);
        SystemClock.sleep(60);
        touch(MotionEvent.ACTION_UP, at[0], at[1], 0);
    }

    /** Wischt in echtem Tempo zur Seite, part ist der Anteil der Breite */
    void swipe(String selector, float part) {
        float[] at = spot(selector);
        float way = at[2] * part;
        long down = touch(MotionEvent.ACTION_DOWN, at[0], at[1], 0);
        for (int i = 1; i <= 10; i++) {
            SystemClock.sleep(25);
            touch(MotionEvent.ACTION_MOVE, at[0] + (way * i) / 10, at[1], down);
        }
        touch(MotionEvent.ACTION_UP, at[0] + way, at[1], down);
    }

    /** Mitte und Breite in Bildschirmpunkten, sobald das Element ruhig steht und nichts darüber liegt (die Tastatur verschiebt beim Auf- und Zugehen alles) */
    private float[] spot(String selector) {
        String find = "document.querySelector(" + JSONObject.quote(selector) + ")";
        waitFor(find);
        String measure = "(e => { e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2; return [x, y, r.width, innerWidth, e.contains(document.elementFromPoint(x, y))]; })(" + find + ")";
        JSONArray box = (JSONArray) js(measure);
        String before = "";
        for (long end = SystemClock.uptimeMillis() + PATIENCE; !box.optBoolean(4) || !box.toString().equals(before); box = (JSONArray) js(measure)) {
            if (SystemClock.uptimeMillis() > end) fail("Verdeckt oder in Bewegung: " + selector + " " + box + "\nZu sehen war: " + js("document.body.innerText.slice(0, 1500)"));
            before = box.toString();
            SystemClock.sleep(400);
        }
        int[] corner = new int[2];
        web().getLocationOnScreen(corner);
        float scale = web().getWidth() / (float) box.optDouble(3);
        return new float[] { corner[0] + (float) box.optDouble(0) * scale, corner[1] + (float) box.optDouble(1) * scale, (float) box.optDouble(2) * scale };
    }

    private long pressed;

    private long touch(int action, float x, float y, long down) {
        long now = SystemClock.uptimeMillis();
        if (action == MotionEvent.ACTION_DOWN) pressed = now;
        MotionEvent event = MotionEvent.obtain(down == 0 ? pressed : down, now, action, x, y, 0);
        device.sendPointerSync(event);
        event.recycle();
        return pressed;
    }
}
