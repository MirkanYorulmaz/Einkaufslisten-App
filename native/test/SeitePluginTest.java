package io.github.mirkanyorulmaz.laufliste;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertThrows;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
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
