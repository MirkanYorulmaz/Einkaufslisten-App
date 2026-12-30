#!/usr/bin/env bash
# Führt auf einem Android-Emulator die Gerätetests aus. Erwartet das fertig vorbereitete Projekt in android/.
# Aufruf: device-tests.sh <API-Stufe> <Gerät>
set -euo pipefail
# shellcheck source=.github/emulator.sh
source "$(dirname "$0")/emulator.sh" "$1" "$2" aosp_atd
if ! (cd android && ./gradlew --console=plain :app:connectedDebugAndroidTest); then
  echo "::group::Meldungen der App"
  "$adb" logcat -d -s TestRunner chromium Capacitor Capacitor/Console Capacitor/Plugin AndroidRuntime | tail -400
  "$adb" shell dumpsys window | grep -E 'mCurrentFocus|mFocusedApp|Window #' || true
  "$adb" logcat -d -s ActivityManager:E WindowManager:W | tail -60
  "$adb" logcat -d | grep -E "not responding|has died|Killing .*laufliste|Process crashed|FATAL EXCEPTION" | tail -30 || true
  echo "::endgroup::"
  # Gescheiterte Tests mit Grund, damit niemand den Bericht herunterladen muss
  python3 - android/app/build/outputs/androidTest-results/connected <<'EOF'
import pathlib, sys
import xml.etree.ElementTree as ET
for file in pathlib.Path(sys.argv[1]).rglob('TEST-*.xml'):
    for case in ET.parse(file).iter('testcase'):
        for failure in case.findall('failure'):
            print(f"\nGESCHEITERT {case.get('classname')}.{case.get('name')} nach {case.get('time')} s\n{(failure.text or failure.get('message') or '')[:2500]}")
EOF
  exit 1
fi

# VORÜBERGEHEND: echte Reihenfolge, jedes Mal frisch geleert
(cd android && ./gradlew -q --console=plain :app:installDebug :app:installDebugAndroidTest)
app=io.github.mirkanyorulmaz.laufliste
bad=0
for i in $(seq 10); do
  "$adb" shell pm clear "$app" > /dev/null
  "$adb" shell am instrument -w -e class "$app.AppTest" "$app.test/androidx.test.runner.AndroidJUnitRunner" > lauf.txt || true
  if grep -q '^OK (' lauf.txt; then echo "Lauf $i gut $(grep '^Time' lauf.txt)"; else bad=$((bad + 1)); echo "Lauf $i GESCHEITERT"; grep -vE '^\s+at (android|java|org.junit|androidx)' lauf.txt | head -60; fi
done
echo "Fehler: $bad"
[ "$bad" = 0 ]
