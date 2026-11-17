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
  const ok = { lien: true, formation: true, organismeActif: true, payante: false };
  assert.equal(lien.deciderLien(ok), "lecture");
  assert.equal(lien.deciderLien({ ...ok, payante: true }), "fiche", "une formation payante ne se lit jamais par un lien");
  assert.equal(lien.deciderLien({ ...ok, lien: false }), "introuvable", "lien désactivé");
  assert.equal(lien.deciderLien({ ...ok, formation: false }), "introuvable", "formation supprimée");
  assert.equal(lien.deciderLien({ ...ok, organismeActif: false }), "introuvable", "organisme suspendu");
  // Un organisme suspendu ne montre pas non plus la fiche d'une formation payante.
  assert.equal(lien.deciderLien({ ...ok, organismeActif: false, payante: true }), "introuvable");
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
  const colonnesSchema = Array.from(bloc.matchAll(/(?:fk|varchar|timestamp)\("([a-z_]+)"/g)).map((m) => m[1]);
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
