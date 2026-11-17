const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const ts = require("typescript");

// ============================================================
// Fiabilité de la génération, aiguillage OpenRouter, QCM du support,
// progression — tout ce qui se vérifie sans appeler aucun modèle.
//
// Le vrai code TypeScript est exécuté tel quel. Aucun appel réseau : les
// fonctions qui en font reçoivent une fausse fonction d'appel.
//
//   node --test tests/aiguillage.test.cjs
// ============================================================

const RACINE = path.resolve(__dirname, "..");
const cache = new Map();

function charger(fichier, bouchons = {}) {
  const chemin = path.resolve(RACINE, fichier);
  if (cache.has(chemin)) return cache.get(chemin).exports;
  const source = ts.transpileModule(fs.readFileSync(chemin, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  }).outputText;
  const module = { exports: {} };
  cache.set(chemin, module);
  const requerir = (nom) => {
    if (nom === "server-only") return {};
    if (Object.hasOwn(bouchons, nom)) return bouchons[nom];
    if (nom.startsWith("@/")) return charger(`${nom.slice(2)}.ts`, bouchons);
    if (nom.startsWith(".")) {
      return charger(`${path.relative(RACINE, path.resolve(path.dirname(chemin), nom))}.ts`, bouchons);
    }
    return require(nom);
  };
  vm.runInThisContext(`(function(require,module,exports){${source}\n})`, { filename: chemin })(
    requerir,
    module,
    module.exports
  );
  return module.exports;
}

const aig = charger("lib/ai/openrouter-aiguillage.ts");
const qcm = charger("lib/qcm-source.ts");
const prog = charger("lib/progression-generation.ts");
const appelGen = charger("lib/ai-parsers/appel-generation.ts");
const gemini = charger("lib/ai-parsers/gemini-edge.ts");
const longue = charger("lib/ai-parsers/reponse-longue.ts");

// ── Aiguillage OpenRouter ───────────────────────────────────────────────
//
// Extrait du catalogue public d'OpenRouter relevé le 16 novembre 2026 :
// identifiants, prix et dates réels. Le test porte sur la RÈGLE, pas sur ces
// noms — elle doit continuer de tomber juste quand ils auront changé.

const J = (iso) => Math.floor(new Date(iso).getTime() / 1000);
const texte = (id, entree, sortie, cree, ctx = 1_000_000, json = true) => ({
  id,
  created: J(cree),
  context_length: ctx,
  pricing: { prompt: String(entree / 1e6), completion: String(sortie / 1e6) },
  architecture: { input_modalities: ["text"], output_modalities: ["text"] },
  supported_parameters: json ? ["max_tokens", "response_format", "reasoning"] : ["max_tokens"],
});

const CATALOGUE = [
  texte("anthropic/claude-fable-5.2", 8, 40, "2026-11-09"),
  texte("anthropic/claude-haiku-5.5", 0.1, 0.5, "2026-10-07"),
  texte("anthropic/claude-sonnet-5.5", 2, 10, "2026-09-28"),
  texte("anthropic/claude-sonnet-5.5:batch", 1, 5, "2026-09-28"),
  texte("anthropic/claude-opus-5.5", 4, 20, "2026-09-22"),
  texte("anthropic/claude-sonnet-5", 2, 10, "2026-06-30"),
  texte("openai/gpt-6.1-terra-pro", 1, 5, "2026-10-26"),
  texte("openai/gpt-6.1-terra", 1, 5, "2026-10-26"),
  texte("openai/gpt-6.1-sol", 2, 10, "2026-09-29"),
  texte("openai/gpt-6-luna", 0.1, 0.5, "2026-09-22"),
  texte("openai/gpt-6-luna-pro", 0.1, 0.5, "2026-09-22"),
  texte("google/gemini-4-hydrogen", 1.5, 7.5, "2026-11-12"),
  texte("google/gemini-4-carbon", 2, 10, "2026-11-10"),
  texte("google/gemini-3.5-flash-lite", 0.3, 2.5, "2026-07-21"),
  texte("mistralai/mistral-large-4-0", 0.7, 2.1, "2026-10-06"),
  texte("mistralai/mistral-small-2603", 0.15, 0.6, "2026-03-16"),
  texte("mistralai/devstral-2512", 0.4, 2.0, "2025-12-09"),
  texte("mistralai/ministral-3b-2512", 0.1, 0.1, "2025-12-02"),
  texte("deepseek/deepseek-v4.1-flash-1017", 0.15, 0.6, "2026-10-17"),
  texte("meta-llama/llama-guard-4-12b", 0.18, 0.18, "2025-04-30", 163_840, false),
  texte("google/gemma-4-31b-it:free", 0, 0, "2026-08-01", 262_144),
  texte("nvidia/nemotron-3-ultra-550b-a55b:free", 0, 0, "2026-09-01", 1_000_000),
  texte("cohere/north-mini-code:free", 0, 0, "2026-10-01", 256_000),
  texte("liquid/lfm-3-1.7b:free", 0, 0, "2026-10-15", 262_144),
  { ...texte("google/gemini-omni-1.2-flash", 1.5, 9, "2026-11-05", 131_072), architecture: { output_modalities: ["text", "video"] } },
  { ...texte("google/gemini-3.1-flash-image", 0.5, 3, "2026-06-01", 131_072), architecture: { output_modalities: ["image", "text"] } },
];

test("OpenRouter : une leçon va au modèle qui écrit bien, pas au plus cher", () => {
  const choix = aig.choisirTexte("lecon", CATALOGUE);
  assert.equal(choix[0], "anthropic/claude-sonnet-5.5", "milieu de gamme, le plus récent de sa famille");
  assert.ok(!choix.includes("anthropic/claude-fable-5.2"), "40 $ le million : hors gamme");
  assert.ok(!choix.includes("anthropic/claude-opus-5.5"), "20 $ le million : hors gamme");
  assert.ok(!choix.some((id) => id.includes(":")), "ni lot différé ni gratuit");
  assert.equal(choix.length, 3, "un choix et deux secours");
  assert.equal(new Set(choix.map((id) => id.split("/")[0])).size, 3, "trois éditeurs : un secours qui tombe avec le premier ne sert à rien");
});

