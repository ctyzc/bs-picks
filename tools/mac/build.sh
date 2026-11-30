#!/bin/zsh
# Собирает «Драфт.app» в ~/Applications (или в папку из первого аргумента).
set -e
cd "${0:A:h}"; out="${1:-$HOME/Applications}/Драфт.app"; tmp=$(mktemp -d)
mkdir -p "$tmp/a.app/Contents/MacOS"
swiftc -O -o "$tmp/a.app/Contents/MacOS/Draft" Draft.swift
cat > "$tmp/a.app/Contents/Info.plist" <<P
<?xml version="1.0" encoding="UTF-8"?><!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict><key>CFBundleExecutable</key><string>Draft</string><key>CFBundleIdentifier</key><string>local.bspicks.draft</string><key>CFBundleName</key><string>Драфт</string><key>CFBundlePackageType</key><string>APPL</string><key>CFBundleShortVersionString</key><string>1</string><key>LSMinimumSystemVersion</key><string>14.0</string><key>NSHighResolutionCapable</key><true/><key>NSLocalNetworkUsageDescription</key><string>Чтобы iPad нашёл этот Mac и передал картинку игры.</string><key>NSBonjourServices</key><array><string>_airplay._tcp</string><string>_raop._tcp</string></array></dict></plist>
P
codesign -s - --force "$tmp/a.app" 2>/dev/null
mkdir -p "${out:h}"; [ -e "$out" ] && rm -rf "$out"; mv "$tmp/a.app" "$out"; echo "$out"
