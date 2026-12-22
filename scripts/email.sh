#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
base=${BASE_URL:-http://127.0.0.1:$(bun -e 'console.log(process.env.PORT || 4000)')/channels}
password=$(bun -e 'process.stdout.write(process.env.ADMIN_PASSWORD || "")')
body=$(bun -e 'console.log(JSON.stringify({to:Bun.argv[1],subject:Bun.argv[2],message:Bun.argv[3]}))' -- "${1:?Indica il destinatario}" "${2-Prova}" "${3-Ciao da Channels}")
curl --user "admin:$password" --fail-with-body -sS -H 'Content-Type: application/json' --data-binary "$body" "${base%/}/api/email"
