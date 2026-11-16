const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const ts = require("typescript");

// ============================================================
// Génération de cours — ce qui se vérifie sans appeler aucun modèle.
//
// Le vrai code TypeScript est exécuté tel quel : aucune copie, aucune
// réécriture. Rien ici ne touche au réseau ni à la base ; la recherche de
// vidéos reçoit une fausse fonction d'appel.
//
//   node --test tests/generation.test.cjs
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

const diaporama = charger("lib/diaporama.ts");
const { assemblerCours } = charger("lib/ai-parsers/assembler.ts");
const youtube = charger("lib/ai/youtube-recherche.ts");
const { aiCourseToEntity } = charger("lib/course-store.ts", { "./demo-data": { demoCourses: [] } });
const { texteVoix } = charger("lib/export-voix.ts");

// ── Diaporama ───────────────────────────────────────────────────────────

test("diaporama : la réponse du modèle est bornée et nettoyée", () => {
  const brut = Array.from({ length: 14 }, (_, i) => ({
    titre: `**Titre ${i}**`,
    points: ["- premier", "* deuxième", "", "troisième", "quatrième", "cinquième", "sixième"],
    narration: "## Intro\nUne **phrase** dite à voix haute.",
    image_prompt: "flat illustration",
  }));
  const propre = diaporama.assainirDiaporama(brut);

  assert.equal(propre.length, diaporama.MAX_DIAPOS, "pas plus de huit diapositives");
  assert.equal(propre[0].titre, "Titre 0", "le gras est retiré du titre");
  assert.deepEqual(propre[0].points, ["premier", "deuxième", "troisième", "quatrième", "cinquième"]);
  // Une synthèse vocale prononcerait les dièses et les astérisques.
  assert.equal(propre[0].narration, "Intro Une phrase dite à voix haute.");
  assert.equal(
    propre.filter((d) => d.image_prompt).length,
    diaporama.MAX_IMAGES_PAR_DIAPORAMA,
    "deux illustrations au plus, quoi qu'en dise le modèle"
  );
});

test("diaporama : une réponse mal formée ne casse rien", () => {
  assert.deepEqual(diaporama.assainirDiaporama(null), []);
  assert.deepEqual(diaporama.assainirDiaporama("cinq diapositives"), []);
  assert.deepEqual(diaporama.assainirDiaporama([null, 3, {}, { titre: "", points: [], narration: " " }]), []);

  // Des points rendus en une seule chaîne, comme le font certains modèles.
  const [d] = diaporama.assainirDiaporama([{ titre: "T", points: "un\ndeux", narration: "" }]);
  assert.deepEqual(d.points, ["un", "deux"]);
});

test("diaporama : la voix lit le commentaire, sinon le titre et les points", () => {
  assert.equal(
    diaporama.paroleDe({ title: "T", points: ["a"], narration: "  Le commentaire.  " }),
    "Le commentaire."
  );
  assert.equal(
    diaporama.paroleDe({ title: "Les zones", points: ["Côté piste", "Côté ville !"], narration: "" }),
    "Les zones. Côté piste. Côté ville !"
  );
  assert.equal(diaporama.paroleDe({ title: "", points: [], narration: "" }), "");
});

test("diaporama : l'audio d'un export dit exactement ce que le bloc affiche", () => {
  const slides = diaporama.versDiapositives([
    { titre: "Un", points: ["a"], narration: "Première." },
    { titre: "Deux", points: ["b", "c"], narration: "" },
  ]);
  const bloc = { id: "b", type: "diaporama", slides };
  assert.equal(texteVoix(bloc), "Première. Deux. b. c.");
  assert.equal(texteVoix(bloc), diaporama.paroleDuDiaporama(slides));
});

// ── Assemblage ──────────────────────────────────────────────────────────

const PLAN = {
  title: "Sécurité piste",
  description: "d",
  objectives: ["o"],
  modules: [
    { title: "M1", lessons: [{ title: "L1", media_ids: ["img-1"] }, { title: "L2" }] },
    { title: "M2", lessons: [{ title: "L3" }] },
  ],
};

