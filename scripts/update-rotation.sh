#!/usr/bin/env bash
# Скачивает текущую ротацию карт из официального API Brawl Stars
# через прокси RoyaleAPI и сохраняет в data/rotation.json.
# Ключ берётся из переменной BS_API_KEY (в GitHub это секрет).
set -euo pipefail

URL="${BS_API_URL:-https://bsproxy.royaleapi.dev/v1/events/rotation}"
OUT="${1:-data/rotation.json}"
TMP="$(mktemp)"

if [ -z "${BS_API_KEY:-}" ]; then
  echo "Нет ключа: задайте секрет BS_API_KEY" >&2
  exit 1
fi

code=$(curl -sS -m 30 -o "$TMP" -w "%{http_code}" \
  -H "Authorization: Bearer $BS_API_KEY" "$URL")

if [ "$code" != "200" ]; then
  echo "API ответил HTTP $code:" >&2
  cat "$TMP" >&2; echo >&2
  exit 1
fi

# Не затираем старый файл пустым или битым ответом.
n=$(jq 'if type=="array" then length else 0 end' "$TMP")
if [ "$n" -lt 1 ]; then
  echo "Пустой или неожиданный ответ, файл не меняю" >&2
  head -c 500 "$TMP" >&2
  exit 1
fi

mkdir -p "$(dirname "$OUT")"
jq '.' "$TMP" > "$OUT"
rm -f "$TMP"
echo "Сохранено событий: $n → $OUT"
