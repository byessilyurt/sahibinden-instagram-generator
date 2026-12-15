#!/bin/sh
# Builds extension.zip for the Chrome Web Store (manifest at the zip root, no dev files).
set -eu
cd "$(dirname "$0")/../extension"
out=../extension.zip
rm -f "$out"
zip -qr "$out" . -x 'dev/*' '.DS_Store' '*/.DS_Store'
echo "Built extension.zip (version $(sed -n 's/.*"version": "\(.*\)".*/\1/p' manifest.json))"
unzip -l "$out" | tail -1