test("assemblage : aucun champ produit par le rédacteur n'est perdu en route", () => {
  const complet = {
    text_content: "texte",
    besoin_image: true,
    image_prompt: "p",
    image_caption: "c",
    besoin_video: true,
    video_search: "marshalling signals",
    citation: { texte: "Voir avant d'agir.", role: "Chef d'escale" },
    accordeon: [{ titre: "t", contenu: "c" }],
    chiffres: [{ valeur: "87", unite: "%", libelle: "l" }],
    diaporama: [{ titre: "T", points: ["p"], narration: "n" }],
    exercise: "e",
    quiz: [{ question: "q", options: ["a", "b"], correct_index: 0, explanation: "x" }],
  };
  const cours = assemblerCours(PLAN, [complet, undefined, { text_content: "trois" }]);

  const l1 = cours.modules[0].lessons[0];
  for (const champ of Object.keys(complet)) {
    assert.deepEqual(l1[champ], complet[champ], `le champ « ${champ} » doit être recopié`);
  }
  assert.equal(l1.title, "L1");
  assert.deepEqual(l1.media_ids, ["img-1"]);

  // Une leçon dont la rédaction a échoué garde sa place, vide.
  assert.equal(cours.modules[0].lessons[1].text_content, "");
  // L'ordre de lecture est respecté d'un module à l'autre.
  assert.equal(cours.modules[1].lessons[0].text_content, "trois");
});

// ── Du cours généré aux blocs ───────────────────────────────────────────

function coursDEssai(lecon) {
  return aiCourseToEntity(
    { title: "C", description: "", objectives: [], modules: [{ title: "M", lessons: [lecon] }] },
    "org",
    [],
    { voix: { lang: "fr", voice_id: "fr-FR-HenriNeural" } }
  );
}

test("blocs : le diaporama ouvre la leçon, la voix est activée", () => {
  const cours = coursDEssai({
    title: "L",
    text_content: "## Section\n\nUn **mot**.",
    diaporama: [
      { titre: "Un", points: ["a"], narration: "n1", image_url: "/api/media/abc.png" },
      { titre: "Deux", points: ["b"], narration: "n2" },
    ],
    chiffres: [{ valeur: "3", libelle: "zones" }],
    exercise: "Faites ceci.",
  });
  const blocs = cours.modules[0].lessons[0].blocks;

  assert.deepEqual(
    blocs.map((b) => b.type),
    ["heading", "diaporama", "text", "kpi", "heading", "text"]
  );
  assert.equal(blocs[1].slides.length, 2);
  assert.equal(blocs[1].slides[0].image, "/api/media/abc.png");
  assert.equal(blocs[1].slides[1].image, undefined);

  assert.equal(cours.voice.enabled, true);
  assert.equal(cours.voice.voice_id, "fr-FR-HenriNeural");
  assert.equal(cours.voice.autoplay, false, "un cours ne se met pas à parler tout seul");
  assert.ok(blocs.filter((b) => b.type === "text").every((b) => b.voice === true));
});

test("blocs : sans option de voix, rien n'est activé", () => {
  const cours = aiCourseToEntity(
    { title: "C", description: "", objectives: [], modules: [{ title: "M", lessons: [{ title: "L", text_content: "t" }] }] },
    "org"
  );
  assert.equal(cours.voice, undefined);
  assert.ok(cours.modules[0].lessons[0].blocks.every((b) => !b.voice));
});

