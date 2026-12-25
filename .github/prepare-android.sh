#!/usr/bin/env bash
# Passt das frisch erzeugte Android-Projekt an. Bricht ab, falls sich die Vorlage von Capacitor geändert hat.
set -euo pipefail
manifest=android/app/src/main/AndroidManifest.xml
gradle=android/app/build.gradle
sed -i 's/android:allowBackup="true"/android:allowBackup="false"/' "$manifest"
grep -q 'android:allowBackup="false"' "$manifest"
sed -i -E "s/versionCode( =)? 1$/versionCode\1 $1/; s/versionName( =)? \"1.0\"/versionName\1 \"1.0.$1\"/" "$gradle"
grep -Eq "versionCode( =)? $1$" "$gradle"
grep -Eq "versionName( =)? \"1.0.$1\"" "$gradle"
