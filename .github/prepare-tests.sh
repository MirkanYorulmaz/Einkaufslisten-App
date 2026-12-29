#!/usr/bin/env bash
# Legt die Tests aus native/ in das mit prepare-android.sh vorbereitete Android-Projekt. Die veröffentlichte APK entsteht ohne diesen Schritt.
set -euo pipefail
gradle=android/app/build.gradle
package=java/io/github/mirkanyorulmaz/laufliste
for kind in test androidTest; do
  rm -rf "android/app/src/$kind"   # Beispiele aus der Vorlage
  mkdir -p "android/app/src/$kind/$package"
  cp "native/$kind/"*.java "android/app/src/$kind/$package/"
done
# Emulatoren auf GitHub laufen mit x86_64, Handys nicht
sed -i 's|^    buildTypes {|    buildTypes {\n        debug { ndk { abiFilters "x86_64" } }|' "$gradle"
grep -q 'debug { ndk { abiFilters "x86_64" } }' "$gradle"