test("blocs : plus aucun lecteur YouTube « recherche », mort depuis 2020", () => {
  const trouvee = coursDEssai({
    title: "L",
    text_content: "t",
    besoin_video: true,
    video_search: "marshalling signals",
    video_url: "https://www.youtube.com/watch?v=qHzKDatUx-c",
    video_titre: "Signaux des agents de piste",
  });
  const v1 = trouvee.modules[0].lessons[0].blocks.find((b) => b.type === "video");
  assert.equal(v1.url, "https://www.youtube.com/watch?v=qHzKDatUx-c");
  assert.equal(v1.title, "Signaux des agents de piste");

  const introuvable = coursDEssai({
    title: "L",
    text_content: "t",
    besoin_video: true,
    video_search: "marshalling signals",
  });
  const v2 = introuvable.modules[0].lessons[0].blocks.find((b) => b.type === "video");
  assert.equal(v2.url, "", "emplacement vide : le lecteur ne l'affiche pas à l'étudiant");
  assert.equal(v2.title, "À choisir — marshalling signals");

  assert.ok(!JSON.stringify([trouvee, introuvable]).includes("listType=search"));

  const sans = coursDEssai({ title: "L", text_content: "t", besoin_video: false, video_search: "x" });
  assert.equal(sans.modules[0].lessons[0].blocks.some((b) => b.type === "video"), false);
});

// ── Recherche de vidéos ─────────────────────────────────────────────────

function fauxYoutube({ items, durees, statut = 200, erreur }) {
  const appels = [];
  const appel = async (url, init) => {
    appels.push({ url, entetes: init?.headers ?? {} });
    if (statut !== 200) return { ok: false, status: statut, json: async () => ({ error: erreur }) };
    if (url.includes("/search?")) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          items: items.map(([id, titre]) => ({ id: { videoId: id }, snippet: { title: titre, channelTitle: "Chaîne" } })),
        }),
      };
    }
    return {
      ok: true,
      status: 200,
      json: async () => ({
        items: Object.entries(durees).map(([id, d]) => ({ id, contentDetails: { duration: d } })),
      }),
    };
  };
  return { appel, appels };
}

test("vidéo : les durées ISO sont comprises", () => {
  assert.equal(youtube.dureeIso("PT4M13S"), 253);
  assert.equal(youtube.dureeIso("PT1H2M"), 3720);
  assert.equal(youtube.dureeIso("PT20S"), 20);
  assert.equal(youtube.dureeIso(""), 0);
  assert.equal(youtube.dureeIso("n'importe quoi"), 0);
});

test("vidéo : le premier résultat de durée raisonnable, pas un Short", async () => {
  const { appel, appels } = fauxYoutube({
    items: [
      ["aaaaaaaaaaa", "Un Short"],
      ["bbbbbbbbbbb", "Signaux &amp; gestes de l&#39;agent"],
      ["ccccccccccc", "Conférence de deux heures"],
    ],
    durees: { aaaaaaaaaaa: "PT20S", bbbbbbbbbbb: "PT4M13S", ccccccccccc: "PT2H" },
  });
  const video = await youtube.chercherVideo("marshalling signals", "AIzaCLE-SECRETE", { langue: "fr", appel });

  assert.equal(video.url, "https://www.youtube.com/watch?v=bbbbbbbbbbb");
  assert.equal(video.titre, "Signaux & gestes de l'agent", "les entités HTML sont décodées");
  assert.equal(video.duree, 253);

  const recherche = new URL(appels[0].url);
  assert.equal(recherche.searchParams.get("videoEmbeddable"), "true");
  assert.equal(recherche.searchParams.get("safeSearch"), "strict");
  assert.equal(recherche.searchParams.get("relevanceLanguage"), "fr");
  // La clé voyage dans un en-tête : une adresse finit dans les journaux.
  assert.ok(appels.every((a) => !a.url.includes("AIzaCLE-SECRETE")));
  assert.ok(appels.every((a) => a.entetes["X-Goog-Api-Key"] === "AIzaCLE-SECRETE"));
});

test("vidéo : rien de convenable vaut mieux qu'une vidéo à côté", async () => {
  const vide = fauxYoutube({ items: [], durees: {} });
  assert.equal(await youtube.chercherVideo("x y z", "cle", { appel: vide.appel }), null);

  const queDesShorts = fauxYoutube({ items: [["aaaaaaaaaaa", "Short"]], durees: { aaaaaaaaaaa: "PT15S" } });
  assert.equal(await youtube.chercherVideo("x y z", "cle", { appel: queDesShorts.appel }), null);

  assert.equal(await youtube.chercherVideo("   ", "cle", { appel: vide.appel }), null);
});

