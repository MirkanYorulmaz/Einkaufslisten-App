#!/usr/bin/env bash
# Startet einen Android-Emulator und wartet, bis er bereit ist. Er endet mit dem aufrufenden Skript.
# Aufruf: source emulator.sh <API-Stufe> <Gerät> <Abbild>, danach steht $adb bereit
# Abbild: aosp_atd ist für Tests gebaut und hat keine Hintergrunddienste, google_apis kann zusätzlich ARM-APKs ausführen
api=$1 device=$2 kind=$3
# Der Emulator will über 7 GB frei haben. Auf den Testrechnern von GitHub liegen große Programme, die wir nicht brauchen.
if [ "${GITHUB_ACTIONS:-}" = true ]; then
  sudo rm -rf /usr/share/dotnet /usr/share/swift /opt/ghc /usr/local/.ghcup /usr/local/share/powershell
  df -h "$HOME" | tail -1
fi
image="system-images;android-$api;$kind;x86_64"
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
# Der Emulator stockt gern. Ohne das würde aus einem Antippen, dessen Loslassen spät ankommt, ein langes Drücken, und nichts passiert.
"$adb" shell settings put secure long_press_timeout 10000
"$adb" shell settings put global hide_error_dialogs 1   # „System reagiert nicht“ nach dem ersten Start läge sonst über der App
"$adb" shell input keyevent KEYCODE_WAKEUP
"$adb" shell wm dismiss-keyguard
"$adb" logcat -G 8M