test("OpenRouter : le plan, le diaporama et les QCM vont à un modèle vif", () => {
  for (const tache of ["plan", "diaporama", "qcm"]) {
    const choix = aig.choisirTexte(tache, CATALOGUE);
    assert.equal(choix[0], "anthropic/claude-haiku-5.5", tache);
    assert.ok(choix.includes("openai/gpt-6-luna"), "à date égale, la variante de base passe devant « -pro »");
    assert.ok(!choix.includes("mistralai/ministral-3b-2512"), "trop petit pour tenir un format imposé");
  }
});

test("OpenRouter : ni modération, ni code, ni vidéo pour rédiger", () => {
  const tous = ["plan", "lecon", "diaporama", "qcm", "retouche"].flatMap((t) => aig.choisirTexte(t, CATALOGUE));
  for (const interdit of ["llama-guard", "devstral", "omni", "image"]) {
    assert.ok(!tous.some((id) => id.includes(interdit)), interdit);
  }
});

test("OpenRouter : sans crédits, les modèles gratuits — et jamais le modèle de code", () => {
  const choix = aig.choisirTexte("lecon", CATALOGUE, { gratuit: true });
  assert.ok(choix.every((id) => id.endsWith(":free")));
  assert.equal(choix[0], "google/gemma-4-31b-it:free", "un éditeur connu d'abord");
  assert.ok(!choix.includes("cohere/north-mini-code:free"));
});

test("OpenRouter : un catalogue illisible ne fait pas tomber la génération", () => {
  assert.deepEqual(aig.choisirTexte("lecon", []), ["openrouter/auto"]);
  assert.deepEqual(aig.choisirTexte("plan", [], { gratuit: true }), ["openrouter/free"]);
});

test("OpenRouter : le choix du formateur est respecté, « auto » laisse la main", () => {
  assert.deepEqual(aig.lireConsigneModele(""), { aiguiller: true, gratuit: false });
  assert.deepEqual(aig.lireConsigneModele(null), { aiguiller: true, gratuit: false });
  assert.deepEqual(aig.lireConsigneModele(" Auto "), { aiguiller: true, gratuit: false });
  assert.deepEqual(aig.lireConsigneModele("openrouter/free"), { aiguiller: true, gratuit: true });
  assert.deepEqual(aig.lireConsigneModele("anthropic/claude-opus-5.5"), { aiguiller: false, gratuit: false });
  assert.deepEqual(aig.lireConsigneModele("google/gemma-4-31b-it:free"), { aiguiller: false, gratuit: true });
});

const image = (id, cree, entreeImage = false, rapports = ["1:1", "16:9", "9:16"]) => ({
  id,
  created: J(cree),
  architecture: { input_modalities: entreeImage ? ["text", "image"] : ["text"], output_modalities: ["image"] },
  supported_parameters: { aspect_ratio: { type: "enum", values: rapports } },
});
const IMAGES = [
  image("recraft/recraft-v4.1-flash-v2", "2026-11-14"),
  image("tencent/hy-world-2.1-panorama", "2026-11-13"),
  image("openai/gpt-image-2.6-sunburst", "2026-11-01", true),
  image("black-forest-labs/flux-3-image-klein", "2026-10-20", true),
  image("google/gemini-3.1-flash-lite-image", "2026-08-01", true),
  image("openai/gpt-image-1-mini", "2026-07-01"),
  image("google/gemini-3.1-flash-image", "2026-06-01", true, ["1:1", "3:2", "4:3", "16:9", "9:16"]),
  image("google/gemini-3.1-flash-image-preview", "2026-05-01", true),
  image("recraft/recraft-v4.1-pro-vector", "2026-04-01"),
  image("google/gemini-2.5-flash-image", "2025-09-01", true),
];

test("OpenRouter : un générateur d'images pour illustrer, un autre pour retoucher", () => {
  const neuf = aig.choisirImage(IMAGES);
  assert.equal(neuf[0], "google/gemini-3.1-flash-image", "la version la plus récente de la famille, pas la 2.5");
  assert.ok(!neuf.some((id) => /preview|vector|panorama/.test(id)));
  assert.ok(neuf.length >= 2, "au moins un secours");

  const retouche = aig.choisirImage(IMAGES, { retouche: true });
  assert.ok(retouche.length > 0);
  assert.ok(!retouche.includes("openai/gpt-image-1-mini"), "il ne prend pas d'image en entrée");
});

test("OpenRouter : le rapport demandé est l'un de ceux que le modèle accepte", () => {
  const flash = IMAGES.find((m) => m.id === "google/gemini-3.1-flash-image");
  assert.equal(aig.rapportImage(flash, "paysage"), "16:9");
  assert.equal(aig.rapportImage(flash, "portrait"), "9:16");
  assert.equal(aig.rapportImage({ id: "x", supported_parameters: { aspect_ratio: { values: ["1:1", "4:3"] } } }, "paysage"), "4:3");
  assert.equal(aig.rapportImage({ id: "x", supported_parameters: { aspect_ratio: { values: ["1:1"] } } }, "paysage"), undefined, "rien d'approchant : on ne demande rien");
  assert.equal(aig.rapportImage(undefined, "carre"), "1:1");
});

