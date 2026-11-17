"use client";

import * as React from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { ArrowLeft, Eye, Monitor, RotateCw, Smartphone, Tablet } from "lucide-react";
import { CoursePlayer } from "@/components/player/course-player";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { fetchCourse } from "@/lib/course-service";
import { APPAREILS, ajusterAuCadre, tailleAppareil } from "@/lib/apercu-appareils";
import type { Appareil } from "@/lib/apercu-appareils";
import type { Course } from "@/lib/types";
import { cn } from "@/lib/utils";

// ============================================================
// Aperçu formateur : affiche le cours exactement comme le verra
// l'étudiant, SANS quitter l'espace d'administration ni basculer
// sur un compte étudiant. Un bandeau permet de revenir à l'éditeur.
//
// TÉLÉPHONE ET TABLETTE. Rétrécir la fenêtre du navigateur ne dit pas ce que
// verra un apprenant sur son téléphone : la barre latérale de l'espace, les
// marges de la fenêtre, tout fausse la largeur réelle. L'aperçu charge donc
// la formation dans un cadre aux dimensions exactes de l'appareil — la même
// page, à l'adresse `?cadre=1`, sans son bandeau. C'est un vrai navigateur de
// 390 points de large qui met en page : ce qui déborde ici débordera là-bas.
// ============================================================

const ICONES: Record<Appareil, typeof Monitor> = {
  ordinateur: Monitor,
  tablette: Tablet,
  telephone: Smartphone,
};

export default function PreviewPage() {
  const params = useParams<{ courseId: string }>();
  const search = useSearchParams();
  const from = search.get("from") ?? "/admin-pro";
  /** Chargée dans le cadre d'un appareil : la formation seule, sans bandeau. */
  const dansLeCadre = search.get("cadre") === "1";
  const [course, setCourse] = React.useState<Course | null | undefined>(undefined);
  const [appareil, setAppareil] = React.useState<Appareil>("ordinateur");
  const [paysage, setPaysage] = React.useState(false);

  React.useEffect(() => {
    fetchCourse(params.courseId)
      .then((c) => setCourse(c))
      .catch(() => setCourse(null));
  }, [params.courseId]);

  if (course === undefined) return null;

  if (course === null) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4">
        <p className="text-muted-foreground">Cours introuvable.</p>
        {!dansLeCadre && (
          <Button variant="outline" asChild>
            <Link href={from}>
              <ArrowLeft className="h-4 w-4" /> Retour
            </Link>
          </Button>
        )}
      </div>
    );
  }

  if (dansLeCadre) return <CoursePlayer course={course} embedded backHref={from} />;

  const surAppareil = appareil !== "ordinateur";

  return (
    <div className={cn("min-h-screen", surAppareil && "flex h-[100dvh] flex-col")}>
      {/* Bandeau d'aperçu formateur */}
      <div className="sticky top-0 z-50 flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-amber-500/30 bg-amber-500/10 px-4 py-2 backdrop-blur">
        <Badge variant="warning" className="gap-1.5">
          <Eye className="h-3.5 w-3.5" /> Mode aperçu
        </Badge>

        {/* Sur quel écran regarder la formation */}
        <div role="radiogroup" aria-label="Appareil de l'aperçu" className="flex items-center rounded-lg border bg-background p-0.5">
          {APPAREILS.map((a) => {
            const Icone = ICONES[a.id];
            const actif = appareil === a.id;
            return (
              <button
                key={a.id}
                type="button"
                role="radio"
                aria-checked={actif}
                onClick={() => setAppareil(a.id)}
                className={cn(
                  "flex h-8 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  actif ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-secondary"
                )}
              >
                <Icone className="h-4 w-4" aria-hidden />
                <span className={cn(!actif && "hidden sm:inline")}>{a.nom}</span>
              </button>
            );
          })}
        </div>
        {surAppareil && (
          <Button variant="outline" size="sm" onClick={() => setPaysage((p) => !p)}>
            <RotateCw className="h-4 w-4" />
            <span className="hidden sm:inline">{paysage ? "Portrait" : "Paysage"}</span>
          </Button>
        )}

        <span className="hidden min-w-0 flex-1 text-sm text-muted-foreground xl:block">
          Vous voyez le cours tel que le verront vos étudiants. Aucune progression
          n&apos;est enregistrée sur leur compte.
        </span>
        <Button variant="outline" size="sm" className="ml-auto xl:ml-0" asChild>
          <Link href={`/admin-pro/builder/${course.id}`}>
            <ArrowLeft className="h-4 w-4" /> <span className="hidden sm:inline">Revenir à l&apos;éditeur</span>
          </Link>
        </Button>
        <Button variant="ghost" size="sm" asChild>
          <Link href={from}>Tableau de bord</Link>
        </Button>
      </div>

      {surAppareil ? (
        <CadreAppareil courseId={course.id} appareil={appareil} paysage={paysage} from={from} />
      ) : (
        <CoursePlayer course={course} embedded backHref={from} />
      )}
    </div>
  );
}

