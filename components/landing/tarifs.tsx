"use client";

import * as React from "react";
import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import { Check, Crown, Infinity as InfinityIcon } from "lucide-react";
import {
  CATALOGUE_DEFAUT,
  DEVISES,
  fetchCatalogue,
  type Catalogue,
  type Devise,
  type Plan,
} from "@/lib/plans";
import { BoutonMagnetique, CarteLumineuse, Compteur, Reveal } from "./primitives";
import { cn } from "@/lib/utils";

// ============================================================
// Tarifs.
//
// Rien n'est écrit en dur ici : formules, prix, libellés et avantages
// viennent du catalogue publié par le Super Admin. Recopier les montants
// dans la page d'accueil aurait garanti qu'ils divergent un jour de ceux
// de la page /tarifs — et un prix qui diffère selon la page où on le lit
// est un problème contractuel, pas un problème d'affichage.
// ============================================================

interface Places {
  total: number | null;
  vendues: number;
  restantes: number | null;
}

export function Tarifs({ accent }: { accent: string }) {
  const [catalogue, setCatalogue] = React.useState<Catalogue>(CATALOGUE_DEFAUT);
  const [annuel, setAnnuel] = React.useState(true);
  const [devise, setDevise] = React.useState<Devise>("EUR");
  const [places, setPlaces] = React.useState<Places | null>(null);

  React.useEffect(() => {
    fetchCatalogue().then(setCatalogue).catch(() => {});
    fetch("/api/public/lifetime-seats", { cache: "no-store" })
      .then((r) => r.json())
      .then(setPlaces)
      .catch(() => {});
  }, []);

  const sym = DEVISES[devise].symbole;

  return (
    <section id="tarifs" className="relative bg-black py-24 sm:py-32">
      <div className="mx-auto max-w-7xl px-6">
        <Reveal className="text-center">
          <p className="text-[13px] font-medium uppercase tracking-[0.18em] text-white/35">
            {catalogue.textes.titre}
          </p>
          <h2 className="mx-auto mt-4 max-w-2xl text-balance text-3xl font-semibold tracking-[-0.03em] text-white sm:text-5xl">
            {catalogue.textes.sousTitre}
          </h2>
        </Reveal>

        {/* ---- Commutateurs ---- */}
        <Reveal delay={0.1}>
          <div className="mt-10 flex flex-wrap items-center justify-center gap-3">
            <Bascule
              annuel={annuel}
              setAnnuel={setAnnuel}
              libelles={[catalogue.textes.mensuel, catalogue.textes.annuel]}
              accent={accent}
            />
            <div className="flex rounded-full border border-white/[0.08] p-1">
              {(Object.keys(DEVISES) as Devise[]).map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setDevise(d)}
                  className={cn(
                    "rounded-full px-3 py-1.5 text-[12px] font-medium transition-colors",
                    devise === d ? "bg-white/10 text-white" : "text-white/40 hover:text-white/70"
                  )}
                >
                  {DEVISES[d].symbole}
                </button>
              ))}
            </div>
          </div>
          <p className="mt-3 text-center text-[12.5px] text-white/35">
            {annuel ? catalogue.textes.economie : " "}
          </p>
        </Reveal>

        {/* ---- Les formules ---- */}
        <div className="mt-12 grid gap-4 lg:grid-cols-3">
          {catalogue.plans.map((p, i) => (
            <CartePlan
              key={p.id}
              plan={p}
              annuel={annuel}
              devise={devise}
              symbole={sym}
              accent={accent}
              vedetteLabel={catalogue.textes.vedette}
              bouton={catalogue.textes.bouton}
              delai={i * 0.08}
            />
          ))}
        </div>

        {/* ---- L'offre à vie ---- */}
        {catalogue.lifetime.actif && (
          <BanniereAVie
            catalogue={catalogue}
            devise={devise}
            symbole={sym}
            places={places}
          />
        )}
      </div>
    </section>
  );
}

// ------------------------------------------------------------

