#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
base=${BASE_URL:-http://127.0.0.1:$(bun -e 'console.log(process.env.PORT || 4000)')/channels}
password=$(bun -e 'process.stdout.write(process.env.ADMIN_PASSWORD || "")')
body=$(bun -e 'console.log(JSON.stringify({chatId:Bun.argv[1],message:Bun.argv[2]}))' -- "${1-}" "${2-Ciao da Channels}")
curl --user "admin:$password" --fail-with-body -sS -H 'Content-Type: application/json' --data-binary "$body" "${base%/}/api/telegram"
