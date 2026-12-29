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
# Kassenbon: Die Kamera-App legt ihr Foto im eigenen Ordner der App ab, und die App darf nach einer Kamera-App suchen
sed -i 's|</paths>|    <external-files-path name="fotos" path="Pictures/" />\n</paths>|' "$paths"
grep -q '<external-files-path name="fotos"' "$paths"
sed -i 's|</manifest>|    <queries>\n        <intent>\n            <action android:name="android.media.action.IMAGE_CAPTURE" />\n        </intent>\n    </queries>\n</manifest>|' "$manifest"
grep -q 'android.media.action.IMAGE_CAPTURE' "$manifest"
# Texterkennung samt Sprachmodell liegt in der App und läuft ohne Internet. Ihre Nutzungsstatistik an Google wird abgeklemmt.
sed -i 's|^dependencies {|dependencies {\n    implementation "com.google.mlkit:text-recognition:16.0.1"|' "$gradle"
grep -q 'com.google.mlkit:text-recognition' "$gradle"
sed -i 's|<manifest |<manifest xmlns:tools="http://schemas.android.com/tools" |; s|^    </application>|        <service android:name="com.google.android.datatransport.runtime.backends.TransportBackendDiscovery" tools:node="remove" />\n    </application>|' "$manifest"
grep -q 'TransportBackendDiscovery" tools:node="remove"' "$manifest"
# ML Kit startet seine Bausteine über deren Namen. Ohne diese Regeln entfernt R8 die Konstruktoren, und kein Bon wird gelesen.
echo 'android.r8.strictFullModeForKeepRules=false' >> android/gradle.properties
echo '-keep class * implements com.google.firebase.components.ComponentRegistrar { <init>(); }' >> android/app/proguard-rules.pro
# Nur Bausteine für Handys, sonst wird die APK durch die Texterkennung unnötig groß
sed -i 's|^        versionCode|        ndk { abiFilters "arm64-v8a", "armeabi-v7a" }\n        versionCode|' "$gradle"
grep -q 'abiFilters' "$gradle"
sed -i -E "s/versionCode( =)? 1$/versionCode\1 $1/; s/versionName( =)? \"1.0\"/versionName\1 \"1.0.$1\"/" "$gradle"
grep -Eq "versionCode( =)? $1$" "$gradle"
grep -Eq "versionName( =)? \"1.0.$1\"" "$gradle"
