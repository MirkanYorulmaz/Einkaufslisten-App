package io.github.mirkanyorulmaz.laufliste;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertSame;
import static org.junit.Assert.assertThrows;
import static org.junit.Assert.assertTrue;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.security.cert.Certificate;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import javax.net.ssl.HttpsURLConnection;
import org.junit.Test;

public class SeitePluginTest {

    private static final long SPAETER = 60_000_000_000L;

    /** Liefert ohne Ende Daten, wie eine Seite, die das Handy lahmlegen will */
    private static final class Endlos extends InputStream {

        @Override
        public int read() {
            return 'x';
        }

        @Override
        public int read(byte[] target, int from, int length) {
            return length;
        }
    }

    @Test
    public void nurVerschluesselteAdressen() {
        for (String url : new String[] { "", "http://beispiel.de", "HTTP://beispiel.de", "file:///data/data/x", "content://x/y", "ftp://beispiel.de", "javascript:alert(1)", " https://beispiel.de" })
            assertThrows(url, IOException.class, () -> SeitePlugin.open(url, "text/html"));
    }

    @Test
    public void nichtsImEigenenNetz() throws IOException {
        for (String host : new String[] { "127.0.0.1", "localhost", "0.0.0.0", "10.0.0.1", "172.16.5.4", "192.168.178.1", "169.254.1.1", "100.64.0.1", "100.127.255.254", "224.0.0.1", "[::1]", "[::]", "[fe80::1]", "[fd00::1]", "[fc12::1]", "[::ffff:192.168.0.1]", "[64:ff9b::c0a8:1]" })
            assertEquals(host, "eigenes Netz", assertThrows(host, IOException.class, () -> SeitePlugin.open("https://" + host + "/rezept", "text/html")).getMessage());
        for (String host : new String[] { "8.8.8.8", "100.63.0.1", "100.128.0.1", "172.32.0.1", "192.169.0.1", "[2001:4860:4860::8888]", "[64:ff9b::808:808]" }) SeitePlugin.open("https://" + host + "/rezept", "text/html");
    }

    /** Eine Antwort ohne Internet */
    private static final class Antwort extends HttpsURLConnection {

        private final int status;
        private final String location;
        boolean closed;

        Antwort(int status, String location) {
            super(null);
            this.status = status;
            this.location = location;
        }

        @Override
        public int getResponseCode() {
            return status;
        }

        @Override
        public String getHeaderField(String name) {
            return "Location".equals(name) ? location : null;
        }

        @Override
        public void disconnect() {
            closed = true;
        }

        @Override
        public void connect() {}

        @Override
        public boolean usingProxy() {
            return false;
        }

        @Override
        public String getCipherSuite() {
            return "";
        }

        @Override
        public Certificate[] getLocalCertificates() {
            return null;
        }

        @Override
        public Certificate[] getServerCertificates() {
            return null;
        }
    }

    @Test
    public void jedeWeiterleitungWirdGeprueft() throws IOException {
        List<String> asked = new ArrayList<>();
        Antwort first = new Antwort(301, "/neu?a=1");
        Antwort last = new Antwort(200, null);
        Antwort[] answers = { first, new Antwort(302, "https://www.beispiel.de/x"), last };
        assertSame(last, SeitePlugin.follow("https://beispiel.de/alt", url -> {
            asked.add(url);
            return answers[asked.size() - 1];
        }));
        assertEquals(Arrays.asList("https://beispiel.de/alt", "https://beispiel.de/neu?a=1", "https://www.beispiel.de/x"), asked);
        assertTrue(first.closed);
        assertFalse(last.closed);

        for (String target : new String[] { "https://192.168.178.1/", "//10.0.0.1/", "http://beispiel.de/", "file:///etc/hosts" })
            assertThrows(target, IOException.class, () -> SeitePlugin.follow("https://beispiel.de/", url -> url.equals("https://beispiel.de/") ? new Antwort(302, target) : SeitePlugin.open(url, "text/html")));
        int[] count = { 0 };
        assertThrows(IOException.class, () -> SeitePlugin.follow("https://beispiel.de/", url -> {
            count[0]++;
            return new Antwort(302, "/");
        }));
        assertEquals(6, count[0]);
        for (int status : new int[] { 200, 304, 404 }) assertEquals(status, SeitePlugin.follow("https://beispiel.de/", url -> new Antwort(status, "https://10.0.0.1/")).getResponseCode());
    }

    @Test
    public void liestHoechstensBisZurGrenze() throws IOException {
        assertEquals(3, SeitePlugin.read(new ByteArrayInputStream(new byte[] { 1, 2, 3 }), 100, System.nanoTime() + SPAETER).length);
        assertEquals(50_000, SeitePlugin.read(new Endlos(), 50_000, System.nanoTime() + SPAETER).length);
        assertEquals(SeitePlugin.MAX_BYTES, SeitePlugin.read(new Endlos(), SeitePlugin.MAX_BYTES, System.nanoTime() + SPAETER).length);
    }

    @Test
    public void zuLangsameSeitenBrechenAb() {
        assertThrows(IOException.class, () -> SeitePlugin.read(new Endlos(), SeitePlugin.MAX_BYTES, System.nanoTime() - 1));
    }

    @Test
    public void zeichensatzDerSeite() {
        assertEquals(StandardCharsets.ISO_8859_1, SeitePlugin.charsetOf("text/html; charset=ISO-8859-1"));
        assertEquals(StandardCharsets.UTF_8, SeitePlugin.charsetOf("text/html;charset=\"utf-8\""));
        for (String odd : new String[] { null, "", "text/html", "text/html; charset=gibtsnicht", "text/html; charset=" }) assertEquals(StandardCharsets.UTF_8, SeitePlugin.charsetOf(odd));
    }
}
