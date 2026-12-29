package io.github.mirkanyorulmaz.laufliste;

import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Point;
import android.os.Environment;
import android.util.Base64;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.mlkit.vision.common.InputImage;
import com.google.mlkit.vision.text.Text;
import com.google.mlkit.vision.text.TextRecognition;
import com.google.mlkit.vision.text.TextRecognizer;
import com.google.mlkit.vision.text.latin.TextRecognizerOptions;
import java.io.File;

/** Liest den Text auf einem Kassenbon, vollständig auf dem Gerät. Den Endbetrag sucht erst die Oberfläche heraus. */
@CapacitorPlugin(name = "Bon")
public class BonPlugin extends Plugin {

    private static final int MAX_CHARS = 20_000_000;

    /** Aufnahmen der Kamera landen hier nur zum Abholen, die App speichert selbst eine kleine Fassung. */
    @Override
    public void load() {
        File[] old = getContext().getExternalFilesDir(Environment.DIRECTORY_PICTURES) == null
            ? null
            : getContext().getExternalFilesDir(Environment.DIRECTORY_PICTURES).listFiles();
        if (old == null) return;
        for (File file : old) file.delete();
    }

    /** Erwartet data, ein Bild als data:-Adresse. Antwortet mit lines: je Zeile text und p, die vier Ecken ab links oben. */
    @PluginMethod
    public void read(PluginCall call) {
        String data = call.getString("data", "");
        int comma = data.indexOf(',');
        if (comma < 0 || data.length() > MAX_CHARS) {
            call.reject("Das ist kein Bild.");
            return;
        }
        TextRecognizer reader = null;
        try {
            byte[] bytes = Base64.decode(data.substring(comma + 1), Base64.DEFAULT);
            Bitmap picture = BitmapFactory.decodeByteArray(bytes, 0, bytes.length);
            if (picture == null) throw new IllegalArgumentException("kein Bild");
            reader = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS);
            TextRecognizer used = reader;
            reader
                .process(InputImage.fromBitmap(picture, 0))
                .addOnSuccessListener(text -> call.resolve(new JSObject().put("lines", linesOf(text))))
                .addOnFailureListener(e -> call.reject("Der Text ist nicht lesbar.", e))
                .addOnCompleteListener(task -> used.close());
        } catch (RuntimeException | OutOfMemoryError e) {
            if (reader != null) reader.close();
            call.reject("Der Text ist nicht lesbar: " + e);
        }
    }

    private static JSArray linesOf(Text text) {
        JSArray lines = new JSArray();
        for (Text.TextBlock block : text.getTextBlocks()) {
            for (Text.Line line : block.getLines()) {
                Point[] corners = line.getCornerPoints();
                if (corners == null) continue;
                JSArray points = new JSArray();
                for (Point corner : corners) points.put(new JSArray().put(corner.x).put(corner.y));
                lines.put(new JSObject().put("text", line.getText()).put("p", points));
            }
        }
        return lines;
    }
}
