# velo-moovyoo

Appli web (sans compte, copie en ligne facultative) qui lit un vélo d'appartement Bluetooth. JavaScript simple, aucune dépendance, aucune étape de compilation.

- `npm start` puis http://localhost:4390 ; `?demo` simule un vélo et des données, dans une base séparée.
- `npm test` : décodage, connexion sur de faux appareils, calculs, choix des séances.
- `js/protocols.js` décode FTMS, Cycling Power, CSC, cardio, iConsole et FitShow. `js/ble.js` les essaie dans cet ordre.
- Les protocoles iConsole et FitShow ne sont pas publics : formats repris de l'observation faite par le projet qdomyos-zwift. **Pas encore vérifiés sur un vrai Moovyoo.**
- Web Bluetooth exige HTTPS (ou localhost). Changer `C` dans `sw.js` quand la liste des fichiers change.
- `js/sync.js` + `serveur/` : copie en ligne facultative, hébergée sur Vercel (dossier racine `serveur`, stockage Blob privé). Chaque séance est chiffrée sur l'appareil ; le serveur ne garde que des fichiers illisibles.
- Une clé de 256 bits, contenue dans le lien `#copie-…`, donne accès aux données. **Ne jamais la mettre dans ce dépôt.** Le serveur ne connaît que l'empreinte du jeton, dans la variable `COFFRES` (plusieurs empreintes séparées par des virgules).

## Appli pour la tablette (`android/`)

Portage natif pour une Samsung Galaxy Tab 3 8.0 (Android 4.2.2), trop ancienne pour le site. Java simple, sans Gradle ni Android Studio.

- `OUTILS=dossier CLE=cle.p12 android/construire.sh` fabrique l'APK. `OUTILS` contient r8, aapt2, apksig, android-all 4.2.2, le `framework-res.apk` de la tablette et `conscrypt/` (`classes.jar` et `lib/armeabi-v7a` tirés de conscrypt-android 2.5.2). **La clé de signature reste hors du dépôt : sans elle, plus de mise à jour possible sans désinstaller.**
- `Velo.java` : Bluetooth basse consommation par la bibliothèque Samsung de la tablette (Android 4.2 n'en a pas). Une courte recherche précède toujours la connexion, sinon la tablette tente l'ancien Bluetooth. **Recherche vérifiée ; connexion à un vrai vélo pas encore vérifiée.**
- `Nuage.java` : même copie en ligne que `js/sync.js`, donc mêmes séances sur le téléphone et la tablette. Conscrypt apporte TLS 1.2 et 1.3, `assets/racines.pem` les autorités de certification à jour. Une clé posée dans `MonVelo/cle.txt` sur la tablette est prise au démarrage, puis le fichier est effacé.
- `Route.java` et `Terrain.java` : la route 3D en OpenGL ES 2.0. `node android/outils/decor.mjs` recalcule ciels, routes, sols et arbres avec les shaders du site.
- `Calc.java` reprend les calculs du site : `android/essais/parite.sh` compare les deux, `node android/essais/chiffre.mjs` vérifie que chacun relit les copies de l'autre.
