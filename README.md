# Laufliste

Einkaufsliste für Android, die deinen Supermarkt kennt: Sie sortiert die Artikel so, dass du auf dem kürzesten Weg vom Eingang zur Kasse kommst.

## Was die App kann

- **Liste:** Artikel eintippen („2 Milch, 500 g Mehl“) oder eine ganze Liste einfügen. Jeder Artikel wird automatisch einer Abteilung zugeordnet. Zur Seite wischen entfernt einen Artikel samt Menge.
- **Aufräumen:** Liste, Inventar, Rezepte und Märkte lassen sich nach einer Rückfrage ganz leeren, Märkte auch einzeln löschen. „Rückgängig“ nimmt auf diesen Seiten die letzten 50 Änderungen Schritt für Schritt zurück, „Wiederholen“ stellt sie wieder her, solange die App offen bleibt.
- **Eingabe:** tippen, einfügen oder sprechen, auch ohne Kommas (`2 Milch Brot Käse`). Jeder Artikel bekommt ein Bild, für Unbekanntes gibt es eine Palette.
- **Inventar:** Alles, was der Haushalt regelmäßig braucht. Was fehlt, wird angetippt und steht auf der Einkaufsliste; nach dem Einkauf gilt es wieder als vorhanden.
- **Rezepte:** Zutaten einmal hinterlegen, mit einem Tipp auf die Liste setzen und genauso wieder herunternehmen. Einzelne Zutaten lassen sich abwählen, gleiche werden zusammengezählt. Kennt die App eine Zutat noch nicht, ordnest du sie direkt im Rezept einer Abteilung zu. Rezepte können per Link von Webseiten geladen werden, samt Bild, wenn die Seite eins anbietet. Eigene Fotos oder Screenshots lassen sich beim Bearbeiten hinzufügen. Sie lassen sich morgens, mittags und abends zuordnen, danach filtern und sortieren. Die Suche findet Rezepte nach Name und Zutat, der Filter zeigt nur Rezepte mit allen gewählten Zutaten.
- **Wochenplan:** Gerichte auf die nächsten Tage legen, die Zutaten kommen auf die Liste. Gekauftes gilt für das geplante Gericht als vorhanden.
- **Kochen:** Zubereitung Schritt für Schritt mit umgerechneten Mengen. Ganz oben stehen Rezepte, deren Zutaten du in den letzten zwei Wochen gekauft hast, mit Plus planst du sie für heute. Darunter folgen die zuletzt verwendeten.
- **Markt mit Leitfaden:** Ein paar Fragen (Eingang, Reihen, Regale, Abgleich), dann steht der Plan. Reihen lassen sich aufwischen, längs, quer oder schräg, Regale per Tippen, Schreiben oder Sprechen füllen. Zum Schluss vergleicht die App mit einer Standardliste, die sich je Marktart ändern lässt. Angefangenes bleibt liegen, und fertige Märkte lassen sich mit dem Leitfaden weiter ändern, solange der Plan nicht von Hand umgebaut wurde.
- **Märkte selbst einrichten:** Drei weitere Wege führen zum Markt. Am schnellsten geht „Reihenfolge“: Abteilungen so antippen, wie man an ihnen vorbeikommt, und am Griff umsortieren. Eine Abteilung darf mehrmals vorkommen, dann lässt sich je Stelle auswählen, welche Artikel dort stehen. „Grob“ ist ein Plan mit wenigen großen Regalen, die mehrere Abteilungen fassen. Für „Genau“ Regale, Eingang und Kasse einzeichnen, auf Wunsch ausgehend von einer Vorlage. Für Supermarkt, Discounter, Drogerie und Getränkemarkt gibt es auf allen drei Wegen eine. Am Regal selbst lässt sich auswählen, welche Artikel dort stehen, zum Beispiel bei zwei Gemüseregalen. Eine Reihenfolge lässt sich in einen groben und dieser in einen genauen Plan umwandeln. Pläne lassen sich duplizieren und als Datei teilen, zum Beispiel per WhatsApp. Wer die App hat, tippt die Datei an und importiert sie.
- **Einkauf:** Liste in Laufreihenfolge abhaken, mit Weg auf dem Plan. Ab deinem Standort wird laufend neu geplant. Es geht auch ohne Markt: Dann stehen die Artikel nur nach Abteilung sortiert da, ohne Weg und Reihenfolge. Für Supermarkt, Discounter, Drogerie und Getränkemarkt gibt es außerdem je eine typische Reihenfolge, die sich ohne Einrichten wählen lässt. Voreingestellt ist „Supermarkt“.
- **Historie:** Beim Beenden lässt sich der Einkauf übernehmen, auf Wunsch mit fotografiertem Kassenbon oder Screenshot. Die App liest den Endbetrag ab. Datum, Markt, Artikel und Betrag stehen im Reiter „Historie“ und lassen sich dort ändern. Ein Diagramm zeigt die Ausgaben je Tag, Woche, Monat oder Jahr, aufgeteilt nach Markt.
- **Teilen:** Einkaufsliste, Inventar und Rezepte (einzeln oder alle zusammen) lassen sich wie Märkte als Datei verschicken, speichern und importieren. Steht etwas doppelt da, entscheidest du: Mengen addieren oder so lassen, im Inventar deine oder die neuen Angaben, bei Rezepten deins behalten, ersetzen oder beide behalten. Der letzte Import lässt sich auch später zurücknehmen und wiederholen.