test("vidéo : une clé qui pose problème le dit clairement", async () => {
  const nonActivee = fauxYoutube({
    items: [],
    durees: {},
    statut: 403,
    erreur: { message: "YouTube Data API v3 has not been used in project 1 before or it is disabled.", errors: [{ reason: "accessNotConfigured" }] },
  });
  await assert.rejects(youtube.chercherVideo("x y z", "cle", { appel: nonActivee.appel }), /n'est pas activée/);

  const quota = fauxYoutube({ items: [], durees: {}, statut: 403, erreur: { errors: [{ reason: "quotaExceeded" }] } });
  await assert.rejects(youtube.chercherVideo("x y z", "cle", { appel: quota.appel }), /Quota YouTube/);
});

// ── Illustrations ───────────────────────────────────────────────────────

test("blocs : une illustration n'existe que si elle a été produite", () => {
  // Le rédacteur en voulait une, mais aucune clé d'images n'a répondu.
  const sans = coursDEssai({ title: "L", text_content: "t", besoin_image: true, image_prompt: "a diagram" });
  assert.equal(sans.modules[0].lessons[0].blocks.some((b) => b.type === "image"), false);

  const avec = coursDEssai({
    title: "L",
    text_content: "t",
    besoin_image: true,
    image_prompt: "a diagram",
    image_url: "/api/media/11111111-2222-3333-4444-555555555555.png",
    image_caption: "Les zones",
  });
  const image = avec.modules[0].lessons[0].blocks.find((b) => b.type === "image");
  assert.equal(image.url, "/api/media/11111111-2222-3333-4444-555555555555.png");
  assert.equal(image.caption, "Les zones");

  // Plus aucune adresse du service gratuit, qui répond 402 au-delà d'une
  // image toutes les 45 secondes — donc à presque tous les apprenants.
  const coursSansCle = aiCourseToEntity(
    { title: "C", description: "", objectives: [], cover_image_prompt: "a cover", modules: [{ title: "M", lessons: [{ title: "L", text_content: "t", image_prompt: "x" }] }] },
    "org"
  );
  assert.ok(!JSON.stringify([sans, avec, coursSansCle]).includes("pollinations"));
  assert.ok(coursSansCle.cover_image, "la couverture retombe sur une photo, pas sur rien");
});

// ── Cours déjà enregistrés ──────────────────────────────────────────────

test("vidéo : l'ancien lecteur « recherche » des cours en base est reconnu", () => {
  const video = charger("lib/video.ts");
  const morte = "https://www.youtube.com/embed?listType=search&list=marshalling%20signals%20aircraft";

  assert.equal(video.requeteRechercheMorte(morte), "marshalling signals aircraft");
  assert.equal(video.videoAffichable(morte), false, "plus de cadre vide chez l'étudiant");
  assert.equal(video.videoAffichable(""), false);
  assert.equal(video.videoAffichable("   "), false);

  // Tout ce qui se lit réellement reste affiché.
  for (const bonne of [
    "https://www.youtube.com/watch?v=qHzKDatUx-c",
    "https://www.youtube.com/embed/qHzKDatUx-c",
    "https://www.youtube.com/embed/videoseries?list=PLabc",
    "https://vimeo.com/123456789",
    "/api/media/11111111-2222-3333-4444-555555555555.mp4",
  ]) {
    assert.equal(video.requeteRechercheMorte(bonne), null, bonne);
    assert.equal(video.videoAffichable(bonne), true, bonne);
  }
});

// ── Intégration en iframe : domaines déclarés ───────────────────────────

const embed = charger("lib/domaines-embed.ts");

test("iframe : la saisie d'un domaine est ramenée au nom du site", () => {
  for (const [saisie, attendu] of [
    ["acme.fr", "acme.fr"],
    ["https://www.Acme.fr/", "acme.fr"],
    ["http://acme.fr:8080/formations?x=1#y", "acme.fr"],
    ["  FORMATION.acme.fr  ", "formation.acme.fr"],
    ["*.acme.fr", "acme.fr"],
    ["acme.fr.", "acme.fr"],
    ["https://moi:secret@acme.fr/", "acme.fr"],
  ]) {
    assert.equal(embed.normaliserDomaine(saisie), attendu, saisie);
  }
  for (const faux of ["", "acme", "localhost", "*", "http://", "acme..fr", "-acme.fr", "ac me.fr", "192.168.1.10", "fr"]) {
    assert.equal(embed.normaliserDomaine(faux), null, faux);
  }
});

test("iframe : plusieurs domaines, doublons retirés, erreurs signalées", () => {
  const lu = embed.lireDomaines("acme.fr, https://www.acme.fr\nintranet.acme.fr ; pas un domaine");
  assert.deepEqual(lu.domaines, ["acme.fr", "intranet.acme.fr"]);
  // Rien n'est écarté en silence : un domaine mal tapé qui disparaît, c'est
  // une intégration muette et personne pour savoir pourquoi.
  assert.deepEqual(lu.invalides, ["pas", "un", "domaine"]);
  assert.equal(embed.ecrireDomaines(lu.domaines), "acme.fr, intranet.acme.fr");

  assert.deepEqual(embed.lireDomaines(null), { domaines: [], invalides: [] });
  assert.equal(
    embed.lireDomaines(Array.from({ length: 30 }, (_, i) => `site${i}.fr`).join(",")).domaines.length,
    embed.MAX_DOMAINES
  );
});

test("iframe : un sous-domaine passe, un nom qui ressemble ne passe pas", () => {
  const d = ["acme.fr"];
  assert.equal(embed.hoteAutorise("acme.fr", d), true);
  assert.equal(embed.hoteAutorise("www.acme.fr", d), true);
  assert.equal(embed.hoteAutorise("formation.acme.fr", d), true);
  assert.equal(embed.hoteAutorise("ACME.FR", d), true);

  assert.equal(embed.hoteAutorise("mechant-acme.fr", d), false, "pas de frontière de point");
  assert.equal(embed.hoteAutorise("acme.fr.pirate.com", d), false, "le domaine déclaré en préfixe");
  assert.equal(embed.hoteAutorise("acme.com", d), false);
  assert.equal(embed.hoteAutorise("fr", d), false);
  assert.equal(embed.hoteAutorise("", d), false);
  assert.equal(embed.hoteAutorise("acme.fr", []), false);
});

test("iframe : la décision, cas par cas", () => {
  const base = { payante: false, domaines: ["acme.fr"] };
  const refus = (demande) => {
    const r = embed.deciderIntegration(demande);
    return r.autorise ? "autorisé" : r.motif;
  };

  assert.equal(refus({ ...base, referent: "https://acme.fr/" }), "autorisé");
  assert.equal(refus({ ...base, referent: "https://formation.acme.fr/page?x=1" }), "autorisé");

  // Un site tiers qui recopie le code d'intégration : son navigateur dit qui il est.
  assert.equal(refus({ ...base, referent: "https://pirate.com/" }), "domaine-non-autorise");
  // … ou se tait, s'il le lui demande : le silence est refusé lui aussi.
  assert.equal(refus({ ...base, referent: null }), "origine-inconnue");
  assert.equal(refus({ ...base, referent: "" }), "origine-inconnue");
  assert.equal(refus({ ...base, referent: "about:blank" }), "origine-inconnue");
  assert.equal(refus({ ...base, referent: "javascript:alert(1)" }), "origine-inconnue");

  // Aucun domaine déclaré : l'intégration n'est pas activée, même chez soi.
  assert.equal(refus({ payante: false, domaines: [], referent: "https://acme.fr/" }), "aucun-domaine");

  // Le prix passe AVANT tout : un domaine déclaré n'ouvre pas une formation payante.
  assert.equal(refus({ payante: true, domaines: ["acme.fr"], referent: "https://acme.fr/" }), "payante");

  // Le site vu par le serveur est restitué : c'est lui que l'administrateur doit déclarer.
  assert.equal(embed.deciderIntegration({ ...base, referent: "https://www.autre.fr/x" }).hote, "www.autre.fr");
});
