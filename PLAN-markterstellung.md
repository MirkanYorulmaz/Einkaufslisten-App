# Markterstellung in drei Stufen

| Stufe | Name in der App | Was man macht |
|---|---|---|
| 1 | Reihenfolge | Abteilungen in Laufreihenfolge antippen und umsortieren |
| 2 | Grob | Wenige große Regale mit mehreren Abteilungen verteilen |
| 3 | Genau | Regale, Eingang und Kasse einzeichnen |

Alle drei Stufen sind eingebaut.

## Entschieden

- Eine Abteilung darf in der Reihenfolge mehrmals vorkommen. Artikel ohne feste Stelle gehören zur ersten, ein kleiner Hinweis sagt das.
- Bei Stufe 1 gilt immer die eigene Reihenfolge, auch wenn „Tiefkühl zuletzt“ eingeschaltet ist.
- Bei Stufe 2 sind Zahl und Größe der Regale und ihre Abteilungen frei wählbar.

## So ist es gebaut

- **Reihenfolge:** `kind: 'kette'`, keine Maße. Jeder Eintrag in `shelves` ist ein Glied mit genau einer Abteilung.
- **Grob:** `kind: 'grob'`, sonst wie der genaue Plan, nur auf einem kleinen Raster (Vorlage 14 × 16). Schräge und Lupe fehlen, dafür gibt es fertige Regale (`BLOCKS`). Lebensmittel ordnet man wie im genauen Plan zu: Regal antippen, Abteilung antippen.
- **Genau:** ohne `kind`.
- In ein Regal passen höchstens 20 Abteilungen (`SHELF_CATS`), vorher waren es 8.
- **Umwandeln** (`convert.js`) geht nur in Richtung genauer und behält die Artikelplätze. Ab „Grob“ wird der Weg aus der Lage berechnet. Beim Umwandeln stehen die Regale so an den Wänden, dass die bisherige Reihenfolge ein kürzester Weg ist. Kommt eine Abteilung mehrmals vor, wählt die App ab dann bei nicht zugeordneten Artikeln die günstigere Stelle.

## Leitfaden

Zusätzlich gibt es den Leitfaden (`www/js/guide.js`). Er stellt Fragen und erzeugt daraus einen ganz normalen genauen Plan. Die Antworten bleiben als `guide` am Markt gespeichert, Angefangenes unter `drafts`. Sobald der Plan im Editor umgebaut wird, passt beides nicht mehr zusammen und der Leitfaden wird für diesen Markt nicht mehr angeboten.
