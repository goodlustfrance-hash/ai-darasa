"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowRight, BookOpen, Layers, Search, X } from "lucide-react";
import { EnTeteSite, PiedDePageSite } from "@/components/landing/chrome";
import { ImageCharte } from "@/components/landing/image-charte";
import { DegradeOrganique } from "@/components/landing/mesh-gradient";
import { CarteLumineuse, Reveal, TitreRevele } from "@/components/landing/primitives";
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
// que d'esthétique : c'est la page vers laquelle mène le premier bouton
// du héros. Un visiteur qui passe d'un fond noir animé à une grille
// blanche a l'impression d'avoir changé de site, et le doute qui naît là
// se paie à l'inscription.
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
    let vivant = true;
    fetch("/api/public/courses", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        if (!vivant) return;
        setOrganismes(Array.isArray(d?.orgs) ? d.orgs : []);
      })
      .catch(() => {
        if (vivant) setOrganismes([]);
      });
    return () => {
      vivant = false;
    };
  }, []);

  // Le fond du document, pas seulement celui de la page : sans cela,
  // chaque rebond de défilement fait un éclair blanc en bas d'un site noir.
  React.useEffect(() => {
    const html = document.documentElement;
    const { body } = document;
    const avant = { html: html.style.backgroundColor, body: body.style.backgroundColor };
    html.style.backgroundColor = "#000";
    body.style.backgroundColor = "#000";
    return () => {
      html.style.backgroundColor = avant.html;
      body.style.backgroundColor = avant.body;
    };
  }, []);

  const accent = reglages.accentColor || DEFAULT_SETTINGS.accentColor;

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
    <div className="min-h-screen bg-black text-white antialiased">
      <EnTeteSite accent={accent} />

      <main>
        {/* ---- Bandeau ---- */}
        <section className="relative isolate overflow-hidden bg-black pb-14 pt-36 sm:pt-44">
          <DegradeOrganique intensite={0.7} />
          <div
            aria-hidden
            className="pointer-events-none absolute inset-x-0 bottom-0 h-32 bg-gradient-to-b from-transparent to-black"
          />

          <div className="relative mx-auto max-w-4xl px-6 text-center">
            <Reveal>
              <span className="inline-flex items-center gap-2 rounded-full border border-white/[0.08] bg-white/[0.04] px-4 py-1.5 text-[12px] font-medium text-white/70 backdrop-blur-sm">
                <BookOpen className="h-3.5 w-3.5" style={{ color: accent }} />
                Catalogue public
              </span>
            </Reveal>

            <TitreRevele
              texte="Toutes les formations publiées."
              className="mt-6 text-balance text-[2.2rem] font-semibold leading-[1.08] tracking-[-0.03em] text-white sm:text-[3.2rem]"
            />

            <Reveal delay={0.2}>
              <p className="mx-auto mt-5 max-w-xl text-pretty text-[15px] leading-relaxed text-white/55 sm:text-base">
                Chaque formation est conçue et délivrée par son organisme. Ouvrez une fiche
                pour voir le programme, la durée et les conditions d&apos;inscription.
              </p>
            </Reveal>

            {/* ---- Recherche ---- */}
            <Reveal delay={0.3}>
              <div className="relative mx-auto mt-9 max-w-lg">
                <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-white/35" />
                <input
                  type="search"
                  value={recherche}
                  onChange={(e) => setRecherche(e.target.value)}
                  placeholder="Chercher une formation, un thème, un organisme…"
                  aria-label="Chercher une formation"
                  className="h-12 w-full rounded-full border border-white/[0.10] bg-white/[0.04] pl-11 pr-11 text-[14.5px] text-white placeholder:text-white/30 focus:border-white/25 focus:outline-none focus:ring-2 focus:ring-white/10"
                />
                {recherche && (
                  <button
                    type="button"
                    onClick={() => setRecherche("")}
                    aria-label="Effacer la recherche"
                    className="absolute right-3 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-white/40 transition-colors hover:bg-white/[0.08] hover:text-white"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </Reveal>

            {/* ---- Filtre par organisme ---- */}
            {organismes && organismes.length > 1 && (
              <Reveal delay={0.36}>
                <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
                  <Pastille actif={!orgChoisi} accent={accent} onClick={() => setOrgChoisi(null)}>
                    Tous les organismes
                  </Pastille>
                  {organismes.map((o) => (
                    <Pastille
                      key={o.id}
                      actif={orgChoisi === o.id}
                      accent={accent}
                      onClick={() => setOrgChoisi(orgChoisi === o.id ? null : o.id)}
                    >
                      {o.name}
                    </Pastille>
                  ))}
                </div>
              </Reveal>
            )}
          </div>
        </section>

        {/* ---- Résultats ---- */}
        <section className="bg-black pb-28">
          <div className="mx-auto max-w-7xl px-6">
            {filtres === null ? (
              <GrilleSquelette />
            ) : total === 0 ? (
              <VideCatalogue
                accent={accent}
                filtre={Boolean(recherche || orgChoisi)}
                onReinitialiser={() => {
                  setRecherche("");
                  setOrgChoisi(null);
                }}
              />
            ) : (
              <div className="space-y-16">
                {filtres.map((o) => (
                  <div key={o.id}>
                    <div className="mb-6 flex items-center gap-3">
                      {o.logo_url ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={o.logo_url}
                          alt=""
                          className="h-9 w-9 shrink-0 rounded-lg object-contain"
                        />
                      ) : (
                        <span
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[11px] font-bold text-white"
                          style={{ background: o.primary_color }}
                        >
                          {o.name.slice(0, 2).toUpperCase()}
                        </span>
                      )}
                      <div className="min-w-0">
                        <h2 className="truncate text-[17px] font-semibold text-white">{o.name}</h2>
                        <p className="text-[12px] text-white/40">
                          {o.courses.length} formation{o.courses.length > 1 ? "s" : ""}
                        </p>
                      </div>
                    </div>

                    <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                      {o.courses.map((c) => (
                        <CarteFormation
                          key={c.id}
                          formation={c}
                          organismeSlug={o.slug}
                          accent={accent}
                        />
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </main>

      <PiedDePageSite />
    </div>
  );
}

// ------------------------------------------------------------

function Pastille({
  actif,
  accent,
  onClick,
  children,
}: {
  actif: boolean;
  accent: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={actif}
      className={cn(
        "rounded-full border px-3.5 py-1.5 text-[12.5px] transition-colors",
        actif
          ? "border-transparent font-semibold text-black"
          : "border-white/[0.10] text-white/55 hover:border-white/25 hover:text-white"
      )}
      style={actif ? { background: accent } : undefined}
    >
      {children}
    </button>
  );
}

function CarteFormation({
  formation,
  organismeSlug,
  accent,
}: {
  formation: Formation;
  organismeSlug: string | null;
  accent: string;
}) {
  const gratuit = !formation.price || formation.price <= 0;

  return (
    <CarteLumineuse className="h-full rounded-2xl">
      <Link
        href={cheminFormation({ ...formation, organismeSlug })}
        className="flex h-full flex-col"
      >
        {/* La vignette passe par le même traitement que les images de la
            vitrine : une couverture claire, posée telle quelle sur ce
            fond, sortirait de la charte à chaque nouvelle formation. */}
        <div className="relative aspect-[16/9] w-full overflow-hidden rounded-t-2xl">
          {formation.cover_image ? (
            <ImageCharte
              src={formation.cover_image}
              filtre="nuit"
              accent={accent}
              fondu={0.55}
              className="h-full w-full"
              imgClassName="transition-transform duration-500 group-hover:scale-[1.04]"
            />
          ) : (
            <div
              className={cn(
                "h-full w-full bg-gradient-to-br",
                formation.cover_gradient || "from-violet-600 to-cyan-500"
              )}
            >
              <span className="flex h-full w-full items-center justify-center">
                <BookOpen className="h-9 w-9 text-white/70" />
              </span>
            </div>
          )}

          {formation.category && (
            <span className="absolute left-3 top-3 rounded-full bg-black/60 px-2.5 py-1 text-[10.5px] font-medium text-white/85 backdrop-blur-sm">
              {formation.category}
            </span>
          )}
        </div>

        <div className="flex flex-1 flex-col p-5">
          <h3 className="text-[15.5px] font-semibold leading-snug text-white">
            {formation.title}
          </h3>

          {formation.description && (
            <p className="mt-2 line-clamp-2 text-[13px] leading-relaxed text-white/50">
              {formation.description}
            </p>
          )}

          <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[12px] text-white/40">
            <span className="flex items-center gap-1.5">
              <Layers className="h-3.5 w-3.5" />
              {formation.modules} module{formation.modules > 1 ? "s" : ""}
            </span>
            <span className="flex items-center gap-1.5">
              <BookOpen className="h-3.5 w-3.5" />
              {formation.lessons} leçon{formation.lessons > 1 ? "s" : ""}
            </span>
          </div>

          <div className="mt-5 flex items-center justify-between border-t border-white/[0.07] pt-4">
            <span
              className="text-[14px] font-semibold"
              style={{ color: gratuit ? "rgba(255,255,255,0.55)" : accent }}
            >
              {gratuit ? "Gratuit" : `${formation.price} ${formation.currency ?? "€"}`}
            </span>
            <span className="inline-flex items-center gap-1 text-[12.5px] text-white/45 transition-colors group-hover:text-white">
              Voir la fiche
              <ArrowRight className="h-3.5 w-3.5 transition-transform duration-300 group-hover:translate-x-0.5" />
            </span>
          </div>
        </div>
      </Link>
    </CarteLumineuse>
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
    <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3" aria-hidden>
      {Array.from({ length: 6 }, (_, i) => (
        <div key={i} className="overflow-hidden rounded-2xl border border-white/[0.06]">
          <div className="aspect-[16/9] w-full animate-pulse bg-white/[0.04]" />
          <div className="space-y-3 p-5">
            <div className="h-3.5 w-3/4 animate-pulse rounded bg-white/[0.06]" />
            <div className="h-3 w-full animate-pulse rounded bg-white/[0.04]" />
            <div className="h-3 w-2/3 animate-pulse rounded bg-white/[0.04]" />
          </div>
        </div>
      ))}
    </div>
  );
}

function VideCatalogue({
  accent,
  filtre,
  onReinitialiser,
}: {
  accent: string;
  filtre: boolean;
  onReinitialiser: () => void;
}) {
  return (
    <div className="mx-auto max-w-md rounded-2xl border border-white/[0.08] bg-white/[0.02] px-8 py-14 text-center">
      <span
        className="mx-auto flex h-12 w-12 items-center justify-center rounded-full"
        style={{ background: `${accent}1f` }}
      >
        <BookOpen className="h-5 w-5" style={{ color: accent }} />
      </span>

      {filtre ? (
        <>
          <p className="mt-5 text-[15px] font-medium text-white/85">Aucun résultat.</p>
          <p className="mt-2 text-[13.5px] leading-relaxed text-white/45">
            Aucune formation ne correspond à cette recherche.
          </p>
          <button
            type="button"
            onClick={onReinitialiser}
            className="mt-6 rounded-full border border-white/[0.12] px-4 py-2 text-[13px] text-white/70 transition-colors hover:bg-white/[0.06] hover:text-white"
          >
            Tout afficher
          </button>
        </>
      ) : (
        <>
          <p className="mt-5 text-[15px] font-medium text-white/85">
            Le catalogue est encore vide.
          </p>
          <p className="mt-2 text-[13.5px] leading-relaxed text-white/45">
            Les formations apparaîtront ici dès qu&apos;un organisme en publiera une.
          </p>
          <Link
            href="/register"
            className="mt-6 inline-flex items-center gap-1.5 rounded-full px-5 py-2.5 text-[13.5px] font-semibold text-white transition-transform hover:scale-[1.03]"
            style={{ background: accent }}
          >
            Publier la vôtre
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </>
      )}
    </div>
  );
}
