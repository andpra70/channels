#!/bin/sh
set -eu
if [ "$#" -ne 2 ]; then
  echo "Uso: $0 NUMERO 'Testo SMS'" >&2
  exit 2
fi
cd "$(dirname "$0")/.."
base=${BASE_URL:-http://127.0.0.1:$(bun -e 'console.log(process.env.PORT || 4000)')/channels}
auth=$(bun -e 'process.stdout.write(Buffer.from("admin:" + (process.env.ADMIN_PASSWORD || "")).toString("base64"))')
body=$(CHANNELS_TO="$1" CHANNELS_MESSAGE="$2" bun -e 'console.log(JSON.stringify({to:process.env.CHANNELS_TO,message:process.env.CHANNELS_MESSAGE}))')
printf 'header = "Authorization: Basic %s"\n' "$auth" |
  curl --config - --fail-with-body -sS -H 'Content-Type: application/json' \
    --data-binary "$body" --write-out '\n' "${base%/}/api/telegram/sms"