test("OpenRouter : le prix d'un clip n'est annoncé que s'il se calcule", () => {
  // Tarifs réels du catalogue vidéo, 16 novembre 2026.
  assert.equal(aig.prixParSeconde({ duration_seconds_with_audio: "0.08", duration_seconds_without_audio: "0.05", duration_seconds_with_audio_720p: "0.05" }, "720p"), 0.08, "le plus cher des tarifs applicables");
  assert.equal(aig.prixParSeconde({ duration_seconds_480p: "0.05", duration_seconds_720p: "0.1", duration_seconds_1080p: "0.2" }, "720p"), 0.1, "le tarif de SA résolution");
  assert.equal(aig.prixParSeconde({ cents_per_second_output: "12" }, "720p"), 0.12, "des centimes");
  assert.equal(aig.prixParSeconde({ video_tokens: "0.0000035" }, "720p"), null, "des jetons vidéo : on ne sait pas convertir, on ne propose pas");
  assert.equal(aig.prixParSeconde(undefined, "720p"), null);

  const choix = aig.choisirVideo([
    { id: "google/veo-3.1-lite", supported_durations: [8, 4, 6], supported_resolutions: ["720p", "1080p"], generate_audio: true, pricing_skus: { duration_seconds_with_audio: "0.08", duration_seconds_without_audio: "0.05" } },
    { id: "google/veo-3.1", supported_durations: [4, 6, 8], supported_resolutions: ["720p"], generate_audio: true, pricing_skus: { duration_seconds_with_audio: "0.40" } },
    { id: "bytedance/seedance-2.0-mini", supported_durations: [4, 8], supported_resolutions: ["720p"], pricing_skus: { video_tokens: "0.0000035" } },
    { id: "heygen/avatar-iv", supported_durations: [], pricing_skus: { duration_seconds: "0.05" } },
    { id: "black-forest-labs/flux-video-edit", supported_durations: [], pricing_skus: { cents_per_second_output: "3" } },
  ]);
  assert.deepEqual(choix.map((c) => c.id), ["google/veo-3.1-lite", "google/veo-3.1"], "du moins cher au plus cher, sans avatar ni retouche");
  assert.equal(choix[0].coutEstime, 0.64, "8 secondes à 8 centimes");
  assert.equal(choix[1].coutEstime, 3.2);
});

// ── QCM du support ──────────────────────────────────────────────────────

const SUPPORT = `Chapitre 3 — Circulation sur l'aire de trafic

La vitesse est limitée à 30 km/h. Trois zones sont à connaître :
a) la zone d'évolution contrôlée
b) la voie de service
c) le poste de stationnement

${"Paragraphe de cours sans aucune question.\n".repeat(30)}
ÉVALUATION

1. Quelle est la vitesse maximale sur l'aire de trafic ?
A) 20 km/h
B) 30 km/h
C) 50 km/h
D) 70 km/h

2. Qui a la priorité absolue ?
A) Les véhicules de service
B) Les piétons
C) Les aéronefs
D) Les bagagistes

3. Que porte-t-on en permanence ?
☐ Un casque
☐ Un gilet haute visibilité
☐ Des gants

Corrigé : 1-B, 2-C, 3-B
`;

test("QCM : les passages du support qui en contiennent sont repérés, sans IA", () => {
  const zones = qcm.zonesQcm(SUPPORT);
  assert.equal(zones.length, 1, "une seule grappe : la liste « a) b) c) » du cours est trop courte pour en faire une");
  assert.ok(zones[0].includes("Quelle est la vitesse maximale"));
  assert.ok(zones[0].includes("Que porte-t-on"), "la question à cases est prise avec les autres");
  assert.ok(zones[0].includes("1-B, 2-C, 3-B"), "le corrigé voyage avec les questions");
});

test("QCM : un support sans question ne déclenche aucun appel", () => {
  assert.deepEqual(qcm.zonesQcm("Un cours.\n".repeat(200)), []);
  assert.deepEqual(qcm.zonesQcm(""), []);
  assert.deepEqual(qcm.zonesQcm("Trois points :\na) un\nb) deux\nc) trois\n\nFin."), [], "une énumération isolée n'est pas un QCM");
});

test("QCM : le corrigé placé en fin de document rejoint chaque passage", () => {
  const long = `1. Première ?\nA) a\nB) b\nC) c\nD) d\n\n${"Texte.\n".repeat(60)}\n2. Seconde ?\nA) a\nB) b\nC) c\nD) d\n\n${"Texte.\n".repeat(60)}\nRéponses : 1-B, 2-D, 3-A`;
  const zones = qcm.zonesQcm(long);
  assert.equal(zones.length, 2);
  assert.ok(zones.every((z) => z.includes("1-B, 2-D, 3-A")), "sans lui, les questions seraient relevées sans leurs réponses");
});

test("QCM : ce que le modèle rend est remis au contrat", () => {
  const vues = new Set();
  const propre = qcm.assainirQcm(
    [
      { question: "Quelle est la vitesse maximale ?", options: ["A) 20 km/h", "b. 30 km/h", "☐ 50 km/h"], correct_index: 1, reponse_indiquee: true, explication: "Voir §3." },
      { question: "Quelle est la vitesse maximale ?", options: ["20", "30"], correct_index: 1 },
      { question: "Sans corrigé dans le support ?", options: ["oui", "non"], correct_index: 0, reponse_indiquee: false },
      { question: "Indice hors bornes ?", options: ["a", "b"], correct_index: 7, reponse_indiquee: true },
      { question: "Une seule proposition ?", options: ["seule"], correct_index: 0 },
      { question: "court", options: ["a", "b"] },
      null,
      "pas un objet",
    ],
    "s1",
    vues
  );
  assert.equal(propre.length, 3, "doublon, question à une proposition et entrées invalides écartés");
  assert.deepEqual(propre[0].options, ["20 km/h", "30 km/h", "50 km/h"], "lettres et cases retirées");
  assert.equal(propre[0].explanation, "Voir §3.");
  assert.equal(propre[0].a_verifier, undefined, "réponse donnée par le support");
  assert.equal(propre[1].a_verifier, true, "réponse déduite : à confirmer");
  assert.equal(propre[2].a_verifier, true, "un indice hors bornes ne prouve rien");
  assert.equal(propre[2].correct_index, 0);
  assert.deepEqual(propre.map((q) => q.id), ["s1-1", "s1-2", "s1-3"]);

  // Deux passages se recouvrent : la même question n'est pas reprise deux fois.
  assert.equal(qcm.assainirQcm([{ question: "QUELLE est la vitesse  maximale ?", options: ["a", "b"], correct_index: 0 }], "s2", vues).length, 0);
  assert.deepEqual(qcm.assainirQcm("rien", "s1"), []);
});

