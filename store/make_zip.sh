#!/bin/sh
# Builds the Chrome Web Store upload: only the files the extension needs.
set -e
cd "$(dirname "$0")/.."
V=$(python3 -c "import json;print(json.load(open('manifest.json'))['version'])")
rm -f "store/penmark-$V.zip"
zip -qr -X "store/penmark-$V.zip" manifest.json _locales icons src
echo "store/penmark-$V.zip"
