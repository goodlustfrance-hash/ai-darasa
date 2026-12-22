"use client";

import { Academie } from "@/components/landing/academie";

import * as React from "react";
import Link from "next/link";
import { chargerCatalogue, remplacerCouverture } from "@/components/landing/catalogue-public";
import { BookOpen, Layers, Search, X } from "lucide-react";
import { CoqueSite } from "@/components/landing/chrome";
import { cheminFormation } from "@/lib/slug";
import {
  DEFAULT_SETTINGS,
  fetchHomepageSettings,
  loadHomepageSettings,
  type HomepageSettings,
} from "@/lib/homepage-settings";
import { cn } from "@/lib/utils";

// ============================================================
// Catalogue public — toutes les formations publiées.
//
// Même charte que la page d'accueil, et pour une raison qui n'est pas
// que d'esthétique : c'est la page vers laquelle mène le second bouton
// du héros. Un visiteur qui change de décor en changeant de page a
// l'impression d'avoir changé de site, et le doute qui naît là se paie à
// l'inscription.
//
// Les formations sont regroupées par organisme, parce que c'est
// l'organisme qui délivre l'attestation : afficher un catalogue à plat
// laisserait croire que tout vient d'AI Darasa.
//
// Rien n'est chargé côté serveur : la liste est publique et change
// souvent, un rendu statique l'aurait figée jusqu'au prochain
// déploiement.
// ============================================================

interface Formation {
  id: string;
  title: string;
  description: string | null;
  slug?: string | null;
  cover_image: string | null;
  cover_gradient: string | null;
  category?: string;
  price?: number;
  currency?: string;
  modules: number;
  lessons: number;
}

interface Organisme {
  id: string;
  name: string;
  logo_url: string | null;
  primary_color: string;
  slug: string | null;
  courses: Formation[];
}

/**
 * Ramène un texte à sa forme comparable : minuscules, sans accents.
 *
 * « securite » ne trouvait pas « Sécurité ». Sur un site français c'est la
 * moitié des recherches qui échouait — on tape rarement les accents depuis
 * un téléphone. `normalize("NFD")` sépare la lettre de son accent, et la
 * plage Unicode retirée ne contient QUE ces signes diacritiques : le « ç »
 * devient « c », le « é » devient « e », rien d'autre ne bouge.
 */
function aplatir(texte: string): string {
  return texte
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");
}

