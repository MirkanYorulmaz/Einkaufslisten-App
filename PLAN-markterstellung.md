# Plan: Markterstellung in drei Stufen

| Stufe | Name in der App | Was man macht | Stand |
|---|---|---|---|
| 1 | Zeichenkette | Abteilungen in Laufreihenfolge antippen und umsortieren | eingebaut |
| 2 | Grob | Wenige große Regale (etwa 4 bis 6) mit mehreren Abteilungen | offen |
| 3 | Genau | Regale, Eingang und Kasse einzeichnen | war schon da |

## Entschieden

- Eine Abteilung darf in der Zeichenkette mehrmals vorkommen. Artikel ohne feste Stelle gehören zur ersten, ein kleiner Hinweis am Kettenglied sagt das.
- In der Zeichenkette gilt immer die eigene Reihenfolge, auch wenn „Tiefkühl zuletzt“ eingeschaltet ist.
- Umwandeln zwischen den Stufen kommt frühestens mit Stufe 2.
- Stufe 2: Zahl der Regale und ihre Abteilungen sind frei wählbar.

## So ist die Zeichenkette gebaut

Ein Markt mit `kind: 'kette'` hat keine Maße. Jeder Eintrag in `shelves` ist ein Glied mit genau einer Abteilung, die Reihenfolge ist der Weg. Fachkennungen (`Regal/Abteilung`) und `places` funktionieren wie im genauen Plan.

## Hinweise für Stufe 2

- Derselbe Editor wie „Genau“, aber mit großen Startflächen und ohne Schrägstellen und Lupe.
- Lebensmittel zuordnen: Regal antippen, Abteilung antippen, Artikel wählen (vorhandenes Fenster `shelfItems`).
- Die Grenze von 8 Abteilungen je Regal (`shelf-toggle-cat` in `app.js` und `.slice(0, 8)` in `clean()`) ist vermutlich zu knapp.
- Eine Abteilung kann je Regal nur einmal vorkommen (`clean()` entfernt Doppelte).
- Beim Umwandeln einer Zeichenkette müssten benachbarte Glieder zu Regalen werden und `places` auf die neuen Kennungen zeigen. Ab Stufe 2 wird der Weg aus der Lage berechnet, die Reihenfolge der Kette bleibt dann nicht garantiert.
