#!/bin/sh
set -eu
unset CDPATH
cd -- "$(dirname -- "$0")"

if [ ! -f dist/index.html ]; then
  echo 'Demo files missing. Extract the complete ZIP including dist/index.html.' >&2
  exit 1
fi
if ! command -v node >/dev/null 2>&1; then
  echo 'Install Node.js 24 or newer to run the playtest.' >&2
  exit 1
fi
exec node ./serve-private.mjs dist 5378 127.0.0.1 --local-play
