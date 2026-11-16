const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const ts = require("typescript");

// ============================================================
// Traduction de l'interface : le moteur, le relevé des phrases, et
// l'intégrité des quatre dictionnaires livrés avec le site.
//
//   node --test tests/i18n.test.cjs
//
// Si le dernier groupe échoue après une modification d'écran, c'est qu'une
// phrase a été ajoutée ou changée sans être traduite :
//
//   npm run i18n:extraire     met à jour la liste des phrases
//   npm run i18n:verifier     dit lesquelles manquent, langue par langue
// ============================================================

const RACINE = path.resolve(__dirname, "..");

function charger(fichier) {
  const source = ts.transpileModule(fs.readFileSync(path.join(RACINE, fichier), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const module = { exports: {} };
  vm.runInThisContext(`(function(require,module,exports){${source}\n})`, { filename: fichier })(
    require,
    module,
    module.exports
  );
  return module.exports;
}

const { compiler, traduire, trousDe } = charger("lib/i18n-natif/moteur.ts");
const { extraire, texteJsx } = require("../scripts/i18n-extraire.cjs");

const LANGUES = ["en", "es", "pt", "ar"];
const lire = (nom) => JSON.parse(fs.readFileSync(path.join(RACINE, "lib", "i18n-natif", nom), "utf8"));

// ── Le moteur ────────────────────────────────────────────────────────────

test("une phrase fixe se traduit, espaces de bord ignorés", () => {
  const d = compiler({ "Créer une formation": "Create a course" });
  assert.equal(traduire(d, "Créer une formation"), "Create a course");
  assert.equal(traduire(d, "  Créer une formation\n"), "Create a course");
});

test("une phrase inconnue rend null, jamais le texte d'origine", () => {
  const d = compiler({ Enregistrer: "Save" });
  assert.equal(traduire(d, "Enregistrer sous"), null);
  assert.equal(traduire(d, "   "), null);
});

test("identique dans la langue cible n'est pas inconnu", () => {
  const d = compiler({ Module: "Module" });
  assert.equal(traduire(d, "Module"), "Module");
});

test("un modèle replace ses trous dans l'ordre de la langue", () => {
  const d = compiler({ "Leçon {0#} sur {1#}": "{1} lessons, this is number {0}" });
  assert.equal(traduire(d, "Leçon 3 sur 12"), "12 lessons, this is number 3");
});

test("un trou numérique refuse un texte : un titre saisi n'est pas un compteur", () => {
  const d = compiler({ "{0#} leçons": "{0} lessons" });
  assert.equal(traduire(d, "12 leçons"), "12 lessons");
  assert.equal(traduire(d, "1 250 leçons"), "1 250 lessons");
  assert.equal(traduire(d, "Mes leçons"), null);
  assert.equal(traduire(d, "Toutes les leçons"), null);
});

test("un trou à choix fermé n'accepte que ses valeurs", () => {
  const d = compiler({ "{0#} place{1:s|} restante{2:s|}": "{0} seat{1} left" });
  assert.equal(traduire(d, "1 place restante"), "1 seat left");
  assert.equal(traduire(d, "4 places restantes"), "4 seats left");
  assert.equal(traduire(d, "4 placex restantes"), null);
});

test("le choix le plus long est essayé d'abord", () => {
  const d = compiler({ "{0#} bloc{1:s n'ont| n'a} pas de voix": "{0}: no voice-over" });
  assert.equal(traduire(d, "3 blocs n'ont pas de voix"), "3: no voice-over");
  assert.equal(traduire(d, "1 bloc n'a pas de voix"), "1: no voice-over");
});

test("un trou peut être omis par la traduction", () => {
  const d = compiler({ "{0#} formation{1:s|} publiée{2:s|}": "الدورات المنشورة: {0}" });
  assert.equal(traduire(d, "5 formations publiées"), "الدورات المنشورة: 5");
});

test("une valeur capturée, connue du dictionnaire, est traduite à son tour", () => {
  const d = compiler({
    "{0} {1:par an|par mois} — prochaine échéance le {2}.": "{0} {1} — next payment on {2}.",
    "par mois": "per month",
    "par an": "per year",
  });
  assert.equal(traduire(d, "29 € par mois — prochaine échéance le 01/12/2026."), "29 € per month — next payment on 01/12/2026.");
});

test("une valeur inconnue passe telle quelle — un nom reste un nom", () => {
  const d = compiler({ "Compte rattaché à {0}": "Account linked to {0}" });
  assert.equal(traduire(d, "Compte rattaché à Académie Awa"), "Account linked to Académie Awa");
});

test("le modèle le plus précis l'emporte", () => {
  const d = compiler({
    "Module {0}": "Module {0}",
    "Module {0#} · {1}": "Unit {0} · {1}",
  });
  assert.equal(traduire(d, "Module 2 · Sécurité"), "Unit 2 · Sécurité");
});

test("la phrase fixe passe avant tout modèle", () => {
  const d = compiler({ "{0} en place": "{0} in place", "Mise en place": "Setup" });
  assert.equal(traduire(d, "Mise en place"), "Setup");
});

test("le dernier dictionnaire l'emporte : l'intégré corrige celui de la base", () => {
  const d = compiler({ Tarifs: "Rates (IA)" }, { Tarifs: "Pricing" });
  assert.equal(traduire(d, "Tarifs"), "Pricing");
});

test("trois lettres ne suffisent pas à un trou libre : « sur mesure » n'est pas un compteur", () => {
  const d = compiler({ "sur {0}": "of {0}", "sur {0#}": "of {0}", sur: "of" });
  assert.equal(traduire(d, "sur mesure"), null);
  assert.equal(traduire(d, "sur 12"), "of 12");
  assert.equal(traduire(d, "sur"), "of");
});

test("un modèle qui ne tient qu'à un mot refuse une longue valeur", () => {
  const d = compiler({ "{0} module{1:s|}": "{0} módulo{1}", "pour {0}": "para {0}" });
  assert.equal(traduire(d, "3 modules"), "3 módulos");
  assert.equal(traduire(d, "pour Académie Awa"), "para Académie Awa");
  assert.equal(traduire(d, "+ Cours court : 3 modules, 2 leçons par module"), null);
});

test("un modèle sans texte fixe est refusé : il avalerait tout", () => {
  const d = compiler({ "{0} {1}": "{1} {0}", "{0}": "x" });
  assert.equal(d.modeles.length, 0);
  assert.equal(traduire(d, "Awa Diop"), null);
});

test("les caractères spéciaux d'une phrase ne cassent pas le modèle", () => {
  const d = compiler({ "Fichier trop volumineux ({0}, maximum {1}). [?]": "File too large ({0}, max {1}). [?]" });
  assert.equal(traduire(d, "Fichier trop volumineux (25 Mo, maximum 20 Mo). [?]"), "File too large (25 Mo, max 20 Mo). [?]");
});

test("un « $ » dans une traduction reste un « $ »", () => {
  const d = compiler({ "Lancer — environ {0}": "Start — about $& {0}" });
  assert.equal(traduire(d, "Lancer — environ 0,64 $"), "Start — about $& 0,64 $");
});

test("un texte sur plusieurs lignes se traduit ligne par ligne — tout ou rien", () => {
  const d = compiler({ "Vos données servent à :": "Your data is used to:", "• Gérer votre compte": "• Manage your account" });
  assert.equal(traduire(d, "Vos données servent à :\n• Gérer votre compte"), "Your data is used to:\n• Manage your account");
  assert.equal(traduire(d, "Vos données servent à :\n• Autre chose"), null);
});

test("une valeur glissée en minuscule retrouve son entrée à majuscule", () => {
  const d = compiler({ "Notre équipe vous répond {0}.": "Our team replies {0}.", "Sous 24h ouvrées": "Within 24 business hours" });
  assert.equal(traduire(d, "Notre équipe vous répond sous 24h ouvrées."), "Our team replies within 24 business hours.");
});

test("une date en toutes lettres est récrite dans la langue", () => {
  const d = compiler({ "Modifié le {0}": "Edited on {0}" });
  d.langue = "en";
  assert.equal(traduire(d, "15 janvier 2026"), "January 15, 2026");
  assert.equal(traduire(d, "Modifié le 1er mars 2026"), "Edited on March 1, 2026");
  d.memo.clear();
  d.langue = "es";
  assert.equal(traduire(d, "15 janvier 2026"), "15 de enero de 2026");
});

test("trousDe ramène la notation de la clé à celle de la sortie", () => {
  assert.deepEqual(trousDe("{0#} leçon{1:s|} sur {2}"), ["{0}", "{1}", "{2}"]);
});

// ── Le relevé ────────────────────────────────────────────────────────────

test("le texte du balisage est lu comme React le rend", () => {
  assert.equal(texteJsx("\n      Le français est la langue source.\n      Les autres suivent.\n    "), "Le français est la langue source. Les autres suivent.");
  assert.equal(texteJsx("l&apos;IA &amp; vous"), "l'IA & vous");
  assert.equal(texteJsx(" bord conservé "), " bord conservé ");
});

const releve = extraire();

test("le relevé trouve les phrases des écrans, des attributs et des réponses d'API", () => {
  const fixes = new Set(releve.phrases);
  for (const attendue of [
    "Créer un clip par IA", // texte entre deux balises
    "Que doit montrer le clip ?", // idem, dans un libellé
    "Décrivez ce que le clip doit montrer.", // message d'erreur d'une route d'API
    "ou", // un mot seul, mais écrit dans le balisage
  ]) {
    assert.ok(fixes.has(attendue), `absente du relevé : ${attendue}`);
  }
});

test("le relevé écarte le code, les classes et les consignes données à l'IA", () => {
  for (const p of releve.phrases) {
    assert.ok(!/^(flex|grid|absolute|relative) /.test(p), `classes CSS relevées : ${p}`);
    assert.ok(!/^https?:\/\/\S*$/.test(p), `adresse relevée : ${p}`);
    assert.ok(!/^Produis /.test(p), `consigne d'IA relevée : ${p}`);
  }
});

test("les modèles du relevé typent leurs trous", () => {
  const cles = releve.modeles.map((m) => m.cle);
  assert.ok(cles.some((c) => /\{\d+#\}/.test(c)), "aucun trou numérique");
  assert.ok(cles.some((c) => /\{\d+:s\|\}/.test(c)), "aucun trou de pluriel");
  for (const m of releve.modeles) {
    assert.equal(trousDe(m.cle).length, m.trous.length, m.cle);
  }
});

// ── Les dictionnaires livrés ─────────────────────────────────────────────

test("source.json est à jour avec le code", () => {
  const ecrit = lire("source.json");
  const manquent = releve.phrases.filter((p) => !ecrit.phrases.includes(p));
  const enTrop = ecrit.phrases.filter((p) => !releve.phrases.includes(p));
  assert.deepEqual(
    { manquent: manquent.slice(0, 10), enTrop: enTrop.slice(0, 10) },
    { manquent: [], enTrop: [] },
    "lancez : npm run i18n:extraire"
  );
  assert.deepEqual(ecrit.modeles.map((m) => m.cle), releve.modeles.map((m) => m.cle));
});

for (const lang of LANGUES) {
  test(`${lang} : toutes les phrases du site sont traduites`, () => {
    const dico = lire(`${lang}.json`);
    const absentes = releve.phrases.concat(releve.modeles.map((m) => m.cle)).filter((p) => !dico[p]);
    assert.deepEqual(absentes.slice(0, 15), [], `${absentes.length} phrase(s) sans traduction — npm run i18n:verifier`);
  });

  test(`${lang} : aucune traduction n'invente de trou`, () => {
    const dico = lire(`${lang}.json`);
    for (const cle of Object.keys(dico)) {
      const permis = new Set(trousDe(cle));
      for (const trou of dico[cle].match(/\{\d+\}/g) ?? []) {
        assert.ok(permis.has(trou), `${lang} — « ${cle} » : le trou ${trou} n'existe pas dans la source`);
      }
      assert.ok(!/\{\d+[#:]/.test(dico[cle]), `${lang} — « ${cle} » : notation de clé dans une traduction`);
    }
  });

  test(`${lang} : chaque modèle traduit se compile`, () => {
    const dico = lire(`${lang}.json`);
    const d = compiler(dico);
    // Quelques-uns sont écartés exprès : trop peu de texte fixe pour un trou libre.
    assert.ok(d.modeles.length >= releve.modeles.length - 15, `${d.modeles.length} modèles compilés sur ${releve.modeles.length}`);
  });
}

test("l'arabe est écrit en arabe", () => {
  const dico = lire("ar.json");
  const phrases = Object.keys(dico).filter((c) => c.split(/\s+/).length >= 4 && /[àâçéèêëîïôùûü]/i.test(c));
  const latines = phrases.filter((c) => !/[؀-ۿ]/.test(dico[c]));
  // Une adresse postale, un identifiant : quelques entrées n'ont rien à traduire.
  assert.ok(latines.length <= 5, `restées en lettres latines : ${latines.slice(0, 10).join(" | ")}`);
});

test("une langue n'est pas restée en français", () => {
  for (const lang of LANGUES) {
    const dico = lire(`${lang}.json`);
    const longues = Object.keys(dico).filter((c) => c.split(/\s+/).length >= 6);
    const identiques = longues.filter((c) => dico[c] === c);
    assert.ok(identiques.length <= longues.length * 0.01, `${lang} : ${identiques.length} longues phrases identiques au français`);
  }
});

test("exemples de bout en bout, dans les quatre langues", () => {
  for (const lang of LANGUES) {
    const d = compiler(lire(`${lang}.json`));
    for (const fr of ["Créer un clip par IA", "Se connecter", "Enregistrer"]) {
      const t = traduire(d, fr);
      assert.ok(t && t !== fr, `${lang} : « ${fr} » → ${t}`);
    }
    // Le nom saisi par le formateur traverse la traduction sans être touché.
    assert.match(traduire(d, "Module 2 · Sécurité des pistes"), /Sécurité des pistes/);
  }
});
