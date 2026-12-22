#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
base=${BASE_URL:-http://127.0.0.1:$(bun -e 'console.log(process.env.PORT || 4000)')/channels}
password=$(bun -e 'process.stdout.write(process.env.ADMIN_PASSWORD || "")')
body=$(CHANNELS_TO="${1:?Indica il destinatario}" CHANNELS_SUBJECT="${2-Prova}" CHANNELS_MESSAGE="${3-Ciao da Channels}" bun -e 'console.log(JSON.stringify({to:process.env.CHANNELS_TO,subject:process.env.CHANNELS_SUBJECT,message:process.env.CHANNELS_MESSAGE}))')
curl --user "admin:$password" --fail-with-body -sS -H 'Content-Type: application/json' --data-binary "$body" "${base%/}/api/email"