test("QCM : aucune question du support n'est perdue ni répétée", () => {
  const banque = ["un", "deux", "trois", "quatre", "cinq"].map((n, i) => ({
    id: `s1-${i + 1}`,
    question: `Question ${n} ?`,
    options: ["a", "b"],
    correct_index: 1,
    explanation: "",
    ...(i === 4 ? { a_verifier: true } : {}),
  }));
  const ia = (n) => ({ question: `Question de l'IA ${n} ?`, options: ["a", "b"], correct_index: 0, explanation: "" });
  const lecons = [
    { qcm_source_ids: ["s1-1", "s1-2", "inconnu"], quiz: [ia(1), ia(2)] },
    { qcm_source_ids: ["s1-2", "s1-3"], quiz: [ia(3), ia(4)] },
    { qcm_source_ids: [], quiz: [ia(5), ia(6)] },
    undefined,
    { quiz: [ia(7)] },
  ];
  const bilan = qcm.repartirQcm(lecons, banque);

  assert.deepEqual(lecons[0].quiz.map((q) => q.question), ["Question un ?", "Question deux ?"], "deux du support : celles de l'IA s'effacent");
  assert.deepEqual(lecons[1].quiz.map((q) => q.question), ["Question trois ?", "Question de l'IA 3 ?"], "« deux » est déjà prise ; l'IA complète jusqu'à deux");
  assert.equal(lecons[2].quiz.length, 2, "aucune question du support : le quiz de l'IA reste");
  assert.deepEqual(lecons[4].quiz_support.map((q) => q.question), ["Question quatre ?", "Question cinq ?"], "celles que personne n'a réclamées vont sur la dernière leçon");
  assert.equal(lecons[4].quiz_support[1].a_verifier, true);
  assert.deepEqual(bilan, { reprises: 5, aVerifier: 1, enFin: 2 });

  const toutes = lecons.filter(Boolean).flatMap((l) => [...(l.quiz ?? []), ...(l.quiz_support ?? [])]).map((q) => q.question).filter((q) => !q.includes("IA"));
  assert.equal(toutes.length, 5);
  assert.equal(new Set(toutes).size, 5);

  assert.deepEqual(qcm.repartirQcm([{ quiz: [ia(1)] }], []), { reprises: 0, aVerifier: 0, enFin: 0 });
});

// ── Progression ─────────────────────────────────────────────────────────

test("progression : le pourcentage suit le travail réel", () => {
  const t0 = 1_000_000;
  const e = prog.etatsInitiaux();
  assert.equal(prog.pourcentage(e, t0), 0);

  e.ressources = { fait: 1, total: 1, etat: "fini" };
  e.qcm = { fait: 0, total: 1, etat: "saute" };
  e.videos = { fait: 0, total: 1, etat: "saute" };
  e.plan = { fait: 1, total: 1, etat: "fini" };
  e.lecons = { fait: 6, total: 12, etat: "encours" };
  // QCM et vidéos sautés : leur poids est redistribué sur ce qui reste.
  assert.equal(prog.pourcentage(e, t0), Math.floor(((5 + 8 + 62 * 0.5) / 90) * 100));

  e.lecons = { fait: 8.7, total: 12, etat: "encours" };
  const avant = prog.pourcentage(e, t0);
  e.lecons = { fait: 9, total: 12, etat: "encours" };
  assert.ok(prog.pourcentage(e, t0) > avant, "une leçon écrite puis son diaporama : la barre avance deux fois");
});

test("progression : 100 % seulement quand tout est fini", () => {
  const e = prog.etatsInitiaux();
  for (const p of prog.PHASES) e[p] = { fait: 1, total: 1, etat: "fini" };
  e.images = { fait: 9.99, total: 10, etat: "encours" };
  assert.equal(prog.pourcentage(e, 0), 99, "99,9 ne s'arrondit pas à 100");
  e.images = { fait: 10, total: 10, etat: "fini" };
  assert.equal(prog.pourcentage(e, 0), 100);
});

test("progression : pendant le plan, la barre avance avec le temps sans jamais conclure", () => {
  const debut = 5_000_000;
  const e = prog.etatsInitiaux();
  e.plan = { fait: 0, total: 1, etat: "encours", debut };
  const a = prog.fraction("plan", e.plan, debut + 5_000);
  const b = prog.fraction("plan", e.plan, debut + 25_000);
  const c = prog.fraction("plan", e.plan, debut + 600_000);
  assert.ok(a > 0 && a < b && b < c, "elle ne recule jamais");
  assert.ok(c <= 0.9, "dix minutes d'attente ne font pas un plan terminé");
});

test("progression : le temps restant se tait tant qu'il serait faux", () => {
  assert.equal(prog.tempsRestant(0, 3, 60_000), null, "trop tôt : l'estimation changerait du simple au triple");
  assert.equal(prog.tempsRestant(0, 50, 5_000), null);
  assert.equal(prog.tempsRestant(0, 100, 60_000), null);
  assert.equal(prog.tempsRestant(0, 25, 60_000), 180, "un quart en une minute : il en reste trois");
  assert.equal(prog.restantHumain(180), "environ 3 min");
  assert.equal(prog.restantHumain(35), "moins d'une minute");
  assert.equal(prog.dureeHumaine(120), "2 min");
  assert.equal(prog.dureeHumaine(125), "2 min 10", "arrondi à la dizaine de secondes");
  assert.equal(prog.dureeHumaine(59.6), "1 min");
});

// ── Appel de génération : reprises ──────────────────────────────────────

function fauxServeur(reponses) {
  const corps = [];
  const appel = async (_url, init) => {
    corps.push(JSON.parse(init.body));
    const r = reponses[Math.min(corps.length - 1, reponses.length - 1)];
    if (r instanceof Error) throw r;
    return { ok: r.status === 200, status: r.status, text: async () => r.texte };
  };
  return { appel, corps };
}
const sansAttendre = async () => {};

test("appel : la réponse arrive précédée d'espaces, et se lit quand même", async () => {
  const { appel } = fauxServeur([{ status: 200, texte: `    \n  ${JSON.stringify({ outline: { title: "T" } })}` }]);
  const d = await appelGen.appelerGeneration("/x", {}, { appel, attendre: sansAttendre });
  assert.equal(d.outline.title, "T");
});

