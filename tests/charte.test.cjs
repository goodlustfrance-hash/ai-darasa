const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

// ============================================================
// La charte du site public ne doit pas être masquée par un bloqueur de
// publicité.
//
// C'est arrivé : toutes les classes commençaient par « ad- » (pour AI
// Darasa). Les listes de blocage masquent d'office `.ad-section`, `.ad-btn`,
// `.ad-module`, `.ad-note`… Chez un visiteur équipé d'un bloqueur — c'est-à-
// dire chez beaucoup — la page d'accueil perdait toutes ses sections et tous
// ses boutons, sans la moindre erreur, et s'affichait parfaitement partout
// ailleurs.
//
//   node --test tests/charte.test.cjs
// ============================================================

const RACINE = path.resolve(__dirname, "..");

/** Débuts de nom que les bloqueurs prennent pour de la publicité. */
const SUSPECTS = /^(ad|ads|adv|advert|advertisement|sponsor|sponsored|banner-ad|promo-ad|pub)([-_]|$)/i;

function fichiers(dossier, extensions, sortie = []) {
  for (const e of fs.readdirSync(dossier, { withFileTypes: true })) {
    const chemin = path.join(dossier, e.name);
    if (e.isDirectory()) {
      if (e.name !== "node_modules" && !e.name.startsWith(".")) fichiers(chemin, extensions, sortie);
    } else if (extensions.some((x) => e.name.endsWith(x))) {
      sortie.push(chemin);
    }
  }
  return sortie;
}

test("aucune classe CSS ne commence comme une publicité", () => {
  const fautives = [];
  for (const f of fichiers(path.join(RACINE, "components"), [".css"]).concat(fichiers(path.join(RACINE, "app"), [".css"]))) {
    // Sans les commentaires : celui qui met en garde cite justement ces noms.
    const css = fs.readFileSync(f, "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
    for (const m of css.matchAll(/\.(-?[_a-zA-Z][\w-]*)/g)) {
      if (SUSPECTS.test(m[1])) fautives.push(`${path.relative(RACINE, f)} : .${m[1]}`);
    }
  }
  assert.deepEqual(Array.from(new Set(fautives)).slice(0, 10), []);
});

test("aucun className ni id du balisage ne commence comme une publicité", () => {
  const fautifs = [];
  for (const dossier of ["app", "components"]) {
    for (const f of fichiers(path.join(RACINE, dossier), [".tsx"])) {
      const code = fs.readFileSync(f, "utf8");
      for (const m of code.matchAll(/(?:className|id)=(?:"([^"]*)"|\{`([^`]*)`\})/g)) {
        for (const nom of (m[1] ?? m[2]).split(/\s+/)) {
          if (SUSPECTS.test(nom)) fautifs.push(`${path.relative(RACINE, f)} : ${nom}`);
        }
      }
    }
  }
  assert.deepEqual(Array.from(new Set(fautifs)).slice(0, 10), []);
});