/**
 * La formation dans un cadre aux dimensions d'un appareil.
 *
 * Le cadre garde TOUJOURS la largeur de l'appareil : c'est elle qui décide de
 * la mise en page. Quand il ne tient pas dans la fenêtre, il est réduit à
 * l'échelle — comme une photo de l'écran — plutôt que rogné : la mise en page
 * reste celle de l'appareil, au pixel près.
 */
function CadreAppareil({
  courseId,
  appareil,
  paysage,
  from,
}: {
  courseId: string;
  appareil: Appareil;
  paysage: boolean;
  from: string;
}) {
  const zone = React.useRef<HTMLDivElement>(null);
  const [place, setPlace] = React.useState<{ largeur: number; hauteur: number } | null>(null);

  React.useEffect(() => {
    const el = zone.current;
    if (!el) return;
    const mesurer = () => setPlace({ largeur: el.clientWidth, hauteur: el.clientHeight });
    mesurer();
    const observateur = new ResizeObserver(mesurer);
    observateur.observe(el);
    return () => observateur.disconnect();
  }, []);

  const taille = tailleAppareil(appareil, paysage);
  // Marge autour du cadre, et place de la légende au-dessous.
  const echelle = place ? ajusterAuCadre(taille, { largeur: place.largeur - 32, hauteur: place.hauteur - 64 }) : 1;
  const nom = APPAREILS.find((a) => a.id === appareil)?.nom ?? "";

  return (
    <div ref={zone} className="flex min-h-0 flex-1 flex-col items-center justify-center gap-2 overflow-hidden bg-slate-200 p-4 dark:bg-slate-900">
      {place && (
        <>
          <div
            className="overflow-hidden rounded-[1.75rem] border-[6px] border-slate-800 bg-background shadow-2xl"
            style={{ width: taille.largeur * echelle + 12, height: taille.hauteur * echelle + 12 }}
          >
            <iframe
              // Changer d'appareil ou d'orientation recharge le cadre : la
              // formation y repart de sa première leçon, à la bonne largeur.
              key={`${appareil}-${paysage}`}
              src={`/preview/${encodeURIComponent(courseId)}?cadre=1&from=${encodeURIComponent(from)}`}
              title={nom}
              className="origin-top-left border-0 bg-background"
              style={{
                width: taille.largeur,
                // La feuille du site borne toute iframe à la largeur de son
                // parent : ici le parent est le cadre RÉDUIT, et la formation
                // se mettrait en page à 260 points au lieu de 390.
                maxWidth: "none",
                height: taille.hauteur,
                transform: echelle === 1 ? undefined : `scale(${echelle})`,
              }}
            />
          </div>
          <p className="text-xs tabular-nums text-slate-600 dark:text-slate-400">
            <span>{nom}</span> — <span data-no-translate>{taille.largeur} × {taille.hauteur}</span>
            {echelle < 1 && (
              <>
                {" "}
                — <span>Réduit pour tenir dans la fenêtre</span>{" "}
                <span data-no-translate>({Math.round(echelle * 100)} %)</span>
              </>
            )}
          </p>
        </>
      )}
    </div>
  );
}