export default function PageFormations() {
  const [reglages, setReglages] = React.useState<HomepageSettings>(DEFAULT_SETTINGS);
  const [organismes, setOrganismes] = React.useState<Organisme[] | null>(null);
  const [erreur, setErreur] = React.useState(false);
  const [essai, setEssai] = React.useState(0);
  const [recherche, setRecherche] = React.useState("");
  const [orgChoisi, setOrgChoisi] = React.useState<string | null>(null);

  React.useEffect(() => {
    setReglages(loadHomepageSettings());
    fetchHomepageSettings().then(setReglages).catch(() => {});
  }, []);

  // Recherche reprise de l'adresse (« /formations?q=secourisme »).
  //
  // Deux raisons : un résultat de recherche se partage et se met en favori,
  // et c'est cette adresse que le site déclare à Google comme point d'entrée
  // de sa recherche interne. Une déclaration qui ne mènerait nulle part
  // serait pire que pas de déclaration du tout.
  //
  // Lu dans un effet plutôt qu'avec `useSearchParams` : ce dernier force la
  // page entière dans une frontière Suspense au moment de la construction.
  React.useEffect(() => {
    const q = new URLSearchParams(window.location.search).get("q");
    if (q) setRecherche(q);
  }, []);

  // Le champ et l'adresse restent d'accord, sans empiler une entrée
  // d'historique par frappe : `replaceState` remplace au lieu d'ajouter.
  React.useEffect(() => {
    const url = new URL(window.location.href);
    if (recherche.trim()) url.searchParams.set("q", recherche.trim());
    else url.searchParams.delete("q");
    window.history.replaceState(null, "", url);
  }, [recherche]);

  React.useEffect(() => {
    const requete = new AbortController();
    chargerCatalogue(requete.signal)
      .then((d) => {
        if (requete.signal.aborted) return;
        const liste: Organisme[] = d.orgs;
        setOrganismes(liste);
        const slug = new URLSearchParams(window.location.search).get("org");
        if (slug) setOrgChoisi(liste.find(o => o.slug === slug)?.id ?? "aucune-formation");
      })
      .catch(() => {
        if (!requete.signal.aborted) setErreur(true);
      });
    return () => {
      requete.abort();
    };
  }, [essai]);

  // L'orange du logo par défaut ; la couleur du Super Admin s'il en a choisi une.
  const choisie = reglages.accentColor?.toLowerCase();
  const accent =
    choisie && choisie !== DEFAULT_SETTINGS.accentColor.toLowerCase() && choisie !== "#d5ee8d"
      ? reglages.accentColor
      : undefined;

  // Filtrage : la recherche porte sur le titre, la description, la
  // catégorie ET le nom de l'organisme — on cherche autant « secourisme »
  // que « Croix-Rouge ».
  const filtres = React.useMemo(() => {
    if (!organismes) return null;
    const q = aplatir(recherche);

    return organismes
      .filter((o) => !orgChoisi || o.id === orgChoisi)
      .map((o) => ({
        ...o,
        courses: o.courses.filter((c) => {
          if (!q) return true;
          return [c.title, c.description, c.category, o.name]
            .filter(Boolean)
            .some((v) => aplatir(String(v)).includes(q));
        }),
      }))
      .filter((o) => o.courses.length > 0);
  }, [organismes, recherche, orgChoisi]);

  const total = filtres?.reduce((n, o) => n + o.courses.length, 0) ?? 0;

  return (
    <CoqueSite accent={accent}>
      {/* ---- En-tête de page : le titre, puis de quoi chercher ---- */}
      <section className="drs-page-tete">
        <Academie sujet="livres" />
        <div className="drs-shell drs-entree">
          <span className="drs-pastille drs-pastille--blanc">
            <BookOpen size={15} aria-hidden />
            Catalogue public
          </span>
          <h1 className="drs-h1" style={{ marginTop: "1.1rem", maxWidth: "15ch" }}>
            Toutes les formations publiées.
          </h1>
          <p className="drs-chapeau">
            Chaque formation est conçue et délivrée par son organisme. Ouvrez une fiche pour voir le
            programme, la durée et les conditions d&apos;inscription.
          </p>

          <div style={{ marginTop: "2rem" }}>
            <div className="drs-recherche">
              <Search size={19} aria-hidden />
              <input
                type="search"
                className="drs-champ"
                value={recherche}
                onChange={(e) => setRecherche(e.target.value)}
                placeholder="Chercher une formation, un thème, un organisme…"
                aria-label="Chercher une formation"
              />
              {recherche && (
                <button type="button" onClick={() => setRecherche("")} aria-label="Effacer la recherche">
                  <X size={17} aria-hidden />
                </button>
              )}
            </div>

            {organismes && organismes.length > 1 && (
              <div className="drs-filtres">
                <button type="button" className="drs-filtre" aria-pressed={!orgChoisi} onClick={() => setOrgChoisi(null)}>
                  Tous les organismes
                </button>
                {organismes.map((o) => (
                  <button
                    key={o.id}
                    type="button"
                    className="drs-filtre"
                    aria-pressed={orgChoisi === o.id}
                    onClick={() => setOrgChoisi(orgChoisi === o.id ? null : o.id)}
                    data-no-translate
                  >
                    {o.name}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* ---- Résultats ---- */}
      <section style={{ paddingBottom: "clamp(4rem, 8vw, 6.5rem)" }}>
        <div className="drs-shell">
          {erreur ? (
            <div role="alert" className="space-y-4">
              <p>Impossible de charger le catalogue.</p>
              <button className="drs-btn" onClick={() => { setErreur(false); setEssai(e => e + 1); }}>Réessayer</button>
            </div>
          ) : filtres === null ? (
            <GrilleSquelette />
          ) : total === 0 ? (
            <VideCatalogue
              filtre={Boolean(recherche || orgChoisi)}
              onReinitialiser={() => {
                setRecherche("");
                setOrgChoisi(null);
              }}
            />
          ) : (
            <div style={{ display: "grid", gap: "3.5rem" }}>
              {filtres.map((o) => (
                <div key={o.id}>
                  <div className="drs-organisme">
                    {o.logo_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={o.logo_url} alt="" />
                    ) : (
                      <span style={{ background: o.primary_color }} data-no-translate aria-hidden>
                        {o.name.slice(0, 2).toUpperCase()}
                      </span>
                    )}
                    <div>
                      <h2 className="drs-h3" data-no-translate>
                        {o.name}
                      </h2>
                      <p className="drs-note">
                        {o.courses.length} formation{o.courses.length > 1 ? "s" : ""}
                      </p>
                    </div>
                  </div>

                  <div className="drs-grille-fiches">
                    {o.courses.map((c) => (
                      <CarteFormation key={c.id} formation={c} organismeSlug={o.slug} />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </CoqueSite>
  );
}

// ------------------------------------------------------------

function CarteFormation({
  formation,
  organismeSlug,
}: {
  formation: Formation;
  organismeSlug: string | null;
}) {
  const gratuit = !formation.price || formation.price <= 0;

  return (
    <Link href={cheminFormation({ ...formation, organismeSlug })} className="drs-fiche">
      <div className="drs-fiche-image">
        {formation.cover_image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={formation.cover_image} onError={remplacerCouverture} alt="" loading="lazy" />
        ) : (
          <div className={cn("flex h-full w-full items-center justify-center bg-gradient-to-br", formation.cover_gradient || "from-[#183b65] to-[#081c38]")}>
            <img src="/images/premium/livres.webp" loading="lazy" alt="" style={{objectFit:"contain",height:"93%"}} />
          </div>
        )}
        {formation.category && (
          <span className="drs-pastille drs-pastille--blanc drs-fiche-categorie" data-no-translate>
            {formation.category}
          </span>
        )}
      </div>

      {/* Le titre et le résumé sont ceux du formateur : ils restent dans sa langue. */}
      <div className="drs-fiche-corps">
        <h3 className="drs-h3" data-no-translate>
          {formation.title}
        </h3>
        {formation.description && (
          <p className="drs-fiche-resume" data-no-translate>
            {formation.description}
          </p>
        )}

        <div className="drs-fiche-meta">
          <span>
            <Layers size={15} aria-hidden />
            {formation.modules} module{formation.modules > 1 ? "s" : ""}
          </span>
          <span>
            <BookOpen size={15} aria-hidden />
            {formation.lessons} leçon{formation.lessons > 1 ? "s" : ""}
          </span>
        </div>

        <div className="drs-fiche-pied">
          <span className={cn("drs-pastille", !gratuit && "drs-pastille--peche")}>
            {gratuit ? "Gratuit" : `${formation.price} ${formation.currency ?? "€"}`}
          </span>
          <span className="drs-fiche-suite">Voir la fiche</span>
        </div>
      </div>
    </Link>
  );
}

/**
 * Squelette pendant le chargement.
 *
 * Des cadres à la bonne taille, pas un texte « Chargement… » : la grille
 * ne saute pas quand les vraies cartes arrivent.
 */
function GrilleSquelette() {
  return (
    <div className="drs-grille-fiches" aria-hidden>
      {Array.from({ length: 6 }, (_, i) => (
        <div key={i} className="overflow-hidden rounded-[22px] border-2 border-encre/10 bg-white">
          <div className="aspect-[16/9] w-full animate-pulse bg-ciel" />
          <div className="space-y-3 p-5">
            <div className="h-4 w-3/4 animate-pulse rounded bg-ciel" />
            <div className="h-3 w-full animate-pulse rounded bg-ciel" />
            <div className="h-3 w-2/3 animate-pulse rounded bg-ciel" />
          </div>
        </div>
      ))}
    </div>
  );
}

function VideCatalogue({ filtre, onReinitialiser }: { filtre: boolean; onReinitialiser: () => void }) {
  return (
    <div className="drs-carte" style={{ maxWidth: "30rem", padding: "2.5rem 2rem" }}>
      <BookOpen size={30} aria-hidden style={{ color: "var(--drs-accent)" }} />

      {filtre ? (
        <>
          <h2 className="drs-h3" style={{ marginTop: "1rem" }}>
            Aucun résultat.
          </h2>
          <p style={{ margin: "0.5rem 0 1.5rem", color: "var(--drs-encre-2)" }}>
            Aucune formation ne correspond à cette recherche.
          </p>
          <button type="button" onClick={onReinitialiser} className="drs-btn drs-btn--clair drs-btn--petit">
            Tout afficher
          </button>
        </>
      ) : (
        <>
          <h2 className="drs-h3" style={{ marginTop: "1rem" }}>
            Le catalogue est encore vide.
          </h2>
          <p style={{ margin: "0.5rem 0 1.5rem", color: "var(--drs-encre-2)" }}>
            Les formations apparaîtront ici dès qu&apos;un organisme en publiera une.
          </p>
          <Link href="/register" className="drs-btn drs-btn--petit">
            Publier la vôtre
          </Link>
        </>
      )}
    </div>
  );
}
