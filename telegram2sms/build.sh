#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
bt=${BUILD_TOOLS:-${ANDROID_HOME:-}/build-tools/35.0.0}
jarfile=${ANDROID_JAR:-${ANDROID_HOME:-}/platforms/android-35/android.jar}
export PATH="$bt:$PATH"
mkdir -p build
work=$(mktemp -d "$PWD/build/run.XXXXXX")
mkdir -p "$work/gen" "$work/classes"
aapt2 compile --dir res -o "$work/res.zip"
aapt2 link -I "$jarfile" --manifest AndroidManifest.xml --java "$work/gen" -o "$work/base.apk" "$work/res.zip"
javac -encoding UTF-8 -source 8 -target 8 -bootclasspath "$jarfile:$bt/core-lambda-stubs.jar" -d "$work/classes" src/*.java "$work"/gen/it/channels/telegram2sms/R.java
jar cf "$work/classes.jar" -C "$work/classes" .
d8 --min-api 26 --lib "$jarfile" --output "$work" "$work/classes.jar"
(cd "$work"; aapt add base.apk classes.dex)
zipalign -f -p 4 "$work/base.apk" "$work/aligned.apk"
umask 077
if [[ ! -f debug.jks ]]; then
  keytool -genkeypair -keystore debug.jks -alias androiddebugkey -storepass android -keypass android -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=Telegram2SMS Debug"
fi
apksigner sign --ks debug.jks --ks-pass pass:android --out telegram2sms.apk "$work/aligned.apk"
apksigner verify --verbose telegram2sms.apk
chmod 644 telegram2sms.apk