function Bascule({
  annuel,
  setAnnuel,
  libelles,
  accent,
}: {
  annuel: boolean;
  setAnnuel: (v: boolean) => void;
  libelles: [string, string];
  accent: string;
}) {
  return (
    <div className="relative flex rounded-full border border-white/[0.08] p-1">
      {libelles.map((l, i) => {
        const actif = (i === 1) === annuel;
        return (
          <button
            key={l}
            type="button"
            onClick={() => setAnnuel(i === 1)}
            className="relative rounded-full px-5 py-1.5 text-[12.5px] font-medium transition-colors"
          >
            {/* Le fond glisse d'un libellé à l'autre grâce à `layoutId` :
                une seule pastille animée, pas deux qui se croisent. */}
            {actif && (
              <motion.span
                layoutId="bascule-tarifs"
                className="absolute inset-0 rounded-full"
                style={{ background: `color-mix(in srgb, ${accent} 30%, transparent)` }}
                transition={{ type: "spring", stiffness: 320, damping: 30 }}
              />
            )}
            <span className={cn("relative", actif ? "text-white" : "text-white/40")}>{l}</span>
          </button>
        );
      })}
    </div>
  );
}

function CartePlan({
  plan,
  annuel,
  devise,
  symbole,
  accent,
  vedetteLabel,
  bouton,
  delai,
}: {
  plan: Plan;
  annuel: boolean;
  devise: Devise;
  symbole: string;
  accent: string;
  vedetteLabel: string;
  bouton: string;
  delai: number;
}) {
  const prix = annuel ? plan.annuel[devise] : plan.mensuel[devise];

  return (
    <Reveal delay={delai} className="h-full">
      <CarteLumineuse
        couleur={plan.vedette ? accent : "#7c4dff"}
        className={cn("h-full p-7", plan.vedette && "border-white/20")}
      >
        {plan.vedette && (
          <>
            {/* Bordure animée en dégradé, réservée à la formule mise en
                avant : le procédé perd tout son sens s'il est partout. */}
            <span
              aria-hidden
              className="pointer-events-none absolute inset-0 rounded-3xl opacity-60"
              style={{
                background: `conic-gradient(from 0deg, transparent, ${accent}, transparent 40%)`,
                maskImage: "linear-gradient(#000 0 0)",
                WebkitMaskComposite: "xor",
                padding: 1,
              }}
            />
          </>
        )}

        {/* La pastille est DANS le flux, au-dessus du nom, et non posée en
            absolu dans le coin : là, elle recouvrait la fin de l'accroche —
            « Pour un organisme qui forme au quotidien » se lisait tronqué.
            Une réserve de hauteur équivalente garde les trois cartes
            alignées sur la même ligne de titre. */}
        <div className="mb-3 h-[22px]">
          {plan.vedette && (
            <span
              className="inline-block rounded-full px-2.5 py-1 text-[10.5px] font-semibold uppercase tracking-wider text-white"
              style={{ background: `color-mix(in srgb, ${accent} 35%, transparent)` }}
            >
              {vedetteLabel}
            </span>
          )}
        </div>

        <h3 className="text-lg font-semibold text-white">{plan.nom}</h3>
        <p className="mt-1 text-[13px] text-white/45">{plan.accroche}</p>

        <div className="mt-6 flex items-baseline gap-1.5 text-white">
          <Compteur valeur={prix} className="text-4xl font-semibold tracking-[-0.03em]" />
          <span className="text-lg text-white/60">{symbole}</span>
          <span className="text-[13px] text-white/35">/{annuel ? "an" : "mois"}</span>
        </div>

        <ul className="mt-6 space-y-2.5">
          {plan.avantages.map((a) => (
            <li key={a} className="flex items-start gap-2.5 text-[13.5px] text-white/60">
              <Check className="mt-0.5 h-4 w-4 shrink-0" style={{ color: accent }} />
              {a}
            </li>
          ))}
        </ul>

        <Link
          href={`/register?plan=${encodeURIComponent(plan.id)}&periode=${annuel ? "yearly" : "monthly"}`}
          className={cn(
            "mt-7 flex w-full items-center justify-center rounded-full px-5 py-3 text-[13.5px] font-semibold transition-colors",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70 focus-visible:ring-offset-2 focus-visible:ring-offset-black",
            plan.vedette
              ? "text-white"
              : "border border-white/[0.08] text-white/70 hover:border-white/25 hover:text-white"
          )}
          style={plan.vedette ? { background: accent } : undefined}
        >
          {bouton}
        </Link>
      </CarteLumineuse>
    </Reveal>
  );
}

// ------------------------------------------------------------

const DORE = "#d4af37";

