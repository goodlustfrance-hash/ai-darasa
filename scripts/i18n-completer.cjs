#!/usr/bin/env node
// ============================================================
// Verse de nouvelles traductions dans les dictionnaires intégrés.
//
//   node scripts/i18n-completer.cjs <fichier.json>
//
// Le fichier donné a cette forme :
//   { "Phrase française": { "en": "…", "es": "…", "pt": "…", "ar": "…" }, … }
//
// Le script fait trois choses, dans cet ordre :
//   1. il relit le code (comme i18n-extraire.cjs) ;
//   2. il ajoute les traductions fournies ;
//   3. il retire des dictionnaires les phrases que le code n'emploie plus.
//
// Sans argument, il ne fait que le ménage. Il termine en disant ce qui reste
// à traduire, langue par langue.
// ============================================================

const fs = require("fs");
const path = require("path");
const { extraire } = require("./i18n-extraire.cjs");

const DOSSIER = path.resolve(__dirname, "..", "lib", "i18n-natif");
const LANGUES = ["en", "es", "pt", "ar"];

const releve = extraire();
fs.writeFileSync(
  path.join(DOSSIER, "source.json"),
  JSON.stringify(
    { phrases: releve.phrases, modeles: releve.modeles.map((m) => ({ cle: m.cle, simple: m.simple, trous: m.trous })) },
    null,
    1
  ) + "\n"
);
const cles = releve.phrases.concat(releve.modeles.map((m) => m.cle));

const apports = {};
for (const fichier of process.argv.slice(2)) {
  Object.assign(apports, JSON.parse(fs.readFileSync(fichier, "utf8")));
}

let manque = 0;
for (const lang of LANGUES) {
  const chemin = path.join(DOSSIER, `${lang}.json`);
  const ancien = fs.existsSync(chemin) ? JSON.parse(fs.readFileSync(chemin, "utf8")) : {};
  for (const cle of Object.keys(apports)) {
    if (typeof apports[cle]?.[lang] === "string" && apports[cle][lang].trim()) ancien[cle] = apports[cle][lang].trim();
  }
  const suite = {};
  const absentes = [];
  for (const cle of cles) {
    if (ancien[cle]) suite[cle] = ancien[cle];
    else absentes.push(cle);
  }
  // Une entrée par ligne : un changement de traduction se lit dans un diff.
  fs.writeFileSync(chemin, JSON.stringify(suite, null, 0).replace(/","/g, '",\n"') + "\n");
  manque += absentes.length;
  console.log(`${lang} : ${Object.keys(suite).length} entrées, ${absentes.length} sans traduction`);
  for (const cle of absentes.slice(0, 30)) console.log("   ·", cle);
}
process.exit(manque ? 1 : 0);
