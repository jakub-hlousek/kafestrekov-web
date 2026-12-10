# Kafe Střekov, návrh webu s 3D hrnkem

Koncept redesignu kafestrekov.cz. Vylepšený původní web (fotka interiéru, dřevěné logo, zelené menu s cenami) s 3D šálkem, který se při scrollu otáčí, přesouvá mezi sekcemi a mění náplň.

- Statický web: `index.html`, `js/seq.js` (přehrávač snímků + Lenis, sestavený z `src/seq.js`), `img/seq/` (snímky šálku), `fonts/`, `assets/`.
- Šálek je série snímků z Blenderu (`blender/`): `cup.py` a `parts.py` staví model, `render.py` renderuje 72 snímků na náplň (Cycles), `convert.py` je ořízne a převede do WebP. Sestavení přehrávače: `npm i && npx esbuild src/seq.js --bundle --minify --format=esm --outfile=js/seq.js`
- Polohy a natočení hrnku se nastavují v HTML atributy `data-stage`, `data-rot`, `data-tilt`, `data-spin`, `data-fit`, `data-saucer`, `data-fill`.
- Snímky se načítají po částech: úvod čeká jen na klíčové snímky kávy, ostatní náplně se dotahují na pozadí. S omezeným pohybem se šálek neotáčí.
- Obsah v [hranatých závorkách] je potřeba doplnit.
