package io.github.mirkanyorulmaz.laufliste;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertThrows;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import org.junit.Test;

public class DateiPluginTest {

    @Test
    public void dateinameBleibtImOrdner() {
        assertEquals("Laufliste-Markt.json", DateiPlugin.safeName("Laufliste-Markt.json"));
        assertEquals("a-b-c.json", DateiPlugin.safeName("a/b\\c.json"));
        assertEquals("K-se.json", DateiPlugin.safeName("Käse.json"));
        for (String bad : new String[] { "", ".", "..", "../../shared_prefs/x.xml", ".versteckt" }) assertEquals(bad, "Laufliste.json", DateiPlugin.safeName(bad));
    }

    @Test
    public void umlauteBleibenErhalten() throws IOException {
        String text = "Käse, Öl, ½ Brot, 🥕";
        assertEquals(text, DateiPlugin.textOf(new ByteArrayInputStream(text.getBytes(StandardCharsets.UTF_8))));
        assertEquals("", DateiPlugin.textOf(new ByteArrayInputStream(new byte[0])));
    }

    @Test
    public void zuGrosseDateienWerdenAbgelehnt() throws IOException {
        assertEquals(DateiPlugin.MAX_BYTES, DateiPlugin.textOf(new ByteArrayInputStream(new byte[DateiPlugin.MAX_BYTES])).length());
        assertThrows(IOException.class, () -> DateiPlugin.textOf(new ByteArrayInputStream(new byte[DateiPlugin.MAX_BYTES + 1])));
        assertThrows(IOException.class, () -> DateiPlugin.textOf(null));
    }
}
