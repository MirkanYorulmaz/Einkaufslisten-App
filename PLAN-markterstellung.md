# Plan: Markterstellung in drei Stufen

Stand: nur geplant, noch nichts eingebaut.

## Ziel

Einen Markt anzulegen ist heute lästig: Vorlage wählen, dann Regal für Regal umbauen. Künftig wählt man beim Anlegen eine von drei Stufen.

| Stufe | Name (Arbeitstitel) | Was man macht |
|---|---|---|
| 1 | Reihenfolge | Eine Kette von Abteilungen in Laufreihenfolge anlegen |
| 2 | Grober Aufbau | Wenige große Regale (etwa 4 bis 6) mit mehreren Abteilungen |
| 3 | Genauer Plan | Wie heute, bleibt unverändert |

## Entschieden

- Drei Stufen wie oben.
- Kette: Ein Kettenglied ist eine Abteilung. Darunter wählt man die einzelnen Lebensmittel.
- Eine Abteilung darf mehrfach vorkommen, weil dort unterschiedliche Lebensmittel stehen können.
- Stufe 2: Die Zahl der Regale und ihre Abteilungen sind frei wählbar.

## Vorschläge (noch nicht bestätigt)

- Die Kette beginnt mit einer typischen Reihenfolge, die man nur umsortiert.
- Lebensmittel zuordnen ist nirgends Pflicht. Ohne Zuordnung gilt die übliche Abteilung.
- Kommt eine Abteilung in der Kette mehrfach vor, landen nicht zugeordnete Artikel beim **ersten** Glied. Die Glieder zeigen ihre Lage („Getränke 1“, „Getränke 2“).
- Lebensmittel in Stufe 2: Regal antippen, Abteilung antippen, Artikel wählen (vorhandenes Fenster `shelfItems`).
- Nach oben wechseln (1 → 2 → 3) ist möglich und behält die zugeordneten Artikel. Nach unten erst einmal gar nicht.
- In der Kette gilt immer die eigene Reihenfolge, auch wenn „Tiefkühl zuletzt“ eingeschaltet ist.

## Umsetzung Stufe 1 (zuerst bauen)

**Daten.** Jedes Kettenglied ist ein Regal mit genau einer Abteilung, die Reihenfolge ist die Reihenfolge im Feld `shelves`. Der Markt bekommt ein Kennzeichen, etwa `kind: 'kette'`. Damit funktionieren die Fachkennung `Regal/Abteilung`, `places`, `chosenAt`, `putAt` und `takeFrom` weiter.

**Weg.** `plan()` in `www/js/route.js` sucht den kürzesten Weg und darf für die Kette nicht benutzt werden. Die Kette braucht einen eigenen, einfachen Zweig mit derselben Rückgabe (`stops`, `missing`, `path`), der in fester Reihenfolge läuft. Heute wählt die Wegsuche bei mehrfachen Abteilungen die günstigere (`placesFor`), in der Kette gilt das erste Glied.

**Stellen, die angepasst werden müssen**

- `www/js/list.js`, `clean()`: übernimmt Markt-Felder einzeln. Ohne Anpassung geht `kind` beim Laden verloren. Auch die Prüfung `fits` verwirft Regale, die nicht in den Raster passen, das ist für Ketten zu klären.
- `www/js/share.js`: `exportMarket` und `readMarkets` müssen die Art mitgeben. Alte Codes müssen lesbar bleiben.
- `www/js/app.js`: Fenster „Neuer Markt“ (Stufe wählen), neuer Ketten-Editor (hinzufügen, verschieben, löschen, Artikel wählen, Rückgängig), Marktkarten und Marktauswahl (zeigen heute eine Karte und „x Regale“), Einkaufsansicht (kleine Karte oben) und Fenster „Weg durch …“, Zuordnen eines Artikels ohne Platz (führt heute über den Plan), Duplizieren.
- `www/js/map.js`: Ersatzdarstellung für Ketten.

## Stufe 2 (danach)

- Derselbe Editor wie Stufe 3, aber mit großen Startflächen und ohne Schrägstellen und Lupe.
- Die Grenze von 8 Abteilungen je Regal (`shelf-toggle-cat` in `app.js` und `.slice(0, 8)` in `clean()`) ist vermutlich zu knapp und müsste für grobe Regale steigen.
- Eine Abteilung kann je Regal nur einmal vorkommen (`clean()` entfernt Doppelte).
- Wechsel Kette → grober Aufbau: benachbarte Glieder zu Regalen zusammenfassen, `places` auf die neuen Fachkennungen umschreiben. Achtung: Ab Stufe 2 wird der Weg aus der Lage berechnet. Die Reihenfolge der Kette bleibt dann **nicht garantiert**.

## Offene Fragen

1. Namen der drei Stufen in der App.
2. Die Vorschläge oben bestätigen oder ändern.
3. Soll man die Stufe eines bestehenden Markts wechseln können, schon in der ersten Version?

## Tests

`npm test` läuft mit Logik- und Browser-Tests und verlangt mindestens 95 % Abdeckung (90 % bei Verzweigungen). Für die Kette braucht es Tests in `test/unit/` (Weg, Laden, Teilen) und `test/ui/` (anlegen, sortieren, einkaufen).
