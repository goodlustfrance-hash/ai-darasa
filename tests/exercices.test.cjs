const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const ts = require("typescript");

// ============================================================
// Exercices pratiques et langue de la formation — ce qui se vérifie sans base
// ni modèle.
//
// Le vrai code TypeScript est exécuté tel quel, comme dans
// tests/generation.test.cjs.
//
//   node --test tests/exercices.test.cjs
// ============================================================

const RACINE = path.resolve(__dirname, "..");
const cache = new Map();

function charger(fichier, bouchons = {}) {
  const chemin = path.resolve(RACINE, fichier);
  if (cache.has(chemin)) return cache.get(chemin).exports;

  const source = ts.transpileModule(fs.readFileSync(chemin, "utf8"), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
  }).outputText;

  const module = { exports: {} };
  cache.set(chemin, module);

  const requerir = (nom) => {
    if (nom === "server-only") return {};
    if (Object.hasOwn(bouchons, nom)) return bouchons[nom];
    if (nom.startsWith("@/")) return charger(`${nom.slice(2)}.ts`, bouchons);
    if (nom.startsWith(".")) {
      const relatif = path.relative(RACINE, path.resolve(path.dirname(chemin), nom));
      return charger(`${relatif}.ts`, bouchons);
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

const exo = charger("lib/exercices.ts");
const langues = charger("lib/langue-formation.ts");
const { aiCourseToEntity } = charger("lib/course-store.ts", { "./demo-data": { demoCourses: [] } });

const titre = (content) => ({ id: `h-${content}`, type: "heading", content, level: 3 });
const texte = (id, extra = {}) => ({ id, type: "text", content: "Listez les interventions.", ...extra });

// ── Reconnaître un exercice ─────────────────────────────────────────────────

test("un texte sous « Exercice pratique » est un exercice, sans rien cocher", () => {
  // C'est la forme de toutes les formations créées avant les réponses.
  const blocs = [titre("Introduction"), texte("a"), titre("Exercice pratique"), texte("b")];
  assert.equal(exo.estExercice(blocs, 1), false);
  assert.equal(exo.estExercice(blocs, 3), true);
  // Le titre lui-même n'attend pas de réponse.
  assert.equal(exo.estExercice(blocs, 2), false);
});

test("le titre est reconnu malgré la casse, la ponctuation, un émoji ou la langue", () => {
  for (const t of [
    "EXERCICE PRATIQUE",
    "Exercice pratique :",
    "✍️ Exercice pratique",
    "Cas pratique",
    "Practical exercise",
    "Ejercicio práctico",
    "Exercício prático",
    "تمرين عملي",
  ]) {
    assert.equal(exo.estExercice([titre(t), texte("x")], 1), true, t);
  }
  // Un titre de section ordinaire ne fait pas un exercice du texte qui suit.
  for (const t of ["Les exercices de sécurité incendie", "Introduction", "Exercice pratique corrigé en vidéo"]) {
    assert.equal(exo.estExercice([titre(t), texte("x")], 1), false, t);
  }
});

test("le choix du formateur l'emporte, dans les deux sens", () => {
  // Coché sans titre au-dessus : c'est un exercice.
  assert.equal(exo.estExercice([titre("Introduction"), texte("a", { exercice: true })], 1), true);
  // Décoché sous le titre : ce n'en est plus un.
  assert.equal(exo.estExercice([titre("Exercice pratique"), texte("a", { exercice: false })], 1), false);
});

test("seul un bloc de texte peut être un exercice", () => {
  const blocs = [titre("Exercice pratique"), { id: "q", type: "quiz", title: "Quiz", questions: [] }];
  assert.equal(exo.estExercice(blocs, 1), false);
  assert.equal(exo.estExercice(blocs, 7), false);
});

test("les exercices d'une formation sont relevés avec leur leçon et leur consigne", () => {
  const cours = {
    modules: [
      {
        title: "Module A",
        lessons: [
          { id: "l1", title: "Leçon 1", blocks: [titre("Exercice pratique"), texte("b1")] },
          { id: "l2", title: "Leçon 2", blocks: [texte("b2")] },
        ],
      },
      { title: "Module B", lessons: [{ id: "l3", title: "Leçon 3", blocks: [texte("b3", { exercice: true })] }] },
    ],
  };
  assert.deepEqual(
    exo.exercicesDuCours(cours).map((x) => [x.blockId, x.lessonId, x.moduleTitle]),
    [
      ["b1", "l1", "Module A"],
      ["b3", "l3", "Module B"],
    ]
  );
  assert.equal(exo.exercicesDuCours(cours)[0].consigne, "Listez les interventions.");
  // Une formation sans contenu ne fait rien planter.
  assert.deepEqual(exo.exercicesDuCours({ modules: [] }), []);
});

// ── L'aller-retour apprenant / formateur ───────────────────────────────────

test("ce que l'apprenant peut faire dépend de l'état de son dernier envoi", () => {
  assert.equal(exo.suiteAttendue(null), "premier");
  assert.equal(exo.suiteAttendue({ statut: "SUBMITTED" }), "modifier");
  assert.equal(exo.suiteAttendue({ statut: "TO_REVISE" }), "reprendre");
  // Validé : plus rien à envoyer, le serveur refuse lui aussi.
  assert.equal(exo.suiteAttendue({ statut: "VALIDATED" }), "termine");
});

test("le dernier envoi de chaque exercice est celui de la plus haute tentative", () => {
  const envois = [
    { block_id: "a", tentative: 1, id: "a1" },
    { block_id: "b", tentative: 1, id: "b1" },
    { block_id: "a", tentative: 3, id: "a3" },
    { block_id: "a", tentative: 2, id: "a2" },
  ];
  const derniers = exo.derniersParBloc(envois);
  assert.equal(derniers.get("a").id, "a3");
  assert.equal(derniers.get("b").id, "b1");
});

test("une réponse est bornée et débarrassée de ce qui n'est pas du texte", () => {
  assert.equal(exo.nettoyerReponse("  bonjour\r\nligne 2  "), "bonjour\nligne 2");
  assert.equal(exo.nettoyerReponse("a\u0000b\u0007c"), "abc");
  assert.equal(exo.nettoyerReponse("a\n\n\n\n\n\nb"), "a\n\n\nb");
  assert.equal(exo.nettoyerReponse("x".repeat(exo.REPONSE_MAX + 500)).length, exo.REPONSE_MAX);
  assert.equal(exo.nettoyerReponse(null), "");
  assert.equal(exo.nettoyerReponse({ piege: true }), "[object Object]");
});

// ── La génération marque ses exercices ──────────────────────────────────────

const coursIA = {
  title: "Coordination en escale",
  description: "d",
  objectives: [],
  modules: [
    {
      title: "M1",
      lessons: [
        {
          title: "L1",
          text_content: "Texte de la leçon.",
          exercise: "Listez les interventions à prévoir.",
          quiz: [{ question: "Q ?", options: ["a", "b"], correct_index: 0, explanation: "e" }],
        },
      ],
    },
  ],
};

test("une formation générée marque son exercice et déclare sa langue", () => {
  const cours = aiCourseToEntity(coursIA, "org", [], { langue: "fr" });
  assert.equal(cours.lang, "fr");
  const exercices = exo.exercicesDuCours(cours);
  assert.equal(exercices.length, 1);
  assert.equal(exercices[0].consigne, "Listez les interventions à prévoir.");
  const blocs = cours.modules[0].lessons[0].blocks;
  assert.equal(blocs.find((b) => b.exercice === true)?.type, "text");
});

test("les intitulés posés par la génération suivent la langue de la formation", () => {
  for (const code of ["fr", "en", "es", "pt", "ar"]) {
    const cours = aiCourseToEntity(coursIA, "org", [], { langue: code });
    const blocs = cours.modules[0].lessons[0].blocks;
    const titres = blocs.filter((b) => b.type === "heading").map((b) => b.content);
    assert.ok(titres.includes(langues.INTITULES[code].exercice), `${code} : ${titres}`);
    assert.equal(blocs.find((b) => b.type === "quiz").title, langues.INTITULES[code].quiz);
    // Et l'exercice reste reconnu, quel que soit son intitulé.
    assert.equal(exo.exercicesDuCours(cours).length, 1, code);
  }
  // Sans langue déclarée, la formation suit sa voix, puis le français.
  assert.equal(aiCourseToEntity(coursIA, "org", [], { voix: { lang: "es", voice_id: "v" } }).lang, "es");
  assert.equal(aiCourseToEntity(coursIA, "org").lang, "fr");
});

// ── La langue des illustrations ─────────────────────────────────────────────

test("la langue d'une formation : déclarée, sinon celle de sa voix, sinon le français", () => {
  assert.equal(langues.langueDuCours({ lang: "pt", voice: { lang: "en" } }), "pt");
  assert.equal(langues.langueDuCours({ voice: { lang: "en" } }), "en");
  assert.equal(langues.langueDuCours({}), "fr");
  assert.equal(langues.langueDuCours(null), "fr");
  // Une valeur inconnue ne passe pas telle quelle au générateur.
  assert.equal(langues.langueDuCours({ lang: "klingon" }), "fr");
  assert.equal(langues.langueValide("<script>"), "fr");
});

test("la consigne d'image garde la demande et impose la langue des mots affichés", () => {
  const demande = 'Clean infographic of an aircraft turnaround, labeled "Loading" and "Refuelling"';
  const fr = langues.consigneImage(demande, "fr");
  assert.ok(fr.startsWith(demande));
  assert.match(fr, /must be written in French \(Français\)/);
  assert.match(fr, /Never write a word in English/);

  // En anglais, on n'interdit évidemment pas l'anglais.
  const en = langues.consigneImage(demande, "en");
  assert.match(en, /must be written in English/);
  assert.doesNotMatch(en, /Never write a word in English/);

  assert.match(langues.consigneImage(demande, "ar"), /Arabic script, laid out right to left/);
  for (const l of langues.LANGUES_FORMATION) {
    assert.ok(langues.consigneImage("x", l.code).includes(l.enAnglais), l.code);
  }
});

test("le rédacteur reçoit la langue de rédaction et celle des mots d'une image", () => {
  assert.match(langues.regleDeLangue("fr"), /FRANÇAIS/);
  const es = langues.regleDeLangue("es");
  assert.match(es, /rédigé en ESPAGNOL/);
  assert.match(es, /DANS l'image/);
  // Les champs JSON ne doivent pas être traduits : le serveur les lit par leur nom.
  assert.match(es, /champs JSON/);
});

test("les routes de génération et d'image lisent toutes la langue", () => {
  for (const f of [
    "app/api/ai/course-outline/route.ts",
    "app/api/ai/course-lesson/route.ts",
    "app/api/ai/regenerer/route.ts",
    "app/api/ai/image/route.ts",
  ]) {
    const code = fs.readFileSync(path.join(RACINE, f), "utf8");
    assert.match(code, /langueValide\(body\.langue\)/, f);
    // Plus de langue écrite en dur dans une consigne.
    assert.doesNotMatch(code, /EN FRANÇAIS/, f);
  }
});

// ── La table ────────────────────────────────────────────────────────────────

test("le fichier SQL de secours et la table créée par l'application sont identiques", () => {
  const code = fs.readFileSync(path.join(RACINE, "lib/db/exercices.ts"), "utf8");
  const dansLeCode = /SQL_TABLE_EXERCICES = `([\s\S]*?)`;/.exec(code)[1];
  const dansLeFichier = fs
    .readFileSync(path.join(RACINE, "deploy/exercices.sql"), "utf8")
    .split("\n")
    .filter((l) => !l.startsWith("--"))
    .join("\n");
  const plat = (s) => s.replace(/\s+/g, " ").replace(/;\s*$/, "").trim();
  assert.equal(plat(dansLeFichier), plat(dansLeCode));
  // Jamais autre chose qu'une création conditionnelle sur cette base.
  assert.match(dansLeCode, /^CREATE TABLE IF NOT EXISTS exercise_submissions/);
  assert.doesNotMatch(dansLeCode, /DROP|ALTER|TRUNCATE/i);
});

test("chaque colonne de la table figure dans le schéma, et réciproquement", () => {
  const code = fs.readFileSync(path.join(RACINE, "lib/db/exercices.ts"), "utf8");
  const sql = /SQL_TABLE_EXERCICES = `([\s\S]*?)`;/.exec(code)[1];
  const colonnesSql = sql
    .split("\n")
    .slice(1)
    .map((l) => l.trim().split(/\s+/)[0])
    .filter((c) => c && !["KEY", ")"].includes(c));

  const schema = fs.readFileSync(path.join(RACINE, "lib/db/schema.ts"), "utf8");
  const bloc = /export const exerciseSubmissions = mysqlTable\(([\s\S]*?)\n\);/.exec(schema)[1];
  const colonnesSchema = Array.from(bloc.matchAll(/(?:fk|varchar|int|text|longtext|mysqlEnum|timestamp)\("([a-z_]+)"/g)).map(
    (m) => m[1]
  );
  assert.deepEqual([...colonnesSql].sort(), ["id", ...colonnesSchema].sort());
});

test("Formateur — seule la leçon demandée est transmise, sans corrigé", async () => {
  const row = { orgId: "organisme", title: "Cours", modules: [{ lessons: [
    { id: "1", title: "Départ", blocks: [
      { type: "text", content: "Objectif pédagogique" },
      { type: "quiz", questions: [{ question: "Pourquoi ?", explanation: "SECRET", correct_index: 1 }] },
      { type: "diaporama", slides: [{ title: "Suite", points: [], narration: "Un exemple" }] },
    ] },
    { id: "2", title: "SECRET", blocks: [] },
  ] }] };
  const db = { select: () => db, from: () => db, where: () => db, limit: () => [row] };
  let me = null;
  let autorise = false;
  const appels = [];
  const { POST } = charger("app/api/ai/formateur/route.ts", {
    "@/lib/auth": { getCurrentUser: () => me },
    "@/lib/db": { getDb: () => db, schema: { courses: { id: "id" } } },
    "drizzle-orm": { eq: () => true },
    "@/lib/db/acces-cours": { accesAuCours: () => ({ ok: autorise }), ligneVersCours: r => r },
    "@/lib/ai-parsers/generate-json": { generateCourseJson: params => {
      appels.push(params);
      return { reponse: "Bien vu !" };
    } },
  });
  const envoyer = (params = {}) => POST(new Request("https://example.org", {
    method: "POST", body: JSON.stringify({
      courseId: "cours", lessonId: "1", question: "Et ensuite ?", orgId: "SECRET",
      historique: [{ question: "Avant ?", reponse: "Premier échange" }], ...params,
    }),
  }));
  assert.equal((await envoyer()).status, 401);
  me = { id: "eleve" };
  assert.equal((await envoyer()).status, 404);
  autorise = true;
  assert.equal((await envoyer({ lessonId: "absente" })).status, 404);
  assert.equal((await envoyer({ question: "x".repeat(801) })).status, 400);
  assert.equal((await envoyer({ historique: Array(5).fill({}) })).status, 400);
  assert.equal(appels.length, 0);
  assert.deepEqual(await (await envoyer()).json(), { reponse: "Bien vu !" });
  assert.equal(appels[0].orgId, "organisme");
  assert.match(appels[0].prompt, /Objectif pédagogique.*Pourquoi.*Un exemple.*Premier échange/s);
  assert.doesNotMatch(appels[0].prompt, /SECRET|correct_index/);
});

test("Formateur — coordonnées de la bonne organisation, sans appel IA ni envoi automatique", async () => {
  cache.delete(path.resolve(RACINE, "app/api/ai/formateur/route.ts"));
  const { demandeContact } = charger("lib/formateur.ts");
  for (const q of ["Contacte le formateur réel", "Comment joindre ma formatrice ?", "Je voudrais parler à un humain", "Son adresse e-mail ?", "Les coordonnées de mon organisme"]) assert.ok(demandeContact(q), q);
  for (const q of ["Que se passe-t-il dans le corps humain ?", "Quel est le rôle du formateur ?", "Explique le contact cutané"]) assert.ok(!demandeContact(q), q);
  const cours = { orgId: "ecole", modules: [{ lessons: [{ id: "l" }] }] };
  const schema = { courses: {}, organizations: { id: "orgId" } };
  const org = { nom: "Ecole", telephone: "+33 1 00 00 00 00", email: "ecole@example.org" };
  const db = { select: () => ({ from: table => ({ where: id => ({
    limit: () => table === schema.courses ? [cours] : id === "ecole" ? [org] : []
  }) }) }) };
  let autorise = false, role = "STUDENT";
  const { POST } = charger("app/api/ai/formateur/route.ts", {
    "@/lib/auth": { getCurrentUser: () => ({ id: "client", role }) },
    "@/lib/db": { getDb: () => db, schema },
    "drizzle-orm": { eq: (_, id) => id },
    "@/lib/db/acces-cours": { accesAuCours: () => ({ ok: autorise }), ligneVersCours: r => r },
    "@/lib/ai-parsers/generate-json": { generateCourseJson: () => assert.fail() },
  });
  const demander = () => POST(new Request("https://example.org", { method: "POST", body: JSON.stringify({
    question: "Peux-tu contacter le formateur réel ?", oral: true, courseId: "c", lessonId: "l", orgId: "intrus", historique: []
  }) }));
  assert.equal((await demander()).status, 404);
  autorise = true;
  assert.deepEqual((await (await demander()).json()).contact, { ...org, ecrire: true });
  role = "PRO_ADMIN";
  assert.deepEqual((await (await demander()).json()).contact, { ...org, ecrire: false });
  org.email = "intrus@example.org?bcc=abc";
  org.telephone = "invalide";
  assert.deepEqual((await (await demander()).json()).contact, { nom: "Ecole", email: "", telephone: "", ecrire: false });
});

test("Formateur vocal — dictée finale unique, annulation et refus du micro", t => {
  const { creerVoixFormateur } = charger("lib/formateur-voix.ts");
  let micro, etat, incident;
  const questions = [];
  class Dictee {
    start() { micro = this; }
    abort() { this.onend(); }
    publier(transcript, isFinal) { this.onresult({ results: [{ 0: { transcript }, isFinal }] }); }
  }
  global.window = { webkitSpeechRecognition: Dictee };
  t.after(() => { delete global.window; });
  const voix = creerVoixFormateur("fr", e => etat = e, e => incident = e);
  const lancer = () => voix.dicter(() => {}, q => questions.push(q));
  lancer();
  assert.equal(micro.lang, "fr-FR");
  assert.equal(micro.continuous, false);
  micro.publier("Comment", false);
  assert.equal(questions.length, 0);
  micro.publier("Comment faire ?", true);
  micro.publier("Doublon", true);
  assert.deepEqual(questions, ["Comment faire ?"]);
  assert.equal(etat, "repos");
  lancer();
  voix.stop();
  micro.publier("Après fermeture", true);
  lancer();
  micro.onerror({ error: "not-allowed" });
  assert.equal(incident, "permission");
  lancer();
  for (const [error, attendu] of Object.entries({network:"reseau", "audio-capture":"appareil", "no-speech":"silence", "service-not-allowed":"permission"})) {
    micro.onerror({ error });
    assert.equal(incident, attendu);
    assert.equal(etat, "repos");
    lancer();
  }
  micro.publier("a".repeat(801), true);
  assert.equal(incident, "longueur");
  assert.equal(questions.length, 1);
});

test("Formateur vocal — lecture, interruption, réponse réseau tardive et secours local", async t => {
  const { creerVoixFormateur } = charger("lib/formateur-voix.ts");
  let etat, son, phrase, lectures = 0;
  const voix = creerVoixFormateur("fr", e => etat = e, () => {});
  const original = global.fetch;
  t.after(() => {
    voix.stop();
    global.fetch = original;
    delete global.Audio;
    delete global.window;
    delete global.SpeechSynthesisUtterance;
  });
  global.Audio = class {
    play() { son = this; lectures++; }
    pause() { this.pauseDemandee = true; }
  };
  global.fetch = async () => new Response("audio");
  const tardive = voix.lire("Attendre");
  voix.stop();
  await tardive;
  assert.equal(lectures, 0);
  await voix.lire("Bonjour");
  assert.equal(etat, "lecture");
  voix.stop();
  assert.equal(son.pauseDemandee, true);
  assert.equal(etat, "repos");
  global.fetch = async () => new Response(null, { status: 503 });
  global.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
  global.window = { speechSynthesis: { speak: p => phrase = p, cancel() {} } };
  await voix.lire("À vous");
  assert.equal(phrase.lang, "fr-FR");
  assert.equal(phrase.text, "À vous");
  phrase.onend();
  assert.equal(etat, "repos");
});

test("Dictée — vocabulaire de la formation et de la leçon, sans correction hors contexte", () => {
  const { preparerDictee } = charger("lib/lexique-dictee.ts");
  const cours = {
    title: "Tricopigmentation capillaire (SMP)",
    lang: "fr",
    modules: [{ title: "colorimétrie", lessons: [{ title: "micropigmentation" }] }],
  };
  const corriger = preparerDictee(cours, ["La dermopigmentation du cuir chevelu."]);
  const question = "quelle est la différence entre tricot pigmentation et dermo pigmentation ?";
  assert.equal(corriger(question), "quelle est la différence entre tricopigmentation et dermopigmentation ?");
  assert.equal(corriger("Tricot-pigmentation, S M P !"), "Tricopigmentation, SMP !");
  assert.equal(corriger("la colori metrie et la micro pigmentation"), "la colorimétrie et la micropigmentation");
  assert.equal(corriger("le tricot, pigmentation"), "le tricot, pigmentation");
  assert.equal(corriger("J’aime le tricot et la peinture."), "J’aime le tricot et la peinture.");
  assert.equal(corriger("la tricopigmentation"), "la tricopigmentation");
  assert.equal(preparerDictee({ title: "Atelier de tricot", modules: [] }, [])(question), question);
  assert.equal(preparerDictee({ ...cours, lang: "en" }, [])("tricot pigmentation"), "tricot pigmentation");
});

test("Dictée — mots composés, accents, acronymes et ambiguïtés", () => {
  const { preparerDictee } = charger("lib/lexique-dictee.ts");
  const corriger = preparerDictee({ title: "JavaScript et HTML", modules: [] },
    ["électrocardiogramme, cybersécurité, micro-services"]);
  assert.equal(corriger("java script et H T M L"), "JavaScript et HTML");
  assert.equal(corriger("l’électro cardio gramme"), "l’électrocardiogramme");
  assert.equal(corriger("cyber securite et micro services"), "cybersécurité et micro-services");
  assert.equal(corriger("micro, services"), "micro, services");
  const ambigu = preparerDictee({ title: "microservices", modules: [] }, ["micro-services"]);
  assert.equal(ambigu("micro services"), "micro services");
});

test("Dictée — mots parasites dans la question réellement dictée et dans d’autres formations", () => {
  const { preparerDictee } = charger("lib/lexique-dictee.ts");
  const cours = { title: "Tricopigmentation", modules: [] };
  const corriger = preparerDictee(cours, ["La dermopigmentation du cuir chevelu"]);
  const attendu = "quelle est la différence entre tricopigmentation et dermopigmentation";
  assert.equal(corriger("quelle est la différence entre tricopigmentation et dermo de pigmentation"), attendu);
  assert.equal(corriger("quelle est la différence entre tricot de pigmentation et dermo euh pigmentation"), attendu);
  assert.equal(corriger(attendu), attendu);
  assert.equal(corriger("Dermo de pigmentation ?"), "Dermopigmentation ?");
  const securite = preparerDictee({ title: "Initiation à la cybersécurité", modules: [] }, []);
  assert.equal(securite("la cyber de sécurité"), "la cybersécurité");
  assert.equal(securite("dermo de pigmentation"), "dermo de pigmentation");
  const anglais = preparerDictee({ title: "cybersecurity", lang: "en", modules: [] }, []);
  assert.equal(anglais("cyber uh security"), "cybersecurity");
  assert.equal(anglais("cyber de security"), "cyber de security");
});

test("Dictée — conserve les prépositions utiles, les pauses et les cas ambigus", () => {
  const { preparerDictee } = charger("lib/lexique-dictee.ts");
  const cours = { title: "Dermopigmentation et microservices", modules: [] };
  const corriger = preparerDictee(cours, ["micro-services"]);
  for (const texte of [
    "la technique de pigmentation", "dermo, de pigmentation", "dermo de la pigmentation",
    "dermo ou pigmentation", "micro de services", "la couleur de la peau",
  ]) assert.equal(corriger(texte), texte);
  const deuxSens = preparerDictee(cours, ["Le micro de services différents"]);
  assert.equal(deuxSens("micro de services"), "micro de services");
});

test("Dictée — corrige l’aperçu et la question finale avant l’envoi unique", t => {
  const { preparerDictee } = charger("lib/lexique-dictee.ts");
  const { creerVoixFormateur } = charger("lib/formateur-voix.ts");
  const corriger = preparerDictee({ title: "Tricopigmentation", modules: [] }, ["dermopigmentation"]);
  const apercus = [], envois = [];
  let micro;
  global.window = { SpeechRecognition: class {
    start() { micro = this; }
    abort() { this.onend(); }
  } };
  const voix = creerVoixFormateur("fr", () => {}, () => {});
  t.after(() => { voix.stop(); delete global.window; });
  voix.dicter(t => apercus.push(t), t => envois.push(t), corriger);
  for (const isFinal of [false, true, true]) {
    micro.onresult({ results: [
      { 0: { transcript: "la tricot" }, isFinal: true },
      { 0: { transcript: "pigmentation et la dermo de" }, isFinal: true },
      { 0: { transcript: "pigmentation" }, isFinal },
    ] });
  }
  const attendu = "la tricopigmentation et la dermopigmentation";
  assert.deepEqual(apercus, [attendu, attendu]);
  assert.deepEqual(envois, [attendu]);
});
