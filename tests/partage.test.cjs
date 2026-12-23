const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const ts = require("typescript");

// ============================================================
// Diffuser une formation hors du site : le fichier exporté doit parler, et le
// lien court doit ouvrir ce qu'il faut à qui il faut.
//
// Le vrai code TypeScript est exécuté tel quel. Aucun appel réseau : la
// synthèse vocale reçoit une fausse fonction `fetch`.
//
//   node --test tests/partage.test.cjs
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

const lire = (f) => fs.readFileSync(path.join(RACINE, f), "utf8");

test("La confirmation ne propose le lecteur que pour un accès actif et unique", async () => {
  let compte = { ok: true, status: "ACTIVE", role: "STUDENT", userId: "test" };
  let cours = [{ id: "dessin" }];
  const requete = {
    select() { return this; }, from() { return this; }, innerJoin() { return this; },
    where() { return this; }, async limit(n) { return cours.slice(0, n); },
  };
  const { POST } = charger("app/api/auth/verify-email/route.ts", {
    "@/lib/db": { isDbConfigured: () => true, getDb: () => requete,
      schema: { enrollments: {}, courses: {}, organizations: {} } },
    "@/lib/auth": {}, "@/lib/email": {},
    "@/lib/rate-limit": { getIp: () => "", rateLimit: () => true },
    "@/lib/verification-email": { consommerVerification: async () => compte },
    "drizzle-orm": { and() {}, eq() {} },
  });
  const verifier = async () => (await POST({ json: async () => ({ token: "test" }) })).json();
  const actif = await verifier();
  assert.equal(actif.destination, "/student/player/dessin");
  assert.match(actif.message, /directement/);
  cours.push({ id: "peinture" });
  assert.equal((await verifier()).destination, "/student");
  cours = [];
  assert.equal((await verifier()).destination, undefined);
  cours = [{ id: "dessin" }];
  compte.status = "PENDING";
  assert.match((await verifier()).message, /validé/);
  compte.status = "SUSPENDED";
  assert.equal((await verifier()).destination, undefined);
  compte = { ok: false, motif: "expire" };
  assert.match((await verifier()).error, /expiré/);
});

test("Le courriel de confirmation reprend le lien du cours sans y transmettre le jeton", async () => {
  const messages = [];
  const avant = process.env;
  try {
    process.env = { ...avant, NEXT_PUBLIC_APP_URL: "https://aidarasa.com", SMTP_HOST: "test.invalid", SMTP_USER: "test", SMTP_PASS: "test" };
    const { emailVerificationAdresse } = charger("lib/email.ts", {
      "@/lib/db": { getDb: () => null },
      nodemailer: { createTransport: () => ({ sendMail: async m => { messages.push(m.html); return {}; } }) },
    });
    const compte = { name: "Test", to: "test@example.invalid", token: "verif+test" };
    const formation = { id: "1", titre: "Dessin <test>", slug: "dessin", org_slug: "atelier-demo", domaine_actif: true, code: "abcd234567" };
    await emailVerificationAdresse({ ...compte, formation });
    await emailVerificationAdresse(compte);
    assert.ok(messages[0].includes('href="https://aidarasa.com/verify-email?token=verif%2Btest"'));
    assert.ok(messages[0].includes('href="https://atelier-demo.aidarasa.com/dessin/abcd234567"'));
    assert.ok(messages[0].includes("Dessin &lt;test&gt;"));
    assert.doesNotMatch(messages[1], /Accéder à ma formation|abcd234567/);
  } finally {
    process.env = avant;
  }
});

test("Le message de l'apprenant va au responsable du cours, sans historique IA ni destinataire imposé", async () => {
  const cours = { orgId: "o", createdBy: "b", title: "Dessin", modules: [{ lessons: [{ id: "l", title: "Couleurs" }] }] };
  const equipe = [{ id: "a", email: "a@example.invalid" }, { id: "b", email: "b@example.invalid" }];
  const schema = { courses: {}, users: {}, organizations: {} };
  const db = { select: () => ({ from: table => ({ where: () => table === schema.users ? equipe : {
    limit: () => table === schema.courses ? [cours] : [{ email: "contact@example.invalid" }]
  } }) }) };
  let ok = true;
  const envois = [];
  const { POST } = charger("app/api/enrollments/formateur/route.ts", {
    "@/lib/auth": { getCurrentUser: async () => ({ id: "1", role: "STUDENT", status: "ACTIVE", email: "eleve@example.invalid" }) },
    "@/lib/db": { getDb: () => db, schema },
    "@/lib/db/acces-cours": { accesAuCours: async () => ({ ok }), ligneVersCours: c => c },
    "@/lib/email": { emailQuestionFormateur: async (...args) => envois.push(args) },
    "@/lib/rate-limit": { rateLimit: () => true },
    "drizzle-orm": { eq() {}, and() {} },
  });
  const demande = (lessonId = "l", message = "Avis ?") => POST(new Request("https://example.invalid", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ courseId: "c", lessonId, message, to: "intrus@example.invalid", historique: "privé" }),
  }));
  assert.equal((await demande("l", " ")).status, 400);
  assert.equal((await demande("autre")).status, 404);
  ok = false;
  assert.equal((await demande()).status, 404);
  assert.equal(envois.length, 0);
  ok = true;
  assert.equal((await demande()).status, 204);
  assert.deepEqual(envois[0], ["b@example.invalid", "eleve@example.invalid", "Dessin", "Couleurs", "Avis ?"]);
  cours.createdBy = "ancien";
  assert.equal((await demande()).status, 204);
  assert.equal(envois[1][0], "contact@example.invalid");
});

