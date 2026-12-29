#!/usr/bin/env bash
# Startet einen Android-Emulator und führt darauf die Gerätetests aus. Erwartet das fertig vorbereitete Projekt in android/.
# Aufruf: device-tests.sh <API-Stufe> <Gerät>
set -euo pipefail
api=$1 device=$2
image="system-images;android-$api;google_apis;x86_64"
tools="$ANDROID_HOME/cmdline-tools/latest/bin"
yes | "$tools/sdkmanager" --licenses > /dev/null || true
"$tools/sdkmanager" --install platform-tools emulator "$image" > /dev/null
export ANDROID_AVD_HOME="$HOME/.android/avd"
mkdir -p "$ANDROID_AVD_HOME"
echo no | "$tools/avdmanager" create avd --force --name test --package "$image" --device "$device"
"$ANDROID_HOME/emulator/emulator" -avd test -no-window -no-audio -no-boot-anim -no-snapshot -no-metrics -gpu swiftshader_indirect -memory 3072 > emulator.log 2>&1 &
emulator=$!
trap 'kill "$emulator" 2> /dev/null || true' EXIT
adb="$ANDROID_HOME/platform-tools/adb"
# shellcheck disable=SC2016
if ! timeout 420 "$adb" wait-for-device shell 'while [ "$(getprop sys.boot_completed)" != 1 ]; do sleep 2; done'; then
  tail -50 emulator.log
  exit 1
fi
for scale in window_animation_scale transition_animation_scale animator_duration_scale; do "$adb" shell settings put global "$scale" 0; done
"$adb" shell settings put global hide_error_dialogs 1   # „System reagiert nicht“ nach dem ersten Start läge sonst über der App
"$adb" shell input keyevent KEYCODE_WAKEUP
"$adb" shell wm dismiss-keyguard
"$adb" logcat -G 8M
if ! (cd android && ./gradlew --console=plain :app:connectedDebugAndroidTest); then
  echo "::group::Meldungen der App"
  "$adb" logcat -d -s TestRunner chromium Capacitor Capacitor/Console Capacitor/Plugin AndroidRuntime | tail -400
  "$adb" shell dumpsys window | grep -E 'mCurrentFocus|mFocusedApp|Window #' || true
  "$adb" logcat -d -s ActivityManager:E WindowManager:W | tail -60
  echo "::endgroup::"
  # Gescheiterte Tests mit Grund, damit niemand den Bericht herunterladen muss
  python3 - android/app/build/outputs/androidTest-results/connected <<'EOF'
import pathlib, sys
import xml.etree.ElementTree as ET
for file in pathlib.Path(sys.argv[1]).rglob('TEST-*.xml'):
    for case in ET.parse(file).iter('testcase'):
        for failure in case.findall('failure'):
            print(f"\nGESCHEITERT {case.get('classname')}.{case.get('name')} nach {case.get('time')} s\n{(failure.text or '')[:2500]}")
EOF
  exit 1
fi
