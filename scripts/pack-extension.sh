#!/usr/bin/env bash
# Gera public/reel-extension.zip a partir da pasta extension/.
# Correr sempre que a extensão mudar (o teste `npm test` avisa se esquecer).
set -euo pipefail
cd "$(dirname "$0")/.."
rm -f public/reel-extension.zip
( cd extension && zip -q -X -r ../public/reel-extension.zip manifest.json background.js content-reel.js content-x.js README.md )
echo "public/reel-extension.zip atualizado"
