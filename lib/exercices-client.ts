"use client";

import { derniersParBloc, nettoyerReponse, suiteAttendue } from "./exercices";
import type { EnvoiExercice, StatutExercice } from "./exercices";

// ============================================================
// Les réponses aux exercices, vues du navigateur.
//
// Le lecteur et la page du formateur passent par ici. Avec une base, tout va
// au serveur. Sans base — le mode démonstration —, les réponses vivent dans
// le navigateur, comme les cours et la progression : la démonstration montre
// alors l'aller-retour complet entre l'apprenant et le formateur au lieu d'un
// formulaire qui répond « indisponible ».
// ============================================================

/** Qui regarde l'exercice. « anonyme » : une intégration sans connexion. */
export type RoleExercice = "apprenant" | "formateur" | "anonyme";

export interface ExerciceARendre {
  courseId: string;
  blockId: string;
  lessonId: string;
  lecon: string;
  consigne: string;
  /** Titre de la formation — ne sert qu'à la démonstration. */
  formation: string;
}

async function corps(res: Response): Promise<Record<string, unknown>> {
  return (await res.json().catch(() => ({}))) as Record<string, unknown>;
}

function message(d: Record<string, unknown>, defaut: string): string {
  return typeof d.error === "string" && d.error ? d.error : defaut;
}

// ── Démonstration : tout dans le navigateur ─────────────────────────────────

const CLE_DEMO = "ai-darasa-exercices";

function lireDemo(): EnvoiExercice[] {
  try {
    const v = JSON.parse(localStorage.getItem(CLE_DEMO) ?? "[]");
    return Array.isArray(v) ? (v as EnvoiExercice[]) : [];
  } catch {
    return [];
  }
}

function ecrireDemo(envois: EnvoiExercice[]) {
  try {
    localStorage.setItem(CLE_DEMO, JSON.stringify(envois));
  } catch {}
}

/** En démonstration, c'est l'adresse qui dit dans quel espace on se trouve. */
function roleDemo(): RoleExercice {
  return window.location.pathname.startsWith("/student") ? "apprenant" : "formateur";
}

// ── Côté apprenant ──────────────────────────────────────────────────────────

/** Les réponses déjà rendues pour une formation, et à quel titre on la lit. */
export async function chargerMesEnvois(
  courseId: string
): Promise<{ role: RoleExercice; envois: EnvoiExercice[] }> {
  const res = await fetch(`/api/exercices?course_id=${encodeURIComponent(courseId)}`, {
    cache: "no-store",
  });

  if (res.status === 503) {
    const role = roleDemo();
    return {
      role,
      // Comme le serveur : le formateur qui relit sa formation ne voit pas
      // les réponses d'un apprenant sous l'exercice, seulement l'encadré vide.
      envois:
        role === "apprenant"
          ? lireDemo()
              .filter((e) => e.course_id === courseId)
              .sort((a, b) => a.tentative - b.tentative)
          : [],
    };
  }
  // Pas de session : une formation intégrée sur un autre site. On n'y
  // propose pas d'envoi — personne ne saurait à qui rendre la correction.
  if (!res.ok) return { role: "anonyme", envois: [] };

  const d = await corps(res);
  return {
    role: d.role === "formateur" ? "formateur" : "apprenant",
    envois: Array.isArray(d.envois) ? (d.envois as EnvoiExercice[]) : [],
  };
}

/** Rend une réponse, ou corrige celle que le formateur n'a pas encore lue. */
export async function envoyerReponse(exo: ExerciceARendre, texte: string): Promise<EnvoiExercice> {
  const res = await fetch("/api/exercices", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ course_id: exo.courseId, block_id: exo.blockId, reponse: texte }),
  });

  if (res.status === 503) return envoyerDemo(exo, texte);

  const d = await corps(res);
  if (!res.ok || !d.envoi) throw new Error(message(d, "Votre réponse n'a pas pu être envoyée."));
  return d.envoi as EnvoiExercice;
}

function envoyerDemo(exo: ExerciceARendre, texte: string): EnvoiExercice {
  const tous = lireDemo();
  const dernier = derniersParBloc(tous.filter((e) => e.course_id === exo.courseId)).get(exo.blockId);
  const suite = suiteAttendue(dernier);
  if (suite === "termine") throw new Error("Votre formateur a déjà validé cet exercice.");

  const maintenant = new Date().toISOString();
  const reponse = nettoyerReponse(texte);

  if (suite === "modifier" && dernier) {
    const modifie = { ...dernier, reponse, consigne: exo.consigne, envoye_le: maintenant };
    ecrireDemo(tous.map((e) => (e.id === dernier.id ? modifie : e)));
    return modifie;
  }

  const nouveau: EnvoiExercice = {
    id: `exo-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    course_id: exo.courseId,
    lesson_id: exo.lessonId,
    block_id: exo.blockId,
    tentative: (dernier?.tentative ?? 0) + 1,
    consigne: exo.consigne,
    lecon: exo.lecon,
    reponse,
    statut: "SUBMITTED",
    correction: null,
    corrige_le: null,
    envoye_le: maintenant,
    apprenant: { nom: "Apprenant de démonstration", email: "" },
    formation: exo.formation,
  };
  ecrireDemo([...tous, nouveau]);
  return nouveau;
}

// ── Côté formateur ──────────────────────────────────────────────────────────

export type FiltreEnvois = "attente" | "corriges" | "tous";

export async function chargerEnvoisFormateur(
  filtre: FiltreEnvois
): Promise<{ envois: EnvoiExercice[]; enAttente: number }> {
  const res = await fetch(`/api/admin/exercices?statut=${filtre}`, { cache: "no-store" });

  if (res.status === 503) {
    const tous = lireDemo();
    const enAttente = tous.filter((e) => e.statut === "SUBMITTED");
    return {
      enAttente: enAttente.length,
      envois:
        filtre === "attente"
          ? enAttente
          : filtre === "corriges"
            ? tous.filter((e) => e.statut !== "SUBMITTED").reverse()
            : [...tous].reverse(),
    };
  }

  const d = await corps(res);
  if (!res.ok) {
    throw new Error(
      res.status === 401
        ? "Session expirée — reconnectez-vous."
        : message(d, "Impossible de charger les réponses.")
    );
  }
  return {
    envois: Array.isArray(d.envois) ? (d.envois as EnvoiExercice[]) : [],
    enAttente: Number(d.enAttente) || 0,
  };
}

/** Valide une réponse, ou demande à l'apprenant de la reprendre. */
export async function corrigerEnvoi(
  id: string,
  statut: Exclude<StatutExercice, "SUBMITTED">,
  correction: string
): Promise<EnvoiExercice> {
  const res = await fetch(`/api/admin/exercices/${encodeURIComponent(id)}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ statut, correction }),
  });

  if (res.status === 503) {
    const tous = lireDemo();
    const cible = tous.find((e) => e.id === id);
    if (!cible) throw new Error("Réponse introuvable.");
    const texte = nettoyerReponse(correction);
    if (statut === "TO_REVISE" && !texte) {
      throw new Error("Indiquez à l'apprenant ce qu'il doit reprendre.");
    }
    const corrige = {
      ...cible,
      statut,
      correction: texte || null,
      corrige_le: new Date().toISOString(),
    };
    ecrireDemo(tous.map((e) => (e.id === id ? corrige : e)));
    return corrige;
  }

  const d = await corps(res);
  if (!res.ok || !d.envoi) throw new Error(message(d, "La correction n'a pas pu être enregistrée."));
  return d.envoi as EnvoiExercice;
}
