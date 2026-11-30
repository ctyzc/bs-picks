#!/usr/bin/env bash
# Восстановление данных из копии: tools/restore.sh <ГГГГ-ММ-ДД|latest> [ветка, по умолчанию data-restore]
# В боевую ветку data пишет только с CONFIRM=yes, прежнее состояние перед этим сохраняется в data-before-restore.
set -euo pipefail
day=${1:?дата или latest}; branch=${2:-data-restore}; repo=${REPO:-ctyzc/bs-picks}
here=$(cd "$(dirname "$0")" && pwd); tmp=$(mktemp -d)
if [ "$day" = latest ]; then name=$(gh release view data-backup -R "$repo" --json assets --jq '[.assets[].name|select(startswith("data-2"))]|sort|last'); else name="data-$day.tar.gz"; fi
gh release download data-backup -R "$repo" -p "$name" -D "$tmp"
mkdir "$tmp/d" && tar xzf "$tmp/$name" -C "$tmp/d" && bash "$here/check-data.sh" "$tmp/d"
url="https://github.com/$repo.git"
if [ "$branch" = data ]; then
  [ "${CONFIRM:-}" = yes ] || { echo "Для боевой ветки нужен CONFIRM=yes"; exit 1; }
  git clone -q --depth 1 -b data "$url" "$tmp/old" && git -C "$tmp/old" push -q -f origin data:data-before-restore
fi
cd "$tmp/d" && git init -q -b "$branch" && git add -A && git -c user.name=ctyzc -c user.email=228584106+ctyzc@users.noreply.github.com commit -q -m "восстановлено из $name" && git push -q -f "$url" "$branch"
echo "восстановлено из $name в ветку $branch"