function BanniereAVie({
  catalogue,
  devise,
  symbole,
  places,
}: {
  catalogue: Catalogue;
  devise: Devise;
  symbole: string;
  places: Places | null;
}) {
  const sansMouvement = useReducedMotion();
  const l = catalogue.lifetime;
  const prix = l.prix[devise];

  // Le compteur n'existe QUE si le Super Admin a fixé un nombre de places
  // et que le serveur a pu le confirmer. Aucune valeur inventée en repli.
  const compteur =
    places && typeof places.total === "number" && typeof places.restantes === "number"
      ? places
      : null;
  const proportion = compteur ? compteur.restantes! / compteur.total! : 0;

  return (
    <Reveal delay={0.15}>
      <div className="relative mt-6 overflow-hidden rounded-3xl border border-[#d4af37]/25 bg-[#08070a] p-8 sm:p-10">
        {/* Reflet chromé : une bande claire qui traverse lentement le noir. */}
        <motion.span
          aria-hidden
          className="pointer-events-none absolute inset-y-0 w-1/3"
          style={{
            background:
              "linear-gradient(100deg, transparent, rgba(212,175,55,.14) 45%, rgba(255,255,255,.06) 55%, transparent)",
          }}
          // Sans mouvement, le reflet ne traverse plus : il se pose au tiers
          // de la carte et s'allume par intermittence. L'or reste vivant,
          // rien ne bouge.
          initial={{ left: sansMouvement ? "34%" : "-35%" }}
          animate={
            sansMouvement ? { opacity: [0.3, 1, 0.3] } : { left: ["-35%", "115%"] }
          }
          transition={
            sansMouvement
              ? { duration: 9, repeat: Infinity, ease: "easeInOut" }
              : { duration: 7, repeat: Infinity, ease: "easeInOut", repeatDelay: 3 }
          }
        />

        <div className="relative grid gap-8 lg:grid-cols-[1.15fr_0.85fr] lg:items-center">
          <div>
            <div
              className="inline-flex items-center gap-2 rounded-full border px-3 py-1 text-[11px] font-semibold uppercase tracking-wider"
              style={{ borderColor: `${DORE}55`, color: DORE }}
            >
              <Crown className="h-3.5 w-3.5" />
              Édition limitée
            </div>

            <h3 className="mt-5 text-2xl font-semibold tracking-[-0.02em] text-white sm:text-4xl">
              {l.nom}
            </h3>
            <p className="mt-2 max-w-lg text-[14.5px] text-white/50">{l.accroche}</p>

            <ul className="mt-6 grid gap-2.5 sm:grid-cols-2">
              {l.avantages.map((a) => (
                <li key={a} className="flex items-start gap-2.5 text-[13.5px] text-white/60">
                  <InfinityIcon className="mt-0.5 h-4 w-4 shrink-0" style={{ color: DORE }} />
                  {a}
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-2xl border border-white/[0.08] bg-black/50 p-6">
            <div className="flex items-baseline gap-1.5 text-white">
              <Compteur valeur={prix} className="text-4xl font-semibold tracking-[-0.03em]" />
              <span className="text-lg text-white/60">{symbole}</span>
            </div>
            <p className="mt-1 text-[12.5px] text-white/35">{catalogue.textes.paiementUnique}</p>

            {compteur && (
              <div className="mt-6">
                <div className="flex items-baseline justify-between text-[12.5px]">
                  <span className="font-medium" style={{ color: DORE }}>
                    {compteur.restantes} place{compteur.restantes! > 1 ? "s" : ""} restante
                    {compteur.restantes! > 1 ? "s" : ""}
                  </span>
                  <span className="text-white/30">sur {compteur.total}</span>
                </div>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/[0.07]">
                  <motion.div
                    className="h-full rounded-full"
                    style={{ background: `linear-gradient(90deg,${DORE},#f5e6a8)` }}
                    initial={{ width: 0 }}
                    whileInView={{ width: `${Math.round(proportion * 100)}%` }}
                    viewport={{ once: true }}
                    transition={{ duration: 1.1, ease: "easeOut" }}
                  />
                </div>
              </div>
            )}

            <BoutonMagnetique
              href="/register?plan=illimite&periode=lifetime"
              couleur={DORE}
              className="mt-6 w-full border-[#d4af37]/40"
            >
              Prendre la licence à vie
            </BoutonMagnetique>
          </div>
        </div>
      </div>
    </Reveal>
  );
}
