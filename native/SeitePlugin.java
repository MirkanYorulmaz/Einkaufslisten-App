package io.github.mirkanyorulmaz.laufliste;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.URL;
import java.nio.charset.Charset;
import java.nio.charset.StandardCharsets;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import javax.net.ssl.HttpsURLConnection;

/** Lädt eine Rezeptseite, aber höchstens 4 MB und eine halbe Minute lang. Der Inhalt wird erst in der Oberfläche geprüft. */
@CapacitorPlugin(name = "Seite")
public class SeitePlugin extends Plugin {

    static final int MAX_BYTES = 4_000_000;
    private static final long MAX_NANOS = 30_000_000_000L;
    private static final Pattern CHARSET = Pattern.compile("charset\\s*=\\s*[\"']?([\\w.:-]+)", Pattern.CASE_INSENSITIVE);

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

    private static JSObject load(String url) throws IOException {
        if (!url.startsWith("https://")) throw new IOException("nur https");
        HttpsURLConnection connection = (HttpsURLConnection) new URL(url).openConnection();
        try {
            connection.setConnectTimeout(15000);
            connection.setReadTimeout(20000);
            connection.setRequestProperty("Accept", "text/html,application/xhtml+xml");
            connection.setRequestProperty("Accept-Language", "de-DE,de;q=0.9,en;q=0.5");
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