test("appel : un fournisseur lent est contourné à l'essai suivant", async () => {
  const { appel, corps } = fauxServeur([
    { status: 200, texte: JSON.stringify({ error: "Aucun fournisseur n'a répondu à temps.", lents: ["gemini"] }) },
    { status: 200, texte: JSON.stringify({ outline: { title: "T" } }) },
  ]);
  const attentes = [];
  const d = await appelGen.appelerGeneration("/x", { texte: "t" }, { appel, attendre: sansAttendre, surAttente: (m, s) => attentes.push([m, s]) });
  assert.equal(d.outline.title, "T");
  assert.equal(corps[0].eviter, undefined);
  assert.deepEqual(corps[1].eviter, ["gemini"], "le serveur commencera par un autre");
  assert.equal(corps[1].texte, "t", "le reste de la demande est intact");
  assert.equal(attentes.length, 1);
});

test("appel : la page d'erreur d'un serveur intermédiaire n'est plus une impasse", async () => {
  const { appel, corps } = fauxServeur([
    { status: 504, texte: "<html><body><h1>504 Gateway Time-out</h1></body></html>" },
    { status: 200, texte: JSON.stringify({ lesson: { text_content: "ok" } }) },
  ]);
  const d = await appelGen.appelerGeneration("/x", {}, { appel, attendre: sansAttendre });
  assert.equal(d.lesson.text_content, "ok");
  assert.equal(corps.length, 2, "c'est exactement le cas qui faisait tomber toute la génération");
});

test("appel : un quota fait patienter, de plus en plus longtemps", async () => {
  const { appel } = fauxServeur([
    { status: 200, texte: JSON.stringify({ error: "Quota Gemini momentanément dépassé — patientez une minute." }) },
    { status: 429, texte: JSON.stringify({ error: "Trop de générations lancées." }) },
    { status: 200, texte: JSON.stringify({ ok: 1 }) },
  ]);
  const attentes = [];
  await appelGen.appelerGeneration("/x", {}, { appel, attendre: async (ms) => attentes.push(ms), essais: 4 });
  assert.deepEqual(attentes, [20_000, 40_000]);
});

test("appel : ce qui ne se répare pas en recommençant n'est pas recommencé", async () => {
  for (const [status, message] of [[401, "Non authentifié"], [400, "Paramètres manquants"], [424, "Aucune clé"]]) {
    const { appel, corps } = fauxServeur([{ status, texte: JSON.stringify({ error: message }) }]);
    await assert.rejects(appelGen.appelerGeneration("/x", {}, { appel, attendre: sansAttendre }), new RegExp(message));
    assert.equal(corps.length, 1, String(status));
  }
  const { appel, corps } = fauxServeur([{ status: 200, texte: JSON.stringify({ error: "Gemini n'a pas retourné un JSON valide." }) }]);
  await assert.rejects(appelGen.appelerGeneration("/x", {}, { appel, attendre: sansAttendre }), /JSON valide/);
  assert.equal(corps.length, 1, "une réponse mal formée reviendrait mal formée");
});

