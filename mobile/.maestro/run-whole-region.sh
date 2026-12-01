#!/bin/sh
# Whole-region workflow on the phone: part 1 (onboarding -> body screen), an adb press on the shoulder (Maestro's taps do not reach the 3D view), part 2 (confirm -> basics -> safety -> ...).
export MSYS_NO_PATHCONV=1
M=${MAESTRO:-maestro}
IP=${METRO_IP:-192.168.18.84}
adb shell svc power stayon usb
adb shell am force-stop host.exp.exponent
adb shell am start -a android.intent.action.VIEW -d "$IP" >/dev/null 2>&1
adb shell am start -a android.intent.action.VIEW -d "exp://$IP:8081" >/dev/null
$M test --debug-output /tmp/maestro-out part1-to-body.yaml || exit 1
# a short press on the left shoulder of the body (about 52% / 29% of the screen)
for i in 1 2 3 4; do adb shell input swipe 560 696 560 696 100; adb shell sleep 2; done
$M test --debug-output /tmp/maestro-out part2-after-body.yaml
