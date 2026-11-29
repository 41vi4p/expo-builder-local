#!/bin/sh
# Stand-in for the real ebl CLI, used only by ebl-mcp.test.mjs.
case "$1" in
  --version) echo "ebl 9.9.9" ;;
  build)
    echo "Phase: install" >&2
    if [ "$EXPO_TOKEN" = "slow" ]; then exec sleep 30; fi
    sleep 0.4
    if [ "$EXPO_TOKEN" = "bad" ]; then echo '{"success":false,"error":"boom"}'; exit 1; fi
    echo "token=$EXPO_TOKEN" >&2
    echo "{\"success\":true,\"artifact\":\"$2/ebl_builds/v1-build1/app.apk\",\"args\":\"$*\"}" ;;
  slow) sleep 30 ;;
  clean) echo "clean args: $*" ;;
  *) echo "unhandled: $*"; exit 3 ;;
esac