Alles bleibt auf dem Gerät. Die App braucht kein Konto. Internet nutzt sie nur, wenn du ein Rezept oder sein Bild von einer Webseite lädst; beides wird direkt vom Handy abgerufen. Kassenbons liest sie ohne Internet direkt auf dem Handy, mit der Texterkennung ML Kit von Google, die in der App steckt; deren Nutzungsstatistik wird nicht verschickt. Das Mikrofon fragt sie erst an, wenn du die Spracheingabe antippst. Das Gesprochene wertet die Spracherkennung des Handys aus, je nach Gerät auf dem Handy oder beim Anbieter (Google, Samsung).

## Wie der Weg berechnet wird

Der Markt ist ein Raster, Regale sind Hindernisse und dürfen auch schräg stehen (15°-Schritte). Die App misst alle Laufwege zwischen den benötigten Regalfächern (Dijkstra) und sucht dann die kürzeste Reihenfolge: exakt per Held-Karp, bei sehr vielen Abteilungen mit einer Näherung. Steht eine Abteilung an mehreren Stellen, wird die günstigere gewählt. Hat der Markt nur eine Reihenfolge, wird nichts berechnet, dann gilt sie, auch für Tiefkühlware. Kommt eine Abteilung mehrmals vor, gehört alles ohne feste Stelle zur ersten. Der Code dazu steht in `www/js/route.js`.

## Entwickeln

```
npm install
npm start         # App im Browser auf http://localhost:8080
npm test          # Logik
npm run test:ui   # Oberfläche in Chrome
npm run cov       # beides mit Testabdeckung, Bericht in coverage/index.html
```

Für die Oberflächentests muss Chrome installiert sein. GitHub führt alle Tests bei jeder Änderung aus und bricht unter 95 % Abdeckung (Verzweigungen 90 %) ab.

Die Android-Bausteine haben eigene Tests: `native/test` prüft sie ohne Gerät, `native/androidTest` bedient die echte App auf einem Gerät mit Berührungen, geöffneten Dateien und einem Kassenbon. GitHub startet dafür bei jedem Pull Request ein Handy (Android 14) im Emulator. Das Tablet (Android 16) läuft nur, wenn der Workflow „Gerätetest“ unter Actions von Hand gestartet wird. `native/releaseTest` prüft davor noch die fertige, verkleinerte APK: Sie muss starten, speichern und einen Kassenbon lesen. Auf dem eigenen Handy am USB-Kabel (Android SDK und Java 21 nötig, die Daten einer installierten Test-APK gehen dabei verloren):

```
npx cap add android && npx cap sync android
bash .github/prepare-android.sh 1 && bash .github/prepare-tests.sh
cd android && ./gradlew connectedDebugAndroidTest
```

| Datei | Inhalt |
| --- | --- |
| `www/js/app.js` | Oberfläche |
| `www/js/list.js` | Zustand, Rezepte, Sicherung |
| `www/js/household.js` | Vorschläge für das Inventar |
| `www/js/pictures.js`, `picture.js` | Bilder und ihre Zuordnung zu Artikeln |
| `www/js/week.js` | Tage des Wochenplans |
| `www/js/route.js` | Wegberechnung |
| `www/js/shelf.js` | Artikel einem Regal zuordnen |
| `www/js/guide.js` | Leitfaden: Markt Schritt für Schritt anlegen |
| `www/js/aisles.js` | Reihen, Regale und Gänge für den Leitfaden berechnen |
| `www/js/standard.js` | Übliche Artikel je Marktart für den Abgleich |
| `www/js/shape.js` | Lage gerader und schräger Regale |
| `www/js/webrecipe.js` | Rezepte aus Webseiten lesen (schema.org) |
| `www/js/photo.js` | Fotos zu Rezepten und Kassenbons verkleinern und auf dem Gerät speichern |
| `www/js/receipt.js` | Endbetrag aus dem gelesenen Kassenbon heraussuchen |
| `www/js/spending.js` | Historie der Einkäufe und Summen für das Diagramm |
| `www/js/share.js` | Märkte, Inventar, Liste und Rezepte teilen und importieren |
| `www/js/history.js` | Letzten Import zurücknehmen und wiederholen |
| `www/js/parse.js` | Mengen und eingefügter Text |
| `www/js/spell.js` | Tippfehler und falsche Leerzeichen |
| `www/js/catalog.js` | Abteilungen und bekannte Lebensmittel |
| `www/js/convert.js` | Reihenfolge in groben, groben in genauen Plan umwandeln |
| `www/js/templates.js` | Startpläne und Reihenfolgen für neue Märkte |

## APK

GitHub baut bei jeder Änderung an `main` eine APK. Mit den Secrets `KEYSTORE_BASE64` und `KEYSTORE_PASSWORD` (Alias `laufliste`) wird sie signiert und unter „Releases“ veröffentlicht. Ohne die Secrets entsteht eine Test-APK mit wechselndem Schlüssel; vor jeder neuen Version muss die alte dann deinstalliert werden.

Die eigenen Android-Bausteine liegen in `native/`: `DateiPlugin` verschickt und speichert Dateien und nimmt sie entgegen, wenn die App mit einer Datei geöffnet wird. `SeitePlugin` lädt Rezeptseiten, höchstens 4 MB, und ihre Bilder, höchstens 8 MB, aber nichts aus dem eigenen Netz. `BonPlugin` liest den Text auf Kassenbons. `.github/prepare-android.sh` kopiert sie in das frisch erzeugte Android-Projekt.

Schriften: Gabarito und Young Serif, beide unter der SIL Open Font License (`www/fonts`).
