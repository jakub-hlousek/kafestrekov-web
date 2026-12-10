# Kafe Střekov, návrh webu s 3D hrnkem

Koncept redesignu kafestrekov.cz. Vylepšený původní web (fotka interiéru, dřevěné logo, zelené menu s cenami) s 3D šálkem, který se při scrollu otáčí, přesouvá mezi sekcemi a mění náplň.

- Statický web: `index.html`, `js/cup.js` (three.js, sestavený z `src/cup.js`), `fonts/`, `assets/`.
- Úprava 3D: `npm i && npx esbuild src/cup.js --bundle --minify --format=esm --outfile=js/cup.js`
- Polohy a natočení hrnku se nastavují v HTML atributy `data-stage`, `data-rot`, `data-tilt`, `data-spin`, `data-fit`, `data-saucer`, `data-fill`.
- 3D se načítá až po první interakci. Bez WebGL zůstane plné logo, s omezeným pohybem se hrnek neotáčí.
- Obsah v [hranatých závorkách] je potřeba doplnit.