test("appel : après tous les essais, le dernier motif est rendu tel quel", async () => {
  const { appel, corps } = fauxServeur([{ status: 200, texte: JSON.stringify({ error: "OpenRouter (auto) n'a pas répondu à temps.", lents: ["openrouter"] }) }]);
  await assert.rejects(appelGen.appelerGeneration("/x", {}, { appel, attendre: sansAttendre, essais: 3 }), /OpenRouter \(auto\) n'a pas répondu à temps/);
  assert.equal(corps.length, 3);
});

test("appel : l'arrêt demandé interrompt sans rien lancer de plus", async () => {
  const { appel, corps } = fauxServeur([{ status: 200, texte: "{}" }]);
  await assert.rejects(appelGen.appelerGeneration("/x", {}, { appel, arret: () => true }), (e) => e instanceof appelGen.GenerationArretee);
  assert.equal(corps.length, 0);
});

test("appel : une coupure de réseau se rattrape comme une lenteur", async () => {
  const { appel, corps } = fauxServeur([new TypeError("Failed to fetch"), { status: 200, texte: JSON.stringify({ ok: 1 }) }]);
  await appelGen.appelerGeneration("/x", {}, { appel, attendre: sansAttendre });
  assert.equal(corps.length, 2);
});

// ── Gemini : réflexion et échéance ──────────────────────────────────────

function fauxGemini(scenario) {
  const corps = [];
  const appel = async (url, init) => {
    corps.push({ modele: /models\/([^:]+):/.exec(url)[1], config: JSON.parse(init.body).generationConfig });
    const r = scenario(corps.length, corps[corps.length - 1], init);
    if (r instanceof Promise) return r;
    return { ok: (r.status ?? 200) === 200, status: r.status ?? 200, json: async () => r.corps };
  };
  return { appel, corps };
}
const reponse = (texte, finishReason = "STOP") => ({ corps: { candidates: [{ content: { parts: [{ text: texte }] }, finishReason }] } });

test("Gemini : réflexion courte demandée, et un plafond qui lui laisse sa place", async () => {
  const { appel, corps } = fauxGemini(() => reponse('{"title":"Plan"}'));
  const r = await gemini.callGeminiJson("cle", "prompt", 4096, "gemini-essai-a", { appel });
  assert.equal(r.title, "Plan");
  assert.equal(corps.length, 1, "un seul appel : plus de relance pour réponse coupée");
  assert.deepEqual(corps[0].config.thinkingConfig, { thinkingLevel: "LOW" });
  assert.equal(corps[0].config.maxOutputTokens, 8192, "le plan demandait 4 096 : la réflexion l'aurait mangé");
});

test("Gemini : un modèle qui refuse le réglage de réflexion est rappelé sans lui, une fois pour toutes", async () => {
  const { appel, corps } = fauxGemini((n, c) =>
    c.config.thinkingConfig
      ? { status: 400, corps: { error: { message: 'Invalid JSON payload received. Unknown name "thinkingLevel" at generation_config.thinking_config', status: "INVALID_ARGUMENT" } } }
      : reponse('{"ok":true}')
  );
  await gemini.callGeminiJson("cle", "p", 7000, "gemini-essai-b", { appel });
  assert.equal(corps.length, 2);
  assert.equal(corps[1].config.thinkingConfig, undefined);
  assert.equal(corps[1].modele, "gemini-essai-b", "le même modèle, pas le suivant de la liste");

  await gemini.callGeminiJson("cle", "p", 7000, "gemini-essai-b", { appel });
  assert.equal(corps.length, 3, "le refus est retenu : pas de second essai perdu");
  assert.equal(corps[2].config.thinkingConfig, undefined);
});

test("Gemini : une réponse coupée est relancée avec un plafond doublé", async () => {
  const { appel, corps } = fauxGemini((n) => (n === 1 ? reponse('{"title":"Pla', "MAX_TOKENS") : reponse('{"title":"Plan"}')));
  await gemini.callGeminiJson("cle", "p", 7000, "gemini-essai-c", { appel });
  assert.deepEqual(corps.map((c) => c.config.maxOutputTokens), [8192, 16384]);
});

test("Gemini : passé l'échéance, on le dit au lieu d'attendre encore", async () => {
  const { appel, corps } = fauxGemini(() => reponse("{}"));
  await assert.rejects(
    gemini.callGeminiJson("cle", "p", 4096, "gemini-essai-d", { appel, echeance: Date.now() + 1_000 }),
    (e) => e instanceof gemini.DelaiGeminiError && /n'a pas répondu à temps/.test(e.message)
  );
  assert.equal(corps.length, 0, "aucun appel lancé pour rien");
});

test("Gemini : un appel qui ne revient pas est abandonné à l'échéance", async () => {
  const { appel } = fauxGemini((n, c, init) =>
    new Promise((_, rejeter) => init.signal.addEventListener("abort", () => rejeter(new Error("This operation was aborted"))))
  );
  const debut = Date.now();
  await assert.rejects(
    gemini.callGeminiJson("cle", "p", 4096, "gemini-essai-e", { appel, echeance: Date.now() + 7_500 }),
    (e) => e instanceof gemini.DelaiGeminiError
  );
  assert.ok(Date.now() - debut < 7_000, "abandonné avant l'échéance, pas après");
});

test("Gemini : une clé refusée reste une clé refusée", async () => {
  const { appel } = fauxGemini(() => ({ status: 400, corps: { error: { message: "API key not valid. Please pass a valid API key.", status: "INVALID_ARGUMENT" } } }));
  await assert.rejects(gemini.callGeminiJson("cle", "p", 4096, "gemini-essai-f", { appel }), (e) => e instanceof gemini.InvalidKeyError);
});

// ── Réponse longue ──────────────────────────────────────────────────────

async function lireFlux(res) {
  const lecteur = res.body.getReader();
  const morceaux = [];
  for (;;) {
    const { done, value } = await lecteur.read();
    if (done) break;
    morceaux.push(new TextDecoder().decode(value));
  }
  return morceaux;
}

test("réponse longue : un signe de vie tout de suite, le JSON à la fin", async () => {
  let finir;
  const res = longue.reponseLongue(() => new Promise((r) => (finir = r)), longue.corpsDErreur);
  assert.match(res.headers.get("content-type"), /application\/json/);
  assert.equal(res.headers.get("x-accel-buffering"), "no");

  const lecteur = res.body.getReader();
  const premier = await lecteur.read();
  assert.equal(new TextDecoder().decode(premier.value), " ", "parti AVANT la fin du travail : c'est ce qui empêche la coupure");

  finir({ lesson: { text_content: "é" } });
  let reste = "";
  for (;;) {
    const { done, value } = await lecteur.read();
    if (done) break;
    reste += new TextDecoder().decode(value);
  }
  assert.deepEqual(JSON.parse(` ${reste}`), { lesson: { text_content: "é" } });
});

test("réponse longue : une erreur en cours de route revient lisible, avec les fournisseurs lents", async () => {
  const lente = Object.assign(new Error("Aucun fournisseur n'a répondu à temps."), { lents: ["gemini", "groq"] });
  const res = longue.reponseLongue(async () => { throw lente; }, longue.corpsDErreur);
  const corps = JSON.parse((await lireFlux(res)).join(""));
  assert.deepEqual(corps, { error: "Aucun fournisseur n'a répondu à temps.", lents: ["gemini", "groq"] });

  const simple = longue.reponseLongue(async () => { throw new Error("Clé refusée."); }, longue.corpsDErreur);
  assert.deepEqual(JSON.parse((await lireFlux(simple)).join("")), { error: "Clé refusée." });
});

test("réponse longue : « eviter » n'accepte que des noms de fournisseurs", () => {
  assert.deepEqual(longue.lireEviter(["gemini", "open-router", 12, "", "../etc", "a".repeat(40), null]), ["gemini", "open-router"]);
  assert.deepEqual(longue.lireEviter("gemini"), []);
  assert.deepEqual(longue.lireEviter(undefined), []);
});

// ── Clips vidéo OpenRouter ──────────────────────────────────────────────

const video = charger("lib/ai/video-openrouter.ts");

function fauxOpenRouter(reponses) {
  const appels = [];
  const appel = async (url, init = {}) => {
    appels.push({ url, methode: init.method ?? "GET", entetes: init.headers ?? {}, corps: init.body ? JSON.parse(init.body) : null });
    const r = reponses[appels.length - 1] ?? reponses[reponses.length - 1];
    return {
      ok: (r.status ?? 200) < 300,
      status: r.status ?? 200,
      headers: { get: (n) => (n.toLowerCase() === "content-type" ? r.type ?? "application/json" : null) },
      json: async () => r.corps ?? {},
      text: async () => JSON.stringify(r.corps ?? {}),
      arrayBuffer: async () => r.octets ?? new ArrayBuffer(0),
    };
  };
  return { appel, appels };
}

test("clip : la demande est déposée avec le modèle, la durée et le son coupé", async () => {
  const { appel, appels } = fauxOpenRouter([{ status: 202, corps: { id: "vid_abc123", polling_url: "https://openrouter.ai/api/v1/videos/vid_abc123", status: "pending" } }]);
  const r = await video.soumettreVideo("sk-or-CLE", { modele: "google/veo-3.1-lite", prompt: "un agent guide un avion", duree: 8, resolution: "720p", couperLeSon: true }, appel);
  assert.equal(r.id, "vid_abc123");
  assert.equal(appels[0].url, "https://openrouter.ai/api/v1/videos");
  assert.equal(appels[0].methode, "POST");
  assert.equal(appels[0].entetes.Authorization, "Bearer sk-or-CLE");
  assert.deepEqual(appels[0].corps, { model: "google/veo-3.1-lite", prompt: "un agent guide un avion", duration: 8, aspect_ratio: "16:9", resolution: "720p", generate_audio: false });
});

test("clip : un refus dit pourquoi, et un compte sans crédits est nommé", async () => {
  const sansCredits = fauxOpenRouter([{ status: 402, corps: { error: { message: "Insufficient credits" } } }]);
  await assert.rejects(video.soumettreVideo("cle", { modele: "m", prompt: "p", duree: 8 }, sansCredits.appel), /402.*solde insuffisant.*ce clip/);

  const sansId = fauxOpenRouter([{ status: 202, corps: { status: "pending" } }]);
  await assert.rejects(video.soumettreVideo("cle", { modele: "m", prompt: "p", duree: 8 }, sansId.appel), /identifiant/);
});

// ── À quel compte appartient la clé ─────────────────────────────────────
//
// Le cas réel du 17 novembre 2026 : des crédits achetés sur un compte, une clé
// créée sur un autre, et à l'écran « crédits insuffisants » coupé au milieu
// d'une phrase. Le refus doit nommer la clé et dire où sont les crédits.

const compteOR = charger("lib/ai/openrouter-compte.ts");
const REFUS_REEL = { error: { message: "Insufficient credits. This account never purchased credits. Make sure your key is on the correct account or org, and if so, purchase more at https://openrouter.ai/settings/credits", code: 402 } };
const ficheCle = (plus = {}) => ({ data: { label: "sk-or-v1-au7...890", organization_id: null, is_free_tier: true, usage: 0, limit: null, limit_remaining: null, ...plus } });

test("compte : la fiche de la clé est lue chez OpenRouter, avec la clé et rien d'autre", async () => {
  const { appel, appels } = fauxOpenRouter([ficheCle({ organization_id: "org_1", is_free_tier: false, usage: 3.2, limit: 10, limit_remaining: 6.8 })].map((corps) => ({ corps })));
  assert.deepEqual(await compteOR.compteDeLaCle("sk-or-CLE", appel), {
    etiquette: "sk-or-v1-au7...890",
    proprietaire: "organisation",
    jamaisCredite: false,
    consomme: 3.2,
    plafond: 10,
    plafondRestant: 6.8,
  });
  assert.equal(appels[0].url, "https://openrouter.ai/api/v1/key");
  assert.equal(appels[0].entetes.Authorization, "Bearer sk-or-CLE");
});

test("compte : un diagnostic impossible ne devient jamais une autre panne", async () => {
  assert.equal(await compteOR.compteDeLaCle("cle", fauxOpenRouter([{ status: 401, corps: {} }]).appel), null);
  assert.equal(await compteOR.compteDeLaCle("cle", fauxOpenRouter([{ corps: { rien: true } }]).appel), null);
  assert.equal(await compteOR.compteDeLaCle("cle", async () => { throw new Error("réseau coupé"); }), null);
});

test("compte : un refus de paiement nomme la clé, son compte, et où chercher les crédits", async () => {
  // Le clip : le 402, puis la fiche de la clé demandée dans la foulée.
  const { appel, appels } = fauxOpenRouter([{ status: 402, corps: REFUS_REEL }, { corps: ficheCle() }]);
  let message = "";
  await video.soumettreVideo("sk-or-CLE", { modele: "m", prompt: "p", duree: 8 }, appel, "organization").catch((e) => { message = e.message; });
  assert.equal(appels[1].url, "https://openrouter.ai/api/v1/key");
  assert.match(message, /^OpenRouter \(402\)/);
  assert.match(message, /sk-or-v1-au7\.\.\.890 \(compte personnel OpenRouter\)/);
  assert.match(message, /n'a jamais acheté de crédits/);
  assert.match(message, /autre compte OpenRouter ou dans une organisation/);
  assert.match(message, /Mes clés API/);
  // L'essentiel tient dans ce que l'écran garde quand plusieurs services ont été essayés.
  assert.ok(message.indexOf("n'a jamais acheté") < 300, "le motif arrive avant la coupe");

  // Sans fiche, le texte d'OpenRouter suffit à reconnaître le cas.
  const sansFiche = compteOR.expliquerRefus("une image", null, compteOR.lireRefus(JSON.stringify(REFUS_REEL)), "platform");
  assert.match(sansFiche, /n'a jamais acheté de crédits/);
  assert.match(sansFiche, /Super Admin/);
});

test("compte : plafond de clé atteint et solde épuisé ne se confondent pas", () => {
  const plafond = compteOR.expliquerRefus("une image", { etiquette: "sk-or-v1-abc...xyz", proprietaire: "organisation", jamaisCredite: false, consomme: 10, plafond: 10, plafondRestant: 0 }, { detail: "Key limit exceeded", motif: "" });
  assert.match(plafond, /plafond de dépense atteint \(10,00 \$\)/);
  assert.match(plafond, /organisation OpenRouter/);

  const solde = compteOR.expliquerRefus("une image", { etiquette: "sk-or-v1-abc...xyz", proprietaire: "personnel", jamaisCredite: false, consomme: 25, plafond: null, plafondRestant: null }, { detail: "Insufficient credits", motif: "openrouter_credits" });
  assert.match(solde, /solde insuffisant pour produire une image/);
  assert.doesNotMatch(solde, /jamais acheté/);
});

test("compte : l'alerte précède la dépense, et se tait quand tout va bien", () => {
  const sain = { etiquette: "sk-or-v1-abc...xyz", proprietaire: "personnel", jamaisCredite: false, consomme: 1, plafond: null, plafondRestant: null };
  assert.equal(compteOR.alerteAvantDepense(null), null);
  assert.equal(compteOR.alerteAvantDepense(sain), null);
  assert.match(compteOR.alerteAvantDepense({ ...sain, jamaisCredite: true }), /n'a jamais acheté de crédits/);
  assert.match(compteOR.alerteAvantDepense({ ...sain, plafond: 5, plafondRestant: 0 }), /plafond/);
});

test("repli : un refus de paiement fait passer au service suivant", () => {
  const routeur = charger("lib/ai/router.ts", { "drizzle-orm": {}, "@/lib/db": {}, "@/lib/crypto": {} });
  for (const m of [
    compteOR.expliquerRefus("une image", null, { detail: "", motif: "" }),
    compteOR.expliquerRefus("une image", { etiquette: "k", proprietaire: "personnel", jamaisCredite: true, consomme: 0, plafond: null, plafondRestant: null }, { detail: "", motif: "" }),
  ]) {
    assert.match(m, routeur.ECHEC_RECUPERABLE);
  }
});

test("image Gemini : un quota nul de l'offre gratuite n'est pas présenté comme un excès passager", () => {
  const image = charger("lib/ai/image.ts", { "drizzle-orm": {}, "@/lib/db": {}, "@/lib/crypto": {} });
  const gratuit = image.refusGemini(429, "You exceeded your current quota, please check your plan and billing details.\n* Quota exceeded for metric: generativelanguage.googleapis.com/generate_content_free_tier_requests, limit: 0, model: gemini-3.1-flash-image", "gemini-3.1-flash-image");
  assert.match(gratuit, /^Gemini \(429\) : quota nul/);
  assert.match(gratuit, /offre gratuite/);
  assert.match(gratuit, /facturation/);

  const coupe = image.refusGemini(429, "You exceeded your current quota, please check your plan and billing details.", "gemini-3.1-flash-image");
  assert.match(coupe, /quota dépassé/);
  assert.match(coupe, /offre gratuite/);

  // Tout autre refus garde le texte de Google, sans interprétation.
  assert.equal(image.refusGemini(400, "API key not valid.", "m"), "API key not valid.");
  assert.equal(image.refusGemini(500, "", "m"), "Gemini a répondu 500.");
});

test("clip : le suivi distingue l'attente, la réussite et l'échec", async () => {
  const enCours = fauxOpenRouter([{ corps: { status: "in_progress" } }]);
  assert.deepEqual(await video.etatVideo("cle", "vid_abc123", enCours.appel), { statut: "encours" });

  const inconnu = fauxOpenRouter([{ corps: { status: "queued_for_review" } }]);
  assert.deepEqual(await video.etatVideo("cle", "vid_abc123", inconnu.appel), { statut: "encours" }, "un état inconnu se traite comme une attente, pas comme une panne");

  const fini = fauxOpenRouter([{ corps: { status: "completed", unsigned_urls: ["https://openrouter.ai/api/v1/videos/vid_abc123/content?index=0"], usage: { cost: 0.62 } } }]);
  assert.deepEqual(await video.etatVideo("cle", "vid_abc123", fini.appel), {
    statut: "termine",
    adresse: "https://openrouter.ai/api/v1/videos/vid_abc123/content?index=0",
    cout: 0.62,
  });

  const rate = fauxOpenRouter([{ corps: { status: "failed", error: { message: "Content policy" } } }]);
  assert.deepEqual(await video.etatVideo("cle", "vid_abc123", rate.appel), { statut: "echec", erreur: "Content policy" });
});

test("clip : la clé du formateur n'est jamais envoyée ailleurs que chez OpenRouter", async () => {
  // Une réponse qui désignerait un autre serveur ne doit pas être suivie.
  const piege = fauxOpenRouter([{ corps: { status: "completed", unsigned_urls: ["https://pirate.example/vol?cle="] } }]);
  const etat = await video.etatVideo("cle", "vid_abc123", piege.appel);
  assert.equal(etat.statut, "echec");

  for (const mauvaise of ["https://pirate.example/x", "http://openrouter.ai/x", "https://openrouter.ai.pirate.example/x", "pas une adresse"]) {
    assert.equal(video.adresseSure(mauvaise), false, mauvaise);
    await assert.rejects(video.telechargerVideo("cle", mauvaise, fauxOpenRouter([{}]).appel), /inattendue/);
  }
  assert.equal(video.adresseSure("https://openrouter.ai/api/v1/videos/x/content?index=0"), true);

  for (const id of ["", "ab", "../../etc/passwd", "vid abc", "a/b", "x?y=1"]) {
    assert.equal(video.idValide(id), false, id);
    const { appel, appels } = fauxOpenRouter([{}]);
    assert.equal((await video.etatVideo("cle", id, appel)).statut, "echec");
    assert.equal(appels.length, 0, "aucun appel pour un identifiant douteux");
  }
});

test("clip : le fichier téléchargé garde son type, avec la clé en en-tête", async () => {
  const octets = new Uint8Array([0, 0, 0, 24, 102, 116, 121, 112]).buffer;
  const { appel, appels } = fauxOpenRouter([{ type: "video/mp4; codecs=avc1", octets }]);
  const r = await video.telechargerVideo("sk-or-CLE", "https://openrouter.ai/api/v1/videos/v/content?index=0", appel);
  assert.equal(r.mime, "video/mp4");
  assert.equal(r.donnees.length, 8);
  assert.equal(appels[0].entetes.Authorization, "Bearer sk-or-CLE");

  const sansType = fauxOpenRouter([{ type: "application/octet-stream", octets }]);
  assert.equal((await video.telechargerVideo("c", "https://openrouter.ai/x", sansType.appel)).mime, "video/mp4");
});
