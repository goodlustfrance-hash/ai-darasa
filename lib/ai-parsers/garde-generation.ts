import "server-only";
import { requireProAdmin } from "@/lib/auth";
import { getIp, rateLimit } from "@/lib/rate-limit";

// ============================================================
// Garde d'accès aux routes de GÉNÉRATION par intelligence artificielle.
//
// POURQUOI. Ces routes dépensent de l'argent réel à chaque appel : chacune
// consomme le quota d'une clé Gemini, celle de l'organisation ou, à défaut,
// celle de la plateforme. `course-outline` et `course-lesson` étaient
// ouvertes à tout venant — vérifié le 17 août 2026 sur la production, un
// appel SANS aucun cookie de session a produit un cours complet en 35 s, aux
// frais de la plateforme.
//
// Le repli était logique et c'est ce qui le rendait dangereux : sans session,
// `contexteDeGeneration()` rend `orgId: null`, ce qui désigne la plateforme.
// Prévu pour le Super Admin, ce chemin servait aussi l'inconnu de passage. Il
// suffisait d'une boucle pour épuiser le quota et faire tomber la génération
// pour tous les clients payants — sans qu'aucune alerte ne se déclenche,
// puisque du point de vue du serveur tout fonctionnait normalement.
//
// Deux verrous plutôt qu'un : la session dit QUI paie, le débit borne ce
// qu'un compte légitime peut dépenser en cas de vol de session ou de boucle
// accidentelle dans l'interface.
// ============================================================

/** Appels de génération autorisés par compte et par heure. */
const APPELS_PAR_HEURE = 120;

const UNE_HEURE = 60 * 60 * 1000;

export class TropDAppels extends Error {
  constructor() {
    super("Trop de générations lancées. Réessayez dans quelques minutes.");
    this.name = "TropDAppels";
  }
}

/**
 * Exige un administrateur connecté et borne sa consommation.
 *
 * Rend l'organisation à débiter — celle de la session, jamais celle que le
 * navigateur prétend. Lève `AuthError` sans session, `TropDAppels` au-delà du
 * plafond.
 *
 * Le plafond est volontairement large : un cours de cinq modules déclenche
 * une vingtaine d'appels, et un formateur qui en produit plusieurs dans
 * l'après-midi ne doit rien remarquer. Il n'est pas là pour rationner le
 * travail normal, mais pour transformer un pillage en incident borné.
 */
export async function exigerAccesGeneration(
  req: { headers: { get(name: string): string | null } }
): Promise<{ orgId: string | null }> {
  const me = await requireProAdmin();

  // La clé porte l'identifiant du compte, pas l'adresse IP : derrière un
  // partage de connexion, plusieurs formateurs sortent par la même adresse et
  // se pénaliseraient mutuellement. L'IP ne sert que de repli.
  const cle = `generation:${me.id || getIp(req)}`;
  if (!rateLimit(cle, APPELS_PAR_HEURE, UNE_HEURE)) throw new TropDAppels();

  // Le Super Admin génère toujours sur les clés de la plateforme, même quand
  // le cours est destiné à une organisation cliente : la propriétaire du
  // cours n'est pas la payeuse de la génération.
  return { orgId: me.role === "SUPER_ADMIN" ? null : me.orgId ?? null };
}
