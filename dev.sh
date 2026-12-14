#!/bin/sh
# Start the game or the story editor from a Linux checkout.
set -eu
unset CDPATH
cd -P "$(dirname "$0")"

case "${1:-}" in
  cde) task=cde; shift ;;
  game) task=dev; shift ;;
  -h|--help) echo 'Usage: ./dev.sh [game|cde] [Vite options]'; exit 0 ;;
  ""|-*) task=dev ;;
  *) echo 'Usage: ./dev.sh [game|cde] [Vite options]' >&2; exit 2 ;;
esac

if ! command -v node >/dev/null || [ "$(node -p 'parseInt(process.versions.node)')" -lt 24 ]; then
  echo 'SECsim needs Node.js 24 or later.' >&2
  exit 1
fi

run_pnpm() {
  if command -v corepack >/dev/null; then
    corepack pnpm "$@"
  elif command -v pnpm >/dev/null; then
    pnpm "$@"
  else
    echo 'Install Corepack or the pnpm version listed in package.json.' >&2
    exit 1
  fi
}

if [ ! -x apps/web/node_modules/.bin/vite ]; then
  run_pnpm install --frozen-lockfile
fi
if [ "$task" = cde ]; then
  echo 'Story editor: open /cde.html?theme=local#/screenplay/01 on the local server below.'
fi
run_pnpm --filter @secsim/web run "$task" "$@"