test("Un nouveau cours et son invitation avec suivi sont enregistrés ensemble", async () => {
  const schema = { courses: "cours", shareLinks: "liens" };
  const { creerFormationAvecLien } = charger("lib/db/liens-courts.ts", { "@/lib/db": { schema } });
  const { lireCode } = charger("lib/lien-court.ts");
  const cours = { id: "formation", orgId: "atelier", createdBy: "formateur" };
  const ecritures = [];
  let erreur = "ER_DUP_ENTRY";
  let essais = 0;
  let transaction = false;
  const db = {
    async execute() { assert.equal(transaction, false); },
    async transaction(fn) {
      const lot = [];
      transaction = true;
      try {
        await fn({
          insert(table) {
            return { async values(valeur) {
              if (table === schema.shareLinks) {
                essais++;
                if (erreur) {
                  const code = erreur;
                  erreur = null;
                  throw { cause: { code } };
                }
              }
              lot.push([table, valeur]);
            } };
          },
        });
        ecritures.push(...lot);
      } finally {
        transaction = false;
      }
    },
  };
  await creerFormationAvecLien(db, cours);
  assert.equal(essais, 2, "nouveau tirage après collision");
  assert.equal(ecritures.length, 2);
  assert.deepEqual(ecritures[0], ["cours", cours]);
  const code = ecritures[1][1].code;
  assert.ok(code && lireCode(code) === code);
  assert.deepEqual(ecritures[1], ["liens", {
    code, courseId: cours.id, orgId: cours.orgId, createdBy: cours.createdBy, suivi: true,
  }]);
  erreur = "ER_ACCESS_DENIED_ERROR";
  await assert.rejects(creerFormationAvecLien(db, { ...cours, id: "autre" }), /pas pu être créé/);
  assert.equal(essais, 3);
  assert.equal(ecritures.length, 2, "aucune formation partielle");
  assert.match(lire("app/api/courses/route.ts"), /await creerFormationAvecLien\(db,/);
  assert.doesNotMatch(lire("app/api/courses/[courseId]/route.ts"), /creerFormationAvecLien|creerLien\(/);
});

test("Domaines : noms publics courts, distincts et sans collision DNS", () => {
  const { nomDomaineValide, slugOrganisme } = charger("lib/slug.ts");
  assert.equal(slugOrganisme("École d’Art", []), "ecole-dart");
  assert.equal(slugOrganisme("École d’Art", ["ecole-dart"]), "ecole-dart-2");
  assert.equal(slugOrganisme("WWW", ["www-org"]), "www-org-2");
  for (const nom of ["www", "formation", "api", "autodiscover", "autoconfig", "x.y", "a".repeat(64), "../a", ""]) {
    assert.ok(!nomDomaineValide(nom));
    assert.ok(nomDomaineValide(slugOrganisme(nom, [])));
  }
});

test("Domaines : un organisme peut être activé sans recompilation", () => {
  const { adresseApprenant } = charger("lib/adresse-apprenant.ts");
  const site = "https://aidarasa.com";
  const cours = { id: "abc", org_slug: "ecole-dart", slug: "dessin", domaine_actif: false };
  assert.equal(adresseApprenant(site, cours), site + "/ecole-dart/dessin");
  cours.domaine_actif = true;
  assert.equal(adresseApprenant(site, cours), "https://ecole-dart.aidarasa.com/dessin");
  assert.equal(adresseApprenant(site, cours, "k7m2x9qtbn"), "https://ecole-dart.aidarasa.com/dessin/k7m2x9qtbn");
  cours.org_slug = "formation";
  assert.equal(adresseApprenant(site, cours), site + "/formation/dessin");
});

test("Export : les invitations conservent leur code et seuls les domaines activés sont utilisés", () => {
  const { adresseApprenant, correspondAuLien } = charger("lib/adresse-apprenant.ts");
  const base = "https://aidarasa.com";
  const org = "level-up-dermo-solution";
  const cours = { id: "abc", org_slug: org, slug: "tricopigmentation" };
  const code = "k7m2x9qtbn";
  const avant = process.env.NEXT_PUBLIC_DOMAINES_FORMATEURS;
  try {
    process.env.NEXT_PUBLIC_DOMAINES_FORMATEURS = "autre";
    assert.equal(adresseApprenant(base, cours, code), base + "/" + org + "/tricopigmentation/" + code);
    process.env.NEXT_PUBLIC_DOMAINES_FORMATEURS = "autre, " + org;
    const url = "https://level-up-dermo-solution.aidarasa.com/tricopigmentation";
    assert.equal(adresseApprenant(base, cours), url);
    assert.equal(adresseApprenant(base, cours, code), url + "/" + code);
    assert.equal(adresseApprenant(base, { id: "abc" }), base + "/share/abc");
    assert.equal(adresseApprenant(base, { ...cours, org_slug: "autre.com" }, code), base + "/l/" + code);
    assert.equal(adresseApprenant("http://localhost:3000", cours), "http://localhost:3000/" + org + "/tricopigmentation");
    const params = { org, formation: cours.slug };
    assert.ok(correspondAuLien({}, null, null));
    assert.ok(correspondAuLien(params, org, cours.slug));
    assert.ok(!correspondAuLien(params, "autre", cours.slug));
    assert.ok(!correspondAuLien(params, org, "autre"));
  } finally {
    if (avant === undefined) delete process.env.NEXT_PUBLIC_DOMAINES_FORMATEURS;
    else process.env.NEXT_PUBLIC_DOMAINES_FORMATEURS = avant;
  }
});

// ── La voix off dans le fichier exporté ─────────────────────────────────
//
// Le cas réel du 17 novembre 2026 : une formation de onze leçons, la voix
// activée sur un bloc de chacune, écoutée sans souci sur le site — et un
// fichier HTML exporté sans bouton son ni la moindre piste. L'export
// consultait l'interrupteur « Proposer la voix off » du cours, que le lecteur
// du site, lui, ne regarde pas.

const { buildStandaloneHtml } = charger("lib/course-export.ts");
const { genererAudioExport, blocsParlants } = charger("lib/export-audio.ts");
const { texteVoix } = charger("lib/export-voix.ts");

/** Une formation telle que l'éditeur la laisse : aucune voix réglée sur le cours. */
function formation(blocs, voice) {
  return {
    id: "c1",
    org_id: "o1",
    title: "La co-activité en milieu aéroportuaire",
    description: "",
    objectives: [],
    is_published: false,
    created_at: "2026-11-17T00:00:00.000Z",
    ...(voice ? { voice } : {}),
    modules: [{ id: "m1", title: "Accueil", lessons: [{ id: "l1", title: "Agent PMR", blocks: blocs }] }],
  };
}

const PARLANT = { id: "b1", type: "text", content: "Le transport aérien repose sur l'égalité des chances.", voice: true };
const MUET = { id: "b2", type: "text", content: "Un paragraphe sans voix." };

test("export : un bloc dont la voix est activée suffit à faire parler le fichier", () => {
  const html = buildStandaloneHtml(formation([PARLANT, MUET]), "Goodlust", "https://aidarasa.com");
  assert.match(html, /<button class="icon-btn" id="sound"/, "le bouton son est là, sans réglage de voix sur le cours");
  assert.match(html, /data-voice="1" data-audio="a0-0-0"/);

  // Interrupteur explicitement éteint : même réponse, comme dans le lecteur du site.
  const eteint = buildStandaloneHtml(
    formation([PARLANT], { enabled: false, lang: "fr", rate: 1, pitch: 1, autoplay: false, engine: "neural", voice_id: "fr-FR-DeniseNeural" }),
    "Goodlust",
    "https://aidarasa.com"
  );
  assert.match(eteint, /id="sound"/);
});

test("export : sans aucun bloc parlant, pas de bouton qui ne ferait rien", () => {
  const html = buildStandaloneHtml(formation([MUET]), "Goodlust", "https://aidarasa.com");
  assert.doesNotMatch(html, /<button class="icon-btn" id="sound"/);
});

test("export : les pistes sont fabriquées même quand le cours n'a aucun réglage de voix", async () => {
  const appels = [];
  const ancien = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    appels.push({ url, corps: JSON.parse(init.body) });
    return { ok: true, arrayBuffer: async () => new Uint8Array([1, 2, 3, 4]).buffer };
  };
  try {
    const suivi = [];
    const pistes = await genererAudioExport(formation([PARLANT, MUET]), (a) => suivi.push(a));
    assert.deepEqual(Object.keys(pistes), ["a0-0-0"]);
    assert.equal(pistes["a0-0-0"], Buffer.from([1, 2, 3, 4]).toString("base64"));
    assert.equal(appels.length, 1, "un appel par bloc parlant, aucun pour le bloc muet");
    assert.equal(appels[0].url, "/api/ai/tts");
    // Sans réglage, la voix par défaut — la même que celle du lecteur du site.
    assert.equal(appels[0].corps.voice_id, "fr-FR-DeniseNeural");
    assert.equal(appels[0].corps.text, PARLANT.content);
    assert.deepEqual(suivi.at(-1), { faites: 1, total: 1, echecs: 0, octets: 4 });

    // Rien à dire : aucun appel, aucune piste.
    appels.length = 0;
    assert.deepEqual(await genererAudioExport(formation([MUET])), {});
    assert.equal(appels.length, 0);
  } finally {
    globalThis.fetch = ancien;
  }
});

test("export : une piste qui échoue n'empêche pas les autres, et se compte", async () => {
  const ancien = globalThis.fetch;
  let n = 0;
  globalThis.fetch = async () => (++n === 1 ? { ok: false, status: 500 } : { ok: true, arrayBuffer: async () => new Uint8Array([9]).buffer });
  try {
    const suivi = [];
    const second = { ...PARLANT, id: "b3", content: "Deuxième paragraphe lu." };
    const pistes = await genererAudioExport(formation([PARLANT, second]), (a) => suivi.push(a));
    assert.deepEqual(Object.keys(pistes), ["a0-0-1"]);
    assert.equal(suivi.at(-1).echecs, 1);
  } finally {
    globalThis.fetch = ancien;
  }
});

test("export : citation, volets et chiffres clés ont leur piste, comme les textes", () => {
  assert.equal(texteVoix({ id: "q", type: "quote", content: "La sécurité d'abord." }), "La sécurité d'abord.");
  assert.equal(
    texteVoix({ id: "a", type: "accordion", items: [{ title: "Avant le vol", content: "<p>x</p>" }, { title: "À bord", content: "" }] }),
    "Avant le vol. À bord"
  );
  assert.match(texteVoix({ id: "k", type: "kpi", items: [{ value: "48", suffix: "h", label: "Préavis" }] }), /48 h\. Préavis\./);

  const cles = blocsParlants(
    formation([
      { id: "q", type: "quote", content: "La sécurité d'abord.", voice: true },
      { id: "q2", type: "quote", content: "Sans voix." },
    ])
  ).map((b) => b.cle);
  assert.deepEqual(cles, ["a0-0-0"]);
});

// ── Le lien court ───────────────────────────────────────────────────────

const lien = charger("lib/lien-court.ts");

test("lien court : dix signes sans ambiguïté, tirés sans biais", () => {
  // Des octets choisis : 250 dépasse le dernier multiple de 31 et doit être écarté.
  const file = [250, 0, 31, 30, 62, 255, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14];
  const code = lien.nouveauCode((n) => Uint8Array.from(file.slice(0, n)));
  assert.equal(code.length, lien.LONGUEUR_CODE);
  assert.equal(code, "22z2345678", "250 et 255 sont sautés ; 31 et 62 retombent sur le premier signe");
  assert.doesNotMatch(lien.ALPHABET_CODE, /[01ilo]/, "ni 0, 1, i, l, o : ils se confondent à la recopie");
  assert.equal(lien.ALPHABET_CODE, lien.ALPHABET_CODE.toLowerCase(), "minuscules : la base ne distingue pas la casse");

  // Un générateur avare ne bloque pas : on redemande des octets.
  let tour = 0;
  const lent = lien.nouveauCode((n) => Uint8Array.from({ length: n }, () => (tour++ % 2 ? 255 : 40)));
  assert.equal(lent.length, lien.LONGUEUR_CODE);
});

test("lien court : le code est reconnu tel qu'une messagerie le recolle", () => {
  assert.equal(lien.lireCode("k7m2x9qtbn"), "k7m2x9qtbn");
  assert.equal(lien.lireCode("  K7M2X9QTBN. "), "k7m2x9qtbn");
  assert.equal(lien.lireCode("k7m2x9qtb"), null, "trop court");
  assert.equal(lien.lireCode("k7m2x9qtbnn"), null, "trop long");
  assert.equal(lien.lireCode("k7m2x9qtb0"), null, "un signe hors alphabet");
  assert.equal(lien.lireCode("../../admin"), null);
  assert.equal(lien.lireCode(null), null);
  assert.equal(lien.cheminLienCourt("k7m2x9qtbn"), "/l/k7m2x9qtbn");
});

test("lien court : ce qu'il donne à voir, cas par cas", () => {
  const ok = { lien: true, formation: true, organismeActif: true, payante: false, suivi: true, publiee: true };
  assert.equal(lien.deciderLien(ok), "inscription", "avec suivi : l'apprenant s'inscrit");
  assert.equal(lien.deciderLien({ ...ok, suivi: false }), "lecture", "lecture libre : sans compte");
  assert.equal(lien.deciderLien({ ...ok, payante: true }), "fiche", "une formation payante ne s'ouvre jamais par un lien");
  assert.equal(lien.deciderLien({ ...ok, payante: true, suivi: false }), "fiche", "ni en lecture libre");
  assert.equal(lien.deciderLien({ ...ok, lien: false }), "introuvable", "lien désactivé");
  assert.equal(lien.deciderLien({ ...ok, formation: false }), "introuvable", "formation supprimée");
  assert.equal(lien.deciderLien({ ...ok, organismeActif: false }), "introuvable", "organisme suspendu");
  // Un organisme suspendu ne montre pas non plus la fiche d'une formation payante.
  assert.equal(lien.deciderLien({ ...ok, organismeActif: false, payante: true }), "introuvable");

  // Le brouillon : on n'inscrit personne à une formation que son espace ne
  // lui montrerait pas ; la lecture libre, elle, vaut pour un brouillon.
  assert.equal(lien.deciderLien({ ...ok, publiee: false }), "fermee");
  assert.equal(lien.deciderLien({ ...ok, publiee: false, suivi: false }), "lecture");
});

test("lien court avec suivi : ce qu'il ouvre à quelqu'un de connecté", () => {
  const apprenant = { role: "STUDENT", compteActif: true, inscription: null };
  assert.equal(lien.deciderAdhesion(apprenant), "inscrire", "le lien vaut accord du formateur");
  assert.equal(lien.deciderAdhesion({ ...apprenant, inscription: "PENDING" }), "inscrire", "une demande en attente passe");
  assert.equal(lien.deciderAdhesion({ ...apprenant, inscription: "APPROVED" }), "deja");
  assert.equal(
    lien.deciderAdhesion({ ...apprenant, inscription: "REVOKED" }),
    "retiree",
    "un accès retiré à la main ne se regagne pas en rouvrant le lien"
  );
  assert.equal(lien.deciderAdhesion({ ...apprenant, compteActif: false }), "inactif");
  assert.equal(lien.deciderAdhesion({ ...apprenant, compteActif: false, inscription: "APPROVED" }), "inactif");
  assert.equal(lien.deciderAdhesion({ ...apprenant, role: "PRO_ADMIN" }), "formateur", "un formateur n'est jamais inscrit");
  assert.equal(lien.deciderAdhesion({ ...apprenant, role: "SUPER_ADMIN" }), "formateur");

  assert.equal(lien.cheminLecteur("abc-123"), "/student/player/abc-123");
  // La connexion ramène au lien — et nulle part ailleurs.
  const connexion = new URL(lien.cheminConnexionPuisLien("k7m2x9qtbn"), "https://aidarasa.com");
  assert.equal(connexion.pathname, "/login");
  assert.equal(connexion.searchParams.get("next"), "/l/k7m2x9qtbn");
});

test("lien court avec suivi : la route d'inscription n'ouvre que ce que la page montre", () => {
  const route = lire("app/api/liens/[code]/rejoindre/route.ts");
  // Même lecture et même décision que la page : pas de seconde règle.
  assert.match(route, /formationDuLien\(db, code\)/);
  assert.match(route, /if \(issue !== "inscription"\) return invalide\(\);/);
  assert.match(lire("app/l/[code]/page.tsx"), /formationDuLien\(getDb\(\)!, code\)/);
  // Un compte existant ne se devine pas ici : ni mot de passe vérifié, ni session ouverte.
  assert.doesNotMatch(route, /verifyPassword/);
  const avantSession = route.slice(0, route.indexOf("await createSession("));
  assert.match(avantSession, /compte_existant: true/, "l'adresse déjà prise est refusée avant toute session");
  // Le compte créé est un apprenant, jamais autre chose, quoi qu'envoie le navigateur.
  assert.match(route, /role: "STUDENT",\s+status: "ACTIVE",\s+orgId: cours\.orgId,/);
  assert.doesNotMatch(route, /body\.(role|account_type|org|status)/);
});

test("lien court : une table née avant le suivi reçoit sa colonne, sans rien d'autre", () => {
  const code = lire("lib/db/liens-courts.ts");
  const ajout = /SQL_COLONNE_SUIVI =\s*"([^"]+)"/.exec(code)[1];
  assert.equal(ajout, "ALTER TABLE share_links ADD COLUMN suivi tinyint(1) NOT NULL DEFAULT 1");
  // La seule modification de table du module, et elle ne fait qu'ajouter.
  assert.equal((code.match(/ALTER TABLE/g) || []).length, 1);
  // On regarde avant d'ajouter : une table à jour n'est jamais modifiée.
  assert.ok(
    code.indexOf("sql.raw(SQL_SONDE_SUIVI)") > 0 &&
      code.indexOf("sql.raw(SQL_SONDE_SUIVI)") < code.indexOf("sql.raw(SQL_COLONNE_SUIVI)"),
    "la sonde passe avant l'ajout"
  );
  assert.match(code, /SQL_SONDE_SUIVI = "SELECT suivi FROM share_links LIMIT 0"/);
  assert.doesNotMatch(code, /DROP |TRUNCATE|MODIFY|CHANGE COLUMN/);

  // « La colonne existe déjà » est un succès — telle que MySQL le dit, nue ou emballée.
  assert.equal(lien.colonneDejaLa({ errno: 1060 }), true);
  assert.equal(lien.colonneDejaLa({ code: "ER_DUP_FIELDNAME" }), true);
  assert.equal(lien.colonneDejaLa(new Error("Duplicate column name 'suivi'")), true);
  assert.equal(lien.colonneDejaLa({ message: "Failed query", cause: { errno: 1060 } }), true);
  // Tout le reste est une vraie panne : droits manquants, base injoignable.
  assert.equal(lien.colonneDejaLa({ errno: 1142, code: "ER_TABLEACCESS_DENIED_ERROR" }), false);
  assert.equal(lien.colonneDejaLa(new Error("connect ETIMEDOUT")), false);
  assert.equal(lien.colonneDejaLa(null), false);
  // Une chaîne de causes qui boucle ne fait pas tourner sans fin.
  const boucle = { message: "x" };
  boucle.cause = boucle;
  assert.equal(lien.colonneDejaLa(boucle), false);
});

