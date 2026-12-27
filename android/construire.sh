#!/bin/sh
# Fabrique l'APK sans Android Studio. OUTILS : r8, aapt2, apksig, android-all 4.2.2, conscrypt (classes.jar et lib/armeabi-v7a de conscrypt-android 2.5.2) et le framework-res.apk de la tablette. CLE : fichier .p12 hors du dépôt, mot de passe dans $CLE.mdp
# Usage : OUTILS=dossier CLE=cle.p12 ./construire.sh [dossier du projet] [sortie.apk]
set -e; ICI=$(cd "$(dirname "$0")" && pwd); P=${1:-$ICI}; SORTIE=${2:-$OUTILS/velo.apk}; B=$(mktemp -d); mkdir -p $B/stubs $B/cls $B/dex $B/sign
ALL=$(ls $OUTILS/android-all-*.jar); R8=$(ls $OUTILS/r8-*.jar); SIG=$(ls $OUTILS/apksig-*.jar); TLS=$OUTILS/conscrypt
javac -nowarn -Xlint:-options --release 8 -cp $ALL -d $B/stubs $(find $ICI/stubs -name '*.java')
javac -nowarn -Xlint:-options --release 8 -encoding UTF-8 -cp $ALL:$B/stubs:$TLS/classes.jar -d $B/cls $(find $P/src -name '*.java')
java -cp $R8 com.android.tools.r8.D8 --release --min-api 17 --lib $ALL --classpath $B/stubs --output $B/dex $TLS/classes.jar $(find $B/cls -name '*.class')
RES=; if [ -d $P/res ]; then $OUTILS/aapt/aapt2 compile --dir $P/res -o $B/res.zip; RES=$B/res.zip; fi
AS=; [ -d $P/assets ] && AS="-A $P/assets"
$OUTILS/aapt/aapt2 link -I $OUTILS/framework-res.apk --manifest $P/AndroidManifest.xml --min-sdk-version 17 --target-sdk-version 17 $AS -o $B/a.apk $RES
(cd $B/dex && zip -q $B/a.apk classes.dex); (cd $TLS && zip -qr $B/a.apk lib)
javac -cp $SIG -d $B/sign $ICI/outils/Signer.java; java -cp $SIG:$B/sign Signer $CLE "$(cat $CLE.mdp)" $B/a.apk $SORTIE; ls -l $SORTIE
