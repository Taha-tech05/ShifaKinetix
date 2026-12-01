#!/bin/sh
# Usage: ./run.sh whole-region.yaml  (Metro running, phone unlocked and plugged in; MAESTRO=path to the maestro CLI)
export MSYS_NO_PATHCONV=1
IP=${METRO_IP:-192.168.18.84}
adb shell svc power stayon usb
adb shell am force-stop host.exp.exponent
adb shell am start -a android.intent.action.VIEW -d "exp://$IP:8081" >/dev/null
${MAESTRO:-maestro} test --debug-output /tmp/maestro-out "$@"