test("lien court : le message part tout prêt, sans rien casser dans l'adresse", () => {
  const titre = "Sûreté & co-activité : l'essentiel ?";
  const adresse = "https://aidarasa.com/l/k7m2x9qtbn";
  const courriel = lien.lienCourriel(titre, adresse);
  assert.match(courriel, /^mailto:\?subject=/);
  const p = new URLSearchParams(courriel.slice("mailto:?".length));
  assert.equal(p.get("subject"), titre);
  assert.equal(p.get("body"), `${titre}\n${adresse}`);

  const wa = new URL(lien.lienWhatsApp(titre, adresse));
  assert.equal(wa.origin + wa.pathname, "https://wa.me/");
  assert.equal(wa.searchParams.get("text"), `${titre}\n${adresse}`);
});

test("vidéo : le cadre prend la forme de la vidéo, dans le lecteur comme dans l'export", () => {
  const medias = charger("lib/medias-bloc.ts");

  // Un bloc d'avant ce réglage reste en paysage, pleine largeur.
  assert.deepEqual(medias.cadreVideo(undefined), { aspectRatio: "16 / 9", maxWidth: null });
  assert.deepEqual(medias.cadreVideo("n'importe quoi"), { aspectRatio: "16 / 9", maxWidth: null });
  // Un cadre debout ne prend pas toute la largeur : il ne tiendrait pas à l'écran.
  assert.deepEqual(medias.cadreVideo("vertical"), { aspectRatio: "9 / 16", maxWidth: 380 });
  assert.deepEqual(medias.cadreVideo("portrait"), { aspectRatio: "4 / 5", maxWidth: 500 });
  assert.deepEqual(medias.cadreVideo("carre"), { aspectRatio: "1 / 1", maxWidth: 600 });
  // La largeur choisie par le formateur l'emporte quand elle est plus étroite, jamais plus large.
  assert.equal(medias.cadreVideo("vertical", 300).maxWidth, 300);
  assert.equal(medias.cadreVideo("vertical", 900).maxWidth, 380);
  assert.equal(medias.cadreVideo("paysage", 640).maxWidth, 640);
  for (const f of medias.FORMATS_VIDEO) {
    if (f.largeurMax) assert.ok((f.largeurMax * f.h) / f.l <= 700, `${f.id} tient sur un écran de portable`);
  }

  // Une vidéo va au format le plus proche de ses dimensions.
  assert.equal(medias.formatSelonDimensions(1080, 1920), "vertical", "Reel, TikTok, Short");
  assert.equal(medias.formatSelonDimensions(720, 1280), "vertical");
  assert.equal(medias.formatSelonDimensions(1080, 1350), "portrait", "publication Instagram");
  assert.equal(medias.formatSelonDimensions(1080, 1080), "carre");
  assert.equal(medias.formatSelonDimensions(1920, 1080), "paysage");
  assert.equal(medias.formatSelonDimensions(1440, 1080), "paysage", "un 4:3 reste couché");
  assert.equal(medias.formatSelonDimensions(0, 0), "paysage", "dimensions inconnues : rien ne change");
  assert.equal(medias.formatSelonDimensions(NaN, 100), "paysage");

  const bloc = (extra) => ({
    id: "v1",
    type: "video",
    url: "/api/media/11111111-2222-3333-4444-555555555555.mp4",
    ...extra,
  });
  const exporter = (b) =>
    buildStandaloneHtml(
      { id: "c", title: "Essai", description: "", modules: [{ id: "m", title: "M", lessons: [{ id: "l", title: "L", blocks: [b] }] }] },
      "Organisme"
    );

  // Format choisi : la classe est posée, et rien n'est deviné à la lecture.
  const choisi = exporter(bloc({ format: "vertical" }));
  assert.match(choisi, /<figure class="blk"><div class="frame f-vertical"/, "sans titre : le cadre seul");
  assert.doesNotMatch(choisi, /<video[^>]*onloadedmetadata/);
  assert.match(choisi, /\.frame\.f-vertical\{width:100%;max-width:380px;/);
  assert.match(choisi, /\.frame\.f-vertical iframe,\.frame\.f-vertical video\{aspect-ratio:9\/16\}/);

  // Sans format : le fichier exporté lit les dimensions, avec les mêmes frontières que le lecteur.
  const libre = exporter(bloc({}));
  assert.match(libre, /<figure class="blk"><div class="frame" /);
  const script = /<video[^>]*onloadedmetadata="([^"]+)"/.exec(libre)[1];
  for (const [l, h] of [[1080, 1920], [1080, 1350], [1080, 1080], [1920, 1080], [1440, 1080]]) {
    const classes = [];
    new Function(script).call({ videoWidth: l, videoHeight: h, parentNode: { classList: { add: (c) => classes.push(c) } } });
    const attendu = medias.formatSelonDimensions(l, h);
    assert.deepEqual(classes, attendu === "paysage" ? [] : [`f-${attendu}`], `${l}×${h}`);
  }

  // Le titre saisi par le formateur s'affiche au-dessus de la vidéo ; un nom de fichier, non.
  assert.equal(medias.titreVideoAffiche("  Démonstration   SMP : effet rasé "), "Démonstration SMP : effet rasé");
  assert.equal(medias.titreVideoAffiche("Tricopigmentation"), "Tricopigmentation");
  assert.equal(medias.titreVideoAffiche("Vidéo — Les gestes de base"), "Les gestes de base");
  for (const nom of ["VID_20251203_101500", "IMG_4032", "clip-final-v2", "demo_smp", "essai.mp4", "", "   ", null, undefined, "À choisir — "]) {
    assert.equal(medias.titreVideoAffiche(nom), null, String(nom));
  }
  assert.match(
    exporter(bloc({ title: "Effet rasé <b>" })),
    /<figure class="blk"><figcaption class="titre-video">Effet rasé &lt;b&gt;<\/figcaption><div class="frame"/
  );
  assert.doesNotMatch(exporter(bloc({ title: "VID_20251203" })), /<figcaption/);
  // Une image avant la lecture, sans rien changer à ce que reçoit le serveur.
  assert.equal(medias.adresseAvecVignette("/api/media/abc.mp4"), "/api/media/abc.mp4#t=0.1");
  assert.equal(medias.adresseAvecVignette("/api/media/abc.mp4#t=30"), "/api/media/abc.mp4#t=30");
  assert.equal(medias.adresseAvecVignette("data:video/mp4;base64,AAAA"), "data:video/mp4;base64,AAAA");
  assert.equal(medias.adresseAvecVignette(""), "");
  assert.match(libre, /src="\/api\/media\/11111111-2222-3333-4444-555555555555\.mp4#t=0\.1"/);

  // Un seul cadre pour le lecteur et l'éditeur : ce que le formateur règle est ce que l'apprenant voit.
  assert.match(lire("components/player/lesson-content.tsx"), /return <CadreVideo block=\{block\} \/>;/);
  assert.match(lire("components/builder/block-editor.tsx"), /<CadreVideo block=\{block\} onFormatDetecte=\{setDetecte\} \/>/);
});

