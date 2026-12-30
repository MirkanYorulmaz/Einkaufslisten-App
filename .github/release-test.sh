#!/usr/bin/env bash
# Startet die fertige, noch unsignierte APK auf einem Emulator und führt native/releaseTest darauf aus.
# Unterschrieben wird nur eine Kopie, mit einem Wegwerf-Schlüssel. Die Datei selbst bleibt unverändert.
# Aufruf: release-test.sh <APK> <API-Stufe> <Gerät>
set -euo pipefail
apk=$1
work=$(mktemp -d)
here=$(cd "$(dirname "$0")" && pwd)
tools=$(find "$ANDROID_HOME/build-tools" -mindepth 1 -maxdepth 1 -name '[0-9]*' | grep -E '/[0-9.]+$' | sort -V | tail -1)
platform=$(find "$ANDROID_HOME/platforms" -name android.jar | grep -E 'android-[0-9.]+/android.jar$' | sort -V | tail -1)

# Test-APK ohne Gradle bauen, sie besteht aus einer einzigen Klasse
javac -nowarn --release 11 -encoding UTF-8 -cp "$platform" -d "$work/classes" "$here/../native/releaseTest/Kurztest.java"
"$tools/d8" --release --min-api 24 --lib "$platform" --output "$work" "$work"/classes/io/github/mirkanyorulmaz/laufliste/kurztest/*.class
"$tools/aapt2" link --manifest "$here/../native/releaseTest/AndroidManifest.xml" -I "$platform" --min-sdk-version 24 --target-sdk-version 36 -o "$work/test-roh.apk"
(cd "$work" && zip -q test-roh.apk classes.dex)
"$tools/zipalign" -f 4 "$work/test-roh.apk" "$work/test.apk"

keytool -genkeypair -keystore "$work/key" -storepass wegwerf -alias test -keyalg RSA -keysize 2048 -validity 2 -dname CN=Test 2> /dev/null
cp "$apk" "$work/app.apk"
for file in app test; do "$tools/apksigner" sign --ks "$work/key" --ks-pass pass:wegwerf "$work/$file.apk"; done
if [ "${NUR_BAUEN:-}" = ja ]; then echo "$work"; exit; fi

# shellcheck source=.github/emulator.sh
source "$here/emulator.sh" "$2" "$3" google_apis
"$adb" shell getprop ro.product.cpu.abilist   # Die APK enthält nur Bausteine für Handys, der Emulator übersetzt sie
# Stürzen die Play-Dienste ab, beendet Android auch jede App, die gerade daran hängt. Die App braucht sie nicht.
"$adb" shell pm disable-user --user 0 com.google.android.gms
"$adb" install "$work/app.apk"
"$adb" install "$work/test.apk"
"$adb" shell am instrument -w io.github.mirkanyorulmaz.laufliste.kurztest/.Kurztest | tee "$work/ergebnis"
if ! grep -q 'ergebnis=BESTANDEN' "$work/ergebnis"; then
  "$adb" logcat -d -b crash | tail -100
  "$adb" logcat -d | grep -E 'ActivityManager.*(laufliste|has died|not responding)' | tail -40 || true
  "$adb" logcat -d '*:E' | tail -200
  exit 1
fi
