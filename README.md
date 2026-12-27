# velo-moovyoo

Appli web (sans compte, copie en ligne facultative) qui lit un vélo d'appartement Bluetooth. JavaScript simple, aucune dépendance, aucune étape de compilation.

- `npm start` puis http://localhost:4390 ; `?demo` simule un vélo et des données, dans une base séparée.
- `npm test` : décodage, connexion sur de faux appareils, calculs, choix des séances.
- `js/protocols.js` décode FTMS, Cycling Power, CSC, cardio, iConsole et FitShow. `js/ble.js` les essaie dans cet ordre.
- Les protocoles iConsole et FitShow ne sont pas publics : formats repris de l'observation faite par le projet qdomyos-zwift. **Pas encore vérifiés sur un vrai Moovyoo.**
- Web Bluetooth exige HTTPS (ou localhost). Changer `C` dans `sw.js` quand la liste des fichiers change.
- `js/sync.js` + `serveur/` : copie en ligne facultative, hébergée sur Vercel (dossier racine `serveur`, stockage Blob privé). Chaque séance est chiffrée sur l'appareil ; le serveur ne garde que des fichiers illisibles.
- Une clé de 256 bits, contenue dans le lien `#copie-…`, donne accès aux données. **Ne jamais la mettre dans ce dépôt.** Le serveur ne connaît que l'empreinte du jeton, dans la variable `COFFRES` (plusieurs empreintes séparées par des virgules).