test("diapositives : le cadre prend la forme des diapositives, sans bandes noires", () => {
  const slides = charger("lib/slides.ts");
  const pptx = "/api/media/11111111-2222-3333-4444-555555555555.pptx";

  // Un PowerPoint d'avant ce réglage — hauteur 480 posée d'office — passe en 16:9,
  // avec la place de la barre de la visionneuse Microsoft sous les diapositives.
  assert.deepEqual(slides.cadreDiapos({ url: pptx, format: "office", height: 480, width: 480 }), {
    proportion: "large",
    aspectRatio: "16 / 9",
    barre: 23,
    hauteur: null,
    largeurMax: 480,
  });
  assert.equal(slides.cadreDiapos({ url: pptx }).largeurMax, null, "sans largeur : toute la leçon");
  // Google Slides a sa propre barre ; Canva n'en a pas.
  assert.equal(slides.cadreDiapos({ url: "https://docs.google.com/presentation/d/abc/edit" }).barre, 29);
  assert.deepEqual(
    [slides.cadreDiapos({ url: "https://www.canva.com/design/abc/view" })].map((c) => [c.proportion, c.barre]),
    [["large", 0]]
  );
  // Un PDF ou une page intégrée gardent leur hauteur : rien ne dit que ce sont des diapositives.
  assert.deepEqual(slides.cadreDiapos({ url: "/api/media/x.pdf", format: "pdf", height: 480 }), {
    proportion: "libre",
    aspectRatio: null,
    barre: 0,
    hauteur: 480,
    largeurMax: null,
  });
  assert.equal(slides.proportionDiapos({ url: "https://exemple.org/page" }), "libre");
  // Une hauteur réglée par le formateur est respectée — avec son plancher.
  assert.equal(slides.cadreDiapos({ url: pptx, height: 700 }).hauteur, 700);
  assert.equal(slides.cadreDiapos({ url: pptx, height: 100, proportion: "libre" }).hauteur, 240);
  // Le choix du formateur l'emporte sur tout.
  assert.equal(slides.cadreDiapos({ url: "/api/media/x.pdf", format: "pdf", proportion: "large" }).aspectRatio, "16 / 9");
  assert.equal(slides.cadreDiapos({ url: pptx, proportion: "classique" }).aspectRatio, "4 / 3");
  assert.equal(slides.cadreDiapos({ url: pptx, height: 700, proportion: "large" }).hauteur, null);
  // Une page debout ne prend pas toute la largeur ; une largeur plus étroite l'emporte.
  assert.equal(slides.cadreDiapos({ url: pptx, proportion: "page" }).largeurMax, 560);
  assert.equal(slides.cadreDiapos({ url: pptx, proportion: "page", width: 400 }).largeurMax, 400);
  assert.equal(slides.cadreDiapos({ url: pptx, proportion: "page", width: 900 }).largeurMax, 560);
  assert.equal(slides.proportionDiapos({ url: pptx, proportion: "n'importe quoi" }), "large");

  const exporter = (b) =>
    buildStandaloneHtml(
      { id: "c", title: "Essai", description: "", modules: [{ id: "m", title: "M", lessons: [{ id: "l", title: "L", blocks: [{ id: "s1", type: "slides", ...b }] }] }] },
      "Organisme"
    );
  const large = exporter({ url: pptx, format: "office", title: "Diapositives", height: 480, width: 480 });
  assert.match(large, /<div class="blk doc" style="max-width:480px;margin-left:auto;margin-right:auto">/);
  assert.match(large, /<div class="diapos" style="aspect-ratio:16 \/ 9;padding-bottom:23px"><iframe src="https:\/\/view\.officeapps\.live\.com[^"]+" title="Diapositives" allowfullscreen/);
  assert.match(large, /\.doc \.diapos\{position:relative;box-sizing:content-box;/);
  const pdf = exporter({ url: "/api/media/x.pdf", format: "pdf", height: 600 });
  assert.doesNotMatch(pdf, /<div class="diapos"/);
  assert.match(pdf, /<iframe src="[^"]+" title="Diapositives" style="height:600px" allowfullscreen/);

  // Un seul cadre pour le lecteur et l'éditeur, et plus de hauteur écrite en dur.
  const lecteur = lire("components/player/lesson-content.tsx");
  const editeur = lire("components/builder/block-editor.tsx");
  assert.match(lecteur, /case "slides":[\s\S]{0,160}<CadreDiapos block=\{block\} \/>/);
  assert.match(editeur, /\{block\.url && <CadreDiapos block=\{block\} \/>\}/);
  assert.doesNotMatch(editeur, /height: 220/);
});

test("invitation par courriel : les adresses collées par le formateur", () => {
  const lu = lien.lireDestinataires(
    "Awa.Diop@Exemple.com, jean@exemple.fr;\n  Marie Curie <marie@labo.org>\nawa.diop@exemple.com  jean.exemple.fr (paul@x.io)."
  );
  // Casse ramenée, doublon écarté, « Nom <adresse> » compris, ponctuation retirée.
  assert.deepEqual(lu.adresses, ["awa.diop@exemple.com", "jean@exemple.fr", "marie@labo.org", "paul@x.io"]);
  // Une faute de frappe se voit : elle ne disparaît pas avec l'apprenant.
  assert.deepEqual(lu.refusees, ["jean.exemple.fr"]);
  assert.deepEqual(lien.lireDestinataires(""), { adresses: [], refusees: [] });
  assert.deepEqual(lien.lireDestinataires(null), { adresses: [], refusees: [] });
  // Rien qui puisse glisser un second destinataire ou un en-tête dans le message.
  for (const piege of ["a@b.fr\r\nBcc:x@y.fr", "a@b.fr>,<c@d.fr", "a@@b.fr", "a b@c.fr"]) {
    for (const adresse of lien.lireDestinataires(piege).adresses) {
      assert.match(adresse, /^[^\s@<>,;:]+@[^\s@<>,;:]+\.[a-z0-9-]{2,}$/, piege);
    }
  }
  assert.deepEqual(lien.lireDestinataires("Bcc:x@y.fr").adresses, []);
  assert.equal(lien.DESTINATAIRES_MAX, 30);
});

test("invitation par courriel : réservée au formateur, bornée, et qui dit ce qui est parti", () => {
  const route = lire("app/api/courses/[courseId]/lien-court/envoyer/route.ts");
  assert.match(route, /if \(me\.role === "STUDENT"\)/);
  assert.match(route, /me\.role === "PRO_ADMIN" && me\.orgId !== cours\.orgId/, "jamais la formation d'un autre organisme");
  assert.match(route, /adresses\.length > DESTINATAIRES_MAX/);
  assert.match(route, /rateLimit\(`lien-envoi:\$\{me\.id\}`/);
  // Le plafond d'envois ne se consomme que pour un envoi qui part vraiment.
  assert.ok(route.indexOf("adresses.length === 0") < route.indexOf("rateLimit(`lien-envoi"));
  // Sans messagerie réglée, on le dit au lieu d'annoncer un envoi.
  assert.ok(route.indexOf("courrielConfigure()") < route.indexOf("emailInvitationFormation({"));
  // Ni le code ni les adresses dans le journal d'audit.
  const journal = /await audit\([\s\S]*?\);/.exec(route)[0];
  assert.doesNotMatch(journal, /code|adresses|to:/);

  const courriel = lire("lib/email.ts");
  const invitation = courriel.slice(courriel.indexOf("export async function emailInvitationFormation"));
  // Tout ce que le formateur a saisi est échappé avant d'entrer dans le message.
  assert.match(invitation, /esc\(formateur\)/);
  assert.match(invitation, /esc\(titre\)/);
  assert.match(invitation, /paragraphe\(extrait\(opts\.message/);
  assert.doesNotMatch(invitation, /\$\{opts\.(message|courseTitle|formateur|organisme)\}/);
  // Une adresse refusée n'emporte pas les autres, et l'écran l'apprend.
  assert.match(invitation, /Promise\.allSettled/);
  assert.match(invitation, /return \{ envoyes, echecs \};/);
});

test("lien court : le formateur qui ouvre son lien voit la page de ses apprenants", () => {
  const page = lire("app/l/[code]/page.tsx");
  const suivi = page.slice(page.indexOf('if (issue === "fiche")'));
  // Plus de lecteur servi au formateur sur un lien avec suivi : c'est ce qui
  // lui faisait croire que ses apprenants tombaient sur « la page du formateur ».
  const brancheFormateur = /if \(moi && moi\.role !== "STUDENT"[\s\S]*?\n  \}/.exec(
    suivi.slice(suivi.indexOf("const accueil"))
  )[0];
  assert.match(brancheFormateur, /etat="apercu"/);
  assert.doesNotMatch(brancheFormateur, /CoursePlayer/);
  // L'aperçu ne s'envoie pas : ni inscription, ni compte ouvert par mégarde.
  const accueil = lire("components/lien/accueil-lien.tsx");
  assert.match(accueil, /if \(envoi \|\| apercu\) return;/);
  assert.match(accueil, /<fieldset\s+disabled=\{apercu\}/);
});

test("lien court : le fichier SQL de secours et la table créée par l'application sont identiques", () => {
  const dansLeCode = /SQL_TABLE_LIENS = `([\s\S]*?)`;/.exec(lire("lib/db/liens-courts.ts"))[1];
  const dansLeFichier = lire("deploy/liens-courts.sql")
    .split("\n")
    .filter((l) => !l.startsWith("--"))
    .join("\n");
  const plat = (s) => s.replace(/\s+/g, " ").replace(/;\s*$/, "").trim();
  assert.equal(plat(dansLeFichier), plat(dansLeCode));
  // Jamais autre chose qu'une création conditionnelle sur cette base.
  assert.match(dansLeCode, /^CREATE TABLE IF NOT EXISTS share_links/);
  assert.doesNotMatch(dansLeCode, /DROP|ALTER|TRUNCATE/i);

  const colonnesSql = dansLeCode
    .split("\n")
    .slice(1)
    .map((l) => l.trim().split(/\s+/)[0])
    .filter((c) => c && !["KEY", ")"].includes(c));
  const bloc = /export const shareLinks = mysqlTable\(([\s\S]*?)\n\);/.exec(lire("lib/db/schema.ts"))[1];
  const colonnesSchema = Array.from(bloc.matchAll(/(?:fk|varchar|timestamp|boolean)\("([a-z_]+)"/g)).map((m) => m[1]);
  assert.deepEqual([...colonnesSql].sort(), [...colonnesSchema].sort());
  // Le code tient dans sa colonne.
  assert.ok(lien.LONGUEUR_CODE <= 16);
});

test("lien court : l'adresse est réservée, hors index, et ne s'encadre dans aucun site", () => {
  const { SEGMENTS_RESERVES } = charger("lib/slug.ts");
  assert.ok(SEGMENTS_RESERVES.has("l"), "aucune organisation ne peut s'appeler « l »");
  assert.match(lire("app/robots.ts"), /"\/l\/"/);
  assert.match(lire("app/l/[code]/page.tsx"), /robots: horsIndex/);

  // La règle anti-encadrement du site vaut pour /l/… — seule /embed y échappe.
  const regle = /source: "(\/\(\(\?!embed\)\.\*\))"/.exec(lire("next.config.mjs"))[1];
  const motif = new RegExp(`^${regle}$`);
  assert.match("/l/k7m2x9qtbn", motif);
  assert.doesNotMatch("/embed/abc", motif);
});

// ── Reprendre sa formation sur un autre appareil ────────────────────────

test("Reprise : la dernière leçon consultée prime sur la première leçon à faire", () => {
  const { choisirReprise, lireReprise } = charger("lib/reprise.ts");
  const cours = ["a", "b", "c"];
  const repere = { lecon: "c", bloc: "texte", fraction: 0.6 };
  assert.deepEqual(choisirReprise(cours, [], repere), repere);
  assert.deepEqual(choisirReprise(cours, ["a"], { lecon: "a" }), { lecon: "a" });
  assert.deepEqual(choisirReprise(cours, ["a"], null), { lecon: "b" });
  assert.deepEqual(choisirReprise(cours, ["a"], { lecon: "supprimee" }), { lecon: "b" });
  assert.deepEqual(choisirReprise(cours, cours, null), { lecon: "c" });
  assert.equal(choisirReprise([], [], repere), null);
  assert.equal(lireReprise({ lecon: "x".repeat(192) }), null);
  assert.equal(lireReprise({ ...repere, fraction: 2 }).fraction, 1);
});

test("Reprise : conservation du caractère, rejet des ancres invalides", () => {
  const { choisirReprise } = charger("lib/reprise.ts");
  const bloc = { lecon: "a", bloc: "b", fraction: 0.42 };
  const ancre = { caractere: 120, marge: 4.5, longueur: 300 };
  const lire = a => choisirReprise(["a"], [], { ...bloc, ancre: a });
  assert.deepEqual(lire({ ...ancre, texte: "ignoré" }), { ...bloc, ancre });
  for (const erreur of [{ caractere: -1 }, { caractere: 300 }, { marge: Infinity }, { longueur: 2.5 }]) {
    assert.deepEqual(lire({ ...ancre, ...erreur }), bloc);
  }
});

test("Reprise : même caractère après changement de largeur et de balisage", (t) => {
  const { ancreVisible, retrouverAncre } = charger("components/player/ancre-texte.ts");
  const texte = "0123456789".repeat(50);
  let largeur = 60;
  const element = coupe => ({ textContent: texte, noeuds: [
    { nodeValue: texte.slice(0, coupe), base: 0 }, { nodeValue: texte.slice(coupe), base: coupe }
  ] });
  t.after(() => { delete global.document; delete global.NodeFilter; delete global.window; });
  global.window = { innerHeight: 800 };
  global.NodeFilter = { SHOW_TEXT: 4 };
  global.document = {
    createTreeWalker(el) {
      const iter = el.noeuds.values();
      return { nextNode: () => iter.next().value };
    },
    createRange: () => ({
      selectNodeContents(n) { this.setStart(n, 0); this.setEnd(n, n.nodeValue.length); },
      setStart(n, i) { this.debut = n.base + i; },
      setEnd(n, i) { this.fin = n.base + i; },
      getBoundingClientRect() {
        const y = i => Math.floor(i / largeur) * 24 - 46;
        return { top: y(this.debut), bottom: y(this.fin - 1) + 18, height: 18 };
      }
    })
  };
  const a = ancreVisible(element(80), 0);
  assert.deepEqual(a, { caractere: 120, longueur: 500, marge: 2 });
  largeur = 26;
  const cible = retrouverAncre(element(120), a);
  assert.equal(cible.debut, 120);
  assert.equal(cible.getBoundingClientRect().top - a.marge, 48);
  assert.equal(retrouverAncre(element(80), { ...a, longueur: 501 }), undefined);
});

test("progression : les leçons connues du serveur s'ajoutent, sans rien retirer", () => {
  const memoire = new Map();
  global.window = {};
  global.localStorage = {
    getItem: (k) => (memoire.has(k) ? memoire.get(k) : null),
    setItem: (k, v) => memoire.set(k, String(v)),
    removeItem: (k) => memoire.delete(k),
  };
  try {
    const depot = charger("lib/course-store.ts", {
      "@/lib/demo-data": { DEMO_COURSES: [] },
      "./demo-data": { DEMO_COURSES: [] },
    });
    const lecons = ["l1", "l2", "l3"];

    // Téléphone neuf : rien en local, deux leçons faites ailleurs.
    assert.equal(depot.fusionnerLeconsTerminees("c1", ["l1", "l2"], lecons), true);
    assert.deepEqual(depot.loadProgress().c1.completedLessonIds, ["l1", "l2"]);

    // Une leçon validée ici, que le serveur n'a pas encore : elle reste.
    depot.markLessonComplete("c1", "l3");
    assert.equal(depot.fusionnerLeconsTerminees("c1", ["l1"], lecons), false);
    assert.deepEqual(depot.loadProgress().c1.completedLessonIds, ["l1", "l2", "l3"]);

    // Une leçon que le formateur a retirée depuis n'est pas ressuscitée.
    assert.equal(depot.fusionnerLeconsTerminees("c2", ["disparue"], lecons), false);

    // « Recommencer » tient : le parcours gardé par le serveur n'est pas recopié.
    depot.reinitialiserProgression("c1");
    assert.equal(depot.fusionnerLeconsTerminees("c1", ["l1", "l2", "l3"], lecons), false);
    assert.deepEqual(depot.loadProgress().c1.completedLessonIds, []);
    assert.equal(depot.tempsPasse("c1"), 0);
  } finally {
    delete global.window;
    delete global.localStorage;
  }
});

// ── L'aperçu sur téléphone et tablette ──────────────────────────────────

test("aperçu : le cadre garde la largeur de l'appareil, et se réduit pour tenir", () => {
  const { APPAREILS, tailleAppareil, ajusterAuCadre } = charger("lib/apercu-appareils.ts");
  assert.deepEqual(APPAREILS.map((a) => a.id), ["ordinateur", "tablette", "telephone"]);

  const telephone = tailleAppareil("telephone", false);
  assert.deepEqual(telephone, { largeur: 390, hauteur: 844 });
  assert.deepEqual(tailleAppareil("telephone", true), { largeur: 844, hauteur: 390 }, "couché : les côtés s'échangent");
  assert.ok(tailleAppareil("tablette", false).largeur < 1024, "une tablette droite reste sous le seuil du plan latéral");

  // Assez de place : taille réelle, jamais agrandie.
  assert.equal(ajusterAuCadre(telephone, { largeur: 1600, hauteur: 1200 }), 1);
  // Fenêtre trop basse : réduit en proportion, la largeur de mise en page ne bouge pas.
  assert.equal(ajusterAuCadre(telephone, { largeur: 1600, hauteur: 633 }), 0.75);
  // Fenêtre trop étroite : c'est la largeur qui commande.
  assert.equal(ajusterAuCadre({ largeur: 1180, hauteur: 820 }, { largeur: 590, hauteur: 2000 }), 0.5);
  // Jamais illisible, et jamais de division par zéro avant la première mesure.
  assert.equal(ajusterAuCadre(telephone, { largeur: 20, hauteur: 20 }), 0.3);
  assert.equal(ajusterAuCadre(telephone, { largeur: 0, hauteur: 0 }), 1);

  // Le cadre charge la même page, sans son bandeau — et elle s'encadre dans le site.
  const page = lire("app/preview/[courseId]/page.tsx");
  assert.match(page, /\?cadre=1/);
  assert.match(page, /if \(dansLeCadre\) return <CoursePlayer/);
});

test("Support papier — tous les modules et quiz sans script ni corrigé", () => {
  const { supportPapier } = charger("lib/course-export.ts");
  const c = formation([MUET, { type:"embed", html:"<script>danger()</script>" }]);
  c.modules.push({title:"Suite", lessons:[{title:"Vérification", blocks:[
    {type:"quiz",title:"Examen",questions:[{question:"Pourquoi ?",options:["A & B","C"],correct_index:1,explanation:"SECRET"}]},
    {type:"video",url:"/api/media/abc",title:"Démonstration"},
    {type:"accordion",items:[{title:"Détails",content:"Voilà"}]}
  ]}]});
  const html = supportPapier(c,"https://aidarasa.com","Atelier <test>");
  assert.match(html,/Atelier &lt;test&gt;.*Accueil.*Agent PMR.*sans voix.*Suite.*Vérification.*Pourquoi.*A &amp; B.*https:\/\/aidarasa.com\/api\/media\/abc.*Voilà/s);
  assert.doesNotMatch(html,/<script|<iframe|SECRET|correct_index|<details/);
});
