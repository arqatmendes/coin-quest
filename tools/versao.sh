#!/bin/bash
# Troca a versão do service worker (www/sw.js) antes de publicar a versão web pelo GitHub Pages.
# Uso: tools/versao.sh   (depois: git add www/sw.js && git commit)
set -euo pipefail
cd "$(dirname "$0")/.."
v=$(date -u +%Y%m%d%H%M)
sed -i "s/^const VERSAO = '[^']*';/const VERSAO = '$v';/" www/sw.js
grep -n "^const VERSAO" www/sw.js
