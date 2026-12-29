package io.github.mirkanyorulmaz.laufliste;

import android.util.Base64;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.InetAddress;
import java.net.URL;
import java.net.UnknownHostException;
import java.nio.charset.Charset;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import javax.net.ssl.HttpsURLConnection;

/** Lädt eine Rezeptseite oder ihr Bild, aber höchstens 4 oder 8 MB und eine halbe Minute lang. Der Inhalt wird erst in der Oberfläche geprüft. */
@CapacitorPlugin(name = "Seite")
public class SeitePlugin extends Plugin {

    static final int MAX_BYTES = 4_000_000;
    static final int MAX_IMAGE = 8_000_000;
    private static final int MAX_HOPS = 5;
    private static final long MAX_NANOS = 30_000_000_000L;
    private static final Pattern CHARSET = Pattern.compile("charset\\s*=\\s*[\"']?([\\w.:-]+)", Pattern.CASE_INSENSITIVE);
    private static final Pattern IMAGE = Pattern.compile("^image/[\\w.+-]+", Pattern.CASE_INSENSITIVE);

    /** Antwortet mit status und, wenn die Seite da ist, mit data. Eigener Thread, damit das Speichern nicht wartet. */
    @PluginMethod
    public void get(PluginCall call) {
        String url = call.getString("url", "");
        new Thread(() -> {
            try {
                call.resolve(load(url));
            } catch (IOException | RuntimeException e) {
                call.reject("Die Seite ist nicht erreichbar.");
            }
        }).start();
    }

    /** Antwortet mit data, dem Bild als data:-Adresse. */
    @PluginMethod
    public void image(PluginCall call) {
        String url = call.getString("url", "");
        new Thread(() -> {
            try {
                call.resolve(loadImage(url));
            } catch (IOException | RuntimeException e) {
                call.reject("Das Bild ist nicht erreichbar.");
            }
        }).start();
    }

    /** Bereitet eine Anfrage vor. Nur https und nur Adressen im Internet, keine Geräte im eigenen Netz. */
    static HttpsURLConnection open(String url, String accept) throws IOException {
        if (!url.startsWith("https://")) throw new IOException("nur https");
        URL target = new URL(url);
        for (InetAddress address : InetAddress.getAllByName(target.getHost())) if (!isPublic(address)) throw new IOException("eigenes Netz");
        HttpsURLConnection connection = (HttpsURLConnection) target.openConnection();
        connection.setInstanceFollowRedirects(false);
        connection.setConnectTimeout(15000);
        connection.setReadTimeout(20000);
        connection.setRequestProperty("Accept", accept);
        connection.setRequestProperty("Accept-Language", "de-DE,de;q=0.9,en;q=0.5");
        return connection;
    }

    interface Opener {
        HttpsURLConnection open(String url) throws IOException;
    }

    /** Folgt Weiterleitungen selbst, damit jede Station dieselbe Prüfung durchläuft wie die erste Adresse */
    static HttpsURLConnection follow(String url, Opener opener) throws IOException {
        for (int hop = 0; hop <= MAX_HOPS; hop++) {
            HttpsURLConnection connection = opener.open(url);
            boolean done = false;
            try {
                int status = connection.getResponseCode();
                String next = connection.getHeaderField("Location");
                done = next == null || !(status == 307 || status == 308 || (status >= 301 && status <= 303));
                if (done) return connection;
                url = new URL(new URL(url), next).toString();
            } finally {
                if (!done) connection.disconnect();
            }
        }
        throw new IOException("zu viele Weiterleitungen");
    }

    static boolean isPublic(InetAddress address) {
        if (address.isLoopbackAddress() || address.isAnyLocalAddress() || address.isLinkLocalAddress() || address.isSiteLocalAddress() || address.isMulticastAddress()) return false;
        byte[] b = address.getAddress();
        if (b.length == 4) return b[0] != 0 && !(b[0] == 100 && (b[1] & 0xc0) == 64);   // 100.64.0.0/10 vergeben Anbieter und VPNs intern
        if ((b[0] & 0xfe) == 0xfc) return false;   // fc00::/7, private Adressen in IPv6
        // Mobilfunknetze ohne IPv4 verpacken alte Adressen in 64:ff9b::/96
        byte[] nat = { 0, 0x64, (byte) 0xff, (byte) 0x9b, 0, 0, 0, 0, 0, 0, 0, 0 };
        if (!Arrays.equals(Arrays.copyOf(b, 12), nat)) return true;
        try {
            return isPublic(InetAddress.getByAddress(Arrays.copyOfRange(b, 12, 16)));
        } catch (UnknownHostException e) {
            return false;
        }
    }

    private static JSObject loadImage(String url) throws IOException {
        HttpsURLConnection connection = follow(url, next -> open(next, "image/webp,image/jpeg,image/png,image/*;q=0.8"));
        try {
            if (connection.getResponseCode() != HttpsURLConnection.HTTP_OK) throw new IOException("kein Bild");
            Matcher type = IMAGE.matcher(connection.getContentType() == null ? "" : connection.getContentType());
            if (!type.find()) throw new IOException("kein Bild");
            try (InputStream in = connection.getInputStream()) {
                byte[] data = read(in, MAX_IMAGE, System.nanoTime() + MAX_NANOS);
                if (data.length == MAX_IMAGE) throw new IOException("zu groß");
                return new JSObject().put("data", "data:" + type.group() + ";base64," + Base64.encodeToString(data, Base64.NO_WRAP));
            }
        } finally {
            connection.disconnect();
        }
    }

    private static JSObject load(String url) throws IOException {
        HttpsURLConnection connection = follow(url, next -> open(next, "text/html,application/xhtml+xml"));
        try {
            int status = connection.getResponseCode();
            JSObject answer = new JSObject().put("status", status);
            if (status >= 400) return answer;
            try (InputStream in = connection.getInputStream()) {
                return answer.put("data", new String(read(in, MAX_BYTES, System.nanoTime() + MAX_NANOS), charsetOf(connection.getContentType())));
            }
        } finally {
            connection.disconnect();
        }
    }

    /** Liest bis zur Grenze, der Rest bleibt weg. Das Rezept steht weit vorne. */
    static byte[] read(InputStream in, int max, long until) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] buffer = new byte[16384];
        for (int n; out.size() < max && (n = in.read(buffer, 0, Math.min(buffer.length, max - out.size()))) > 0; ) {
            out.write(buffer, 0, n);
            if (System.nanoTime() - until > 0) throw new IOException("zu langsam");
        }
        return out.toByteArray();
    }

    static Charset charsetOf(String contentType) {
        Matcher m = CHARSET.matcher(contentType == null ? "" : contentType);
        try {
            return m.find() ? Charset.forName(m.group(1)) : StandardCharsets.UTF_8;
        } catch (IllegalArgumentException e) {
            return StandardCharsets.UTF_8;
        }
    }
}
