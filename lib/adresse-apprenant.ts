import { cheminLienCourt } from "./lien-court";
import { cheminFormation, nomDomaineValide, segmentDisponible } from "./slug";

export type Formation = { id: string; org_slug?: string | null; slug?: string | null; domaine_actif?: boolean };
const segment = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

// Seuls les domaines provisionnés en HTTPS sont annoncés aux apprenants.
export function domaineFormateur(org: string, actif?: boolean) {
  if (!nomDomaineValide(org)) return null;
  const pret = actif ?? (process.env.NEXT_PUBLIC_DOMAINES_FORMATEURS ?? "")
    .split(",").some(s => s.trim() === org);
  return pret ? `https://${org}.aidarasa.com` : null;
}

export function adresseApprenant(origine: string, cours: Formation, code?: string) {
  const { org_slug: org, slug } = cours;
  const site = origine.replace(/\/$/, "").replace("://www.", "://");
  if (!org || !slug || !segment.test(org) || !segmentDisponible(org) || !segment.test(slug)) {
    return site + (code ? cheminLienCourt(code) : cheminFormation({ id: cours.id }));
  }
  const domaine = site === "https://aidarasa.com" && domaineFormateur(org, cours.domaine_actif);
  const base = domaine || `${site}/${org}`;
  return `${base}/${slug}${code ? "/" + code : ""}`;
}

// Le code reste la clé. Une adresse nommée ne doit jamais afficher le cours
// d'un autre organisme, même dans l'aperçu d'une messagerie.
export function correspondAuLien(
  params: { org?: string; formation?: string },
  org: string | null | undefined,
  formation: string | null
) {
  if (params.org === undefined && params.formation === undefined) return true;
  return !!org && !!formation && params.org === org && params.formation === formation;
}
