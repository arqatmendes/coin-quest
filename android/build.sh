#!/bin/bash
# Gera o CoinQuest.apk sem Gradle (aapt2 + javac + dx + apksigner), como o Comelança.
# Requer (Debian/Ubuntu): apt-get install android-sdk dalvik-exchange, e a plataforma Android 34 (abaixo)
set -euo pipefail
cd "$(dirname "$0")"
SDK=/usr/lib/android-sdk; BT=$SDK/build-tools/debian; JAR=$SDK/platforms/android-34/android.jar
# a plataforma 34 (biometria) não vem nos pacotes do Debian: baixe platform-34-ext7_r03.zip do repositório oficial
# (https://dl.google.com/android/repository/) e copie android-34/android.jar para $SDK/platforms/android-34/
[ -f "$JAR" ] || { echo "ERRO: falta $JAR (veja o comentário no build.sh)"; exit 1; }
DX=$BT/dx; [ -x "$DX" ] || DX=$(command -v dx)
# versão: data e hora do build (AAMMDDHH, sempre maior que a anterior) e nome legível
VERSION_CODE=${VERSION_CODE:-$(date +%y%m%d%H)}
VERSION_NAME=${VERSION_NAME:-2.$(date +%y%m%d)}
KS_PASS=${KS_PASS:-coinquest}
# sem a chave de assinatura original, o APK novo não instala por cima do antigo (e reinstalar apaga os dados)
if [ ! -f coinquest.keystore ] && [ "${NEW_KEYSTORE:-0}" != "1" ]; then
  echo "ERRO: android/coinquest.keystore não encontrado. Copie a chave guardada para esta pasta."
  echo "      Para criar uma chave NOVA de propósito (o app terá de ser reinstalado): NEW_KEYSTORE=1 $0"
  exit 1
fi
rm -rf build && mkdir -p build/{res,gen,obj,dex,apk/assets}
cp -r ../www build/apk/assets/www
rm -f build/apk/assets/www/sw.js   # no Android o app já vem instalado: sem service worker
# valores pessoais embutidos só no APK (o arquivo não vai para o GitHub)
if [ -f config.local.json ]; then
  python3 -c 'import json,sys; c=json.load(open("config.local.json")); print("/* gerado pelo build.sh a partir de android/config.local.json */\nwindow.COIN_QUEST_CONFIG = " + json.dumps(c, ensure_ascii=False) + ";")' > build/apk/assets/www/js/config.js
  echo "config.local.json embutido no APK"
else
  echo "AVISO: sem android/config.local.json; o APK pedirá Client ID e Item IDs na tela ⚙"
fi
$BT/aapt2 compile --dir res -o build/res/res.zip
$BT/aapt2 link -I $JAR --manifest AndroidManifest.xml --min-sdk-version 23 --target-sdk-version 34 \
  --version-code $VERSION_CODE --version-name $VERSION_NAME --replace-version -A build/apk/assets \
  --java build/gen -o build/unsigned.apk build/res/res.zip
javac -nowarn -Xlint:-options -source 8 -target 8 -bootclasspath $JAR -cp $JAR -d build/obj $(find src build/gen -name '*.java') \
  || { echo "ERRO: falha ao compilar o Java"; exit 1; }
$DX --dex --min-sdk-version=23 --output=build/dex/classes.dex build/obj
(cd build/dex && zip -q ../unsigned.apk classes.dex)
$BT/zipalign -f -p 4 build/unsigned.apk build/aligned.apk
[ -f coinquest.keystore ] || keytool -genkeypair -keystore coinquest.keystore -storepass "$KS_PASS" -keypass "$KS_PASS" \
  -alias coinquest -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=Coin Quest, O=Pessoal, C=BR" >/dev/null 2>&1
KS_PASS="$KS_PASS" $BT/apksigner sign --ks coinquest.keystore --ks-pass env:KS_PASS --key-pass env:KS_PASS --out ../CoinQuest.apk build/aligned.apk
$BT/apksigner verify --print-certs ../CoinQuest.apk | head -2
ls -la ../CoinQuest.apk; echo "versão $VERSION_NAME (código $VERSION_CODE)"
