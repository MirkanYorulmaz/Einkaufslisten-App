#!/usr/bin/env bash
# Passt das frisch erzeugte Android-Projekt an. Bricht ab, falls sich die Vorlage von Capacitor geändert hat.
set -euo pipefail
manifest=android/app/src/main/AndroidManifest.xml
gradle=android/app/build.gradle
paths=android/app/src/main/res/xml/file_paths.xml
# Kein Cloud-Backup, keine unverschlüsselten Verbindungen
sed -i 's/android:allowBackup="true"/android:allowBackup="false" android:usesCleartextTraffic="false"/' "$manifest"
grep -q 'android:allowBackup="false" android:usesCleartextTraffic="false"' "$manifest"
# Teilen darf nur aus dem Zwischenspeicher der App lesen, nicht aus dem ganzen Gerätespeicher
sed -i '/<external-path /d' "$paths"
grep -q '<cache-path ' "$paths"
if grep -q 'external-path' "$paths"; then exit 1; fi
# Eigene Berechtigung ist nur der Internetzugriff für Rezept-Links. Das Mikrofon bringt der Baustein für die Spracheingabe mit.
test "$(grep -c '<uses-permission' "$manifest")" = 1
# Eigener Baustein für Dateien (native/): verschicken, speichern und mit der App öffnen
code=android/app/src/main/java/io/github/mirkanyorulmaz/laufliste
test -f "$code/MainActivity.java"
cp native/*.java "$code/"
sed -i '/<\/intent-filter>/r native/intent-filter.xml' "$manifest"
test "$(grep -c '<intent-filter>' "$manifest")" = 3
sed -i -E "s/versionCode( =)? 1$/versionCode\1 $1/; s/versionName( =)? \"1.0\"/versionName\1 \"1.0.$1\"/" "$gradle"
grep -Eq "versionCode( =)? $1$" "$gradle"
grep -Eq "versionName( =)? \"1.0.$1\"" "$gradle"
