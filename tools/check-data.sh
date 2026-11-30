#!/usr/bin/env bash
# Целостность данных: файлы на месте, архивы читаются, строки ровные.
set -euo pipefail
d=${1:?папка с данными}
test -s "$d/maps.json"
n=0; rows=0
for f in "$d"/rows/*.gz "$d"/seen/*.gz "$d"/stats/*.gz; do gzip -t "$f"; n=$((n+1)); done
for f in "$d"/rows/*.gz; do b=$(gzip -dc "$f" | wc -c); [ $((b % 15)) = 0 ] || { echo "битые строки: $f"; exit 1; }; rows=$((rows + b / 15)); done
[ "$rows" -gt 1000 ] || { echo "слишком мало драфтов: $rows"; exit 1; }
echo "данные целы: файлов $n, драфтов $rows"
