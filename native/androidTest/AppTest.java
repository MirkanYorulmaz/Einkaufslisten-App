package io.github.mirkanyorulmaz.laufliste;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import android.content.Context;
import android.content.pm.ActivityInfo;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.ServiceInfo;
import android.security.NetworkSecurityPolicy;
import android.view.KeyEvent;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import java.util.Arrays;
import java.util.List;
import org.junit.Test;
import org.junit.runner.RunWith;

/** Bedienung mit echten Berührungen, Speichern über einen Neustart und die Schutzeinstellungen der App */
@RunWith(AndroidJUnit4.class)
public class AppTest extends Geraet {

    private void add(String text) {
        tap("#entry");
        js("document.querySelector('#entry').value = '" + text + "'; 1");
        tap("form.add .field button:not(.mic)");
        waitFor("[...document.querySelectorAll('.items b')].some(b => b.textContent === '" + text + "')");
    }

    @Test
    public void artikelUeberstehenEinenNeustart() {
        start();
        add("Milch");
        add("Zorbfix");
        String saved = context.getSharedPreferences("CapacitorStorage", Context.MODE_PRIVATE).getString("laufliste.v1", "");
        assertTrue(saved, saved.contains("Zorbfix"));
        schliessen();
        start();
        waitFor("document.querySelectorAll('.items li').length === 2");
    }

    @Test
    public void wischenEntferntUndRueckgaengigHoltZurueck() {
        start();
        add("Milch");
        swipe(".items li", 0.15f);
        assertEquals("zu kurz gewischt", 1, js("document.querySelectorAll('.items li').length"));
        swipe(".items li", -0.45f);
        waitFor("!document.querySelector('.items li')");
        tap("[data-do=toast-undo]");
        waitFor("document.querySelectorAll('.items li').length === 1");
    }

    @Test
    public void zurueckTasteSchliesstErstDasFenster() {
        start();
        tap("[data-do=settings]");
        waitFor("document.querySelector('#sheet').open");
        device.sendKeyDownUpSync(KeyEvent.KEYCODE_BACK);
        waitFor("!document.querySelector('#sheet').open");
        assertFalse(app.isFinishing());
    }

    @Test
    public void voruebergehendVielfach() {
        StringBuilder bad = new StringBuilder();
        int count = 0;
        java.util.concurrent.atomic.AtomicBoolean busy = new java.util.concurrent.atomic.AtomicBoolean(true);
        java.util.concurrent.atomic.AtomicBoolean pause = new java.util.concurrent.atomic.AtomicBoolean(true);
        for (int t = 0; t < 24; t++) new Thread(() -> { double x = 1; while (busy.get()) { if (pause.get()) android.os.SystemClock.sleep(20); else x = Math.sin(x) + 1; } }).start();
        for (int i = 0; i < 40; i++) {
            leer();
            start();
            tap("[data-do=demo]");
            tap("#start [data-do=shop]");
            pause.set(i % 4 == 0);
            android.os.SystemClock.sleep(300);
            long before = android.os.SystemClock.uptimeMillis();
            tap(".walk .tick");
            long took = android.os.SystemClock.uptimeMillis() - before;
            pause.set(true);
            android.os.SystemClock.sleep(2500);
            if (!Integer.valueOf(1).equals(js("document.querySelectorAll('.tick[aria-checked=true]').length"))) {
                count++;
                bad.append("\nLauf ").append(i).append(" tap ").append(took).append(" ms: ").append(js("window.touches.slice(-14).join(' | ')"));
            }
            else bad.append("\nLauf ").append(i).append(" gut ").append(took).append(" ms: ").append(js("window.touches.slice(-4).join(' | ')"));
            schliessen();
        }
        busy.set(false);
        assertEquals("Fehler: " + count + bad, 1, 0);
        assertEquals(bad.toString(), 0, count);
    }

    @Test
    public void einkaufMitMarktUndHistorie() {
        start();
        tap("[data-do=demo]");
        tap("#start [data-do=shop]");
        tap(".walk .tick");
        waitFor("document.querySelectorAll('.tick[aria-checked=true]').length === 1");
        tap(".bar [data-do=finish]");
        js("document.querySelector('#t-sum').value = '12,34'; 1");
        tap(".sheet-foot .btn:last-child");
        waitFor("document.querySelector('#toast').innerText.includes('In der Historie gespeichert')");
        String saved = context.getSharedPreferences("CapacitorStorage", Context.MODE_PRIVATE).getString("laufliste.v1", "");
        assertTrue(saved.contains("\"sum\":1234"));
    }

    @Test
    public void kaumRechteUndNichtsUnverschluesselt() throws PackageManager.NameNotFoundException {
        PackageInfo info = context.getPackageManager().getPackageInfo(context.getPackageName(), PackageManager.GET_PERMISSIONS | PackageManager.GET_ACTIVITIES | PackageManager.GET_SERVICES | PackageManager.GET_PROVIDERS | PackageManager.GET_RECEIVERS);
        List<String> allowed = Arrays.asList("android.permission.INTERNET", "android.permission.ACCESS_NETWORK_STATE", "android.permission.RECORD_AUDIO", context.getPackageName() + ".DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION");
        for (String permission : info.requestedPermissions) assertTrue("Unerwartetes Recht: " + permission, allowed.contains(permission));
        assertEquals("kein Backup in die Cloud", 0, info.applicationInfo.flags & ApplicationInfo.FLAG_ALLOW_BACKUP);
        assertFalse("nur https", NetworkSecurityPolicy.getInstance().isCleartextTrafficPermitted());
        for (ActivityInfo activity : info.activities) if (activity.exported && activity.name.startsWith(context.getPackageName())) assertEquals(MainActivity.class.getName(), activity.name);
        if (info.services != null) for (ServiceInfo service : info.services) assertFalse("Statistik von ML Kit ist abgeklemmt", service.name.contains("TransportBackendDiscovery"));
        for (android.content.pm.ProviderInfo provider : info.providers) assertFalse(provider.name, provider.exported);
    }
}
