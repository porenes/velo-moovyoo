#!/bin/sh
# Compare le calcul de l'appli Android à celui du site, sur la même suite de séances inventées.
cd "$(dirname "$0")"; B=$(mktemp -d); T=1798380000000; javac -encoding UTF-8 -d $B ../src/fr/monvelo/Calc.java Parite.java && java -Dstdout.encoding=UTF-8 -cp $B fr.monvelo.Parite $T > $B/java.txt && node parite.mjs $T > $B/js.txt && diff $B/java.txt $B/js.txt && echo "identique sur $(wc -l < $B/js.txt) lignes"
