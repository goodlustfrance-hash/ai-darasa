import { ExternalLink, ShieldAlert } from "lucide-react";
import type { MotifRefus } from "@/lib/domaines-embed";

// ============================================================
// Ce que voit un visiteur quand une formation refuse de s'afficher dans
// une iframe.
//
// Deux lecteurs très différents arrivent ici : le visiteur du site, qui
// veut seulement savoir où suivre la formation, et l'administrateur de
// l'organisme, qui vient de coller son code et se demande pourquoi rien ne
// s'affiche. Le message répond au premier ; la note du bas, au second — et
// elle lui dit QUEL domaine déclarer, celui que le serveur a réellement vu.
// ============================================================

type Motif =
  | MotifRefus
  | "introuvable"
  /** Lien court désactivé par le formateur, mal recopié, ou formation supprimée. */
  | "lien-invalide"
  /** Trop d'ouvertures de liens courts depuis la même adresse. */
  | "lien-patientez"
  /** Lien avec suivi sur une formation que le formateur n'a pas encore publiée. */
  | "lien-ferme";

const TITRES: Record<Motif, string> = {
  introuvable: "Formation introuvable",
  "lien-invalide": "Ce lien ne mène plus à une formation",
  "lien-patientez": "Trop d'essais en peu de temps",
  "lien-ferme": "Cette formation n'est pas encore ouverte",
  payante: "Cette formation se suit sur AI Darasa",
  "aucun-domaine": "L'intégration de cette formation n'est pas activée",
  "origine-inconnue": "Cette page est faite pour être intégrée à un site",
  "domaine-non-autorise": "Cette formation ne peut pas être affichée sur ce site",
};

export function RefusIntegration({
  motif,
  hote,
  organisme,
  titre,
  lien,
}: {
  motif: Motif;
  /** Site qui affiche l'iframe, tel que le serveur l'a vu. */
  hote?: string | null;
  organisme?: string | null;
  titre?: string | null;
  /** Adresse de la fiche publique de la formation. */
  lien?: string | null;
}) {
  const qui = organisme || "L'organisme de formation";

  const explication: Record<Motif, string> = {
    introuvable: "Elle n'existe pas, ou n'est pas publiée.",
    "lien-invalide":
      "Le formateur l'a désactivé, ou l'adresse a été mal recopiée. Demandez-lui un nouveau lien.",
    "lien-patientez": "Attendez une minute, puis rouvrez le lien.",
    "lien-ferme":
      "Votre formateur ne l'a pas encore publiée. Gardez ce lien : il s'ouvrira dès qu'elle le sera.",
    payante: `Elle est payante : ${qui} en ouvre l'accès à ses apprenants inscrits. Elle ne s'affiche pas dans un autre site.`,
    "aucun-domaine": `${qui} n'a déclaré aucun site autorisé à l'afficher.`,
    "origine-inconnue":
      "Ouverte seule, ou depuis un site qui masque son adresse, elle ne peut pas vérifier où elle s'affiche.",
    "domaine-non-autorise": hote
      ? `${qui} n'a pas autorisé « ${hote} » à l'afficher.`
      : `${qui} n'a pas autorisé ce site à l'afficher.`,
  };

  const pourLAdministrateur: Partial<Record<Motif, string>> = {
    "aucun-domaine":
      "Vous gérez cet organisme ? Déclarez votre site dans Marque blanche → Domaines autorisés.",
    "origine-inconnue":
      "Vous gérez cet organisme ? Ajoutez referrerpolicy=\"strict-origin-when-cross-origin\" à la balise iframe : votre site demande au navigateur de taire son adresse.",
    "domaine-non-autorise": hote
      ? `Vous gérez cet organisme ? Ajoutez « ${hote.replace(/^www\./, "")} » dans Marque blanche → Domaines autorisés.`
      : "Vous gérez cet organisme ? Déclarez ce site dans Marque blanche → Domaines autorisés.",
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-background p-4 text-foreground">
      <div className="w-full max-w-md rounded-2xl border bg-card p-6 text-center shadow-sm">
        <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-secondary">
          <ShieldAlert className="h-5 w-5 text-muted-foreground" aria-hidden />
        </span>

        {titre && motif !== "introuvable" && motif !== "lien-invalide" && motif !== "lien-patientez" && motif !== "lien-ferme" && (
          <p className="mt-4 text-xs font-medium uppercase tracking-wider text-muted-foreground">
            {titre}
          </p>
        )}
        <h1 className="mt-2 text-lg font-semibold [text-wrap:balance]">{TITRES[motif]}</h1>
        <p className="mt-2 text-sm text-muted-foreground">{explication[motif]}</p>

        {lien && (
          <a
            href={lien}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-5 inline-flex h-10 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
          >
            Voir la formation <ExternalLink className="h-4 w-4" aria-hidden />
          </a>
        )}

        {pourLAdministrateur[motif] && (
          <p className="mt-5 border-t pt-4 text-left text-xs leading-relaxed text-muted-foreground">
            {pourLAdministrateur[motif]}
          </p>
        )}
      </div>
    </main>
  );
}
