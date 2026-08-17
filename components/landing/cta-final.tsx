"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowRight, Check } from "lucide-react";
import { DegradeOrganique } from "./mesh-gradient";
import { Reveal, TitreRevele } from "./primitives";

// ============================================================
// Conversion finale.
//
// Le champ e-mail ne « s'inscrit » à rien : il emmène à la création de
// compte avec l'adresse déjà saisie. Une coche verte suivie de rien du
// tout serait un mensonge d'interface — le visiteur croirait être inscrit
// et n'entendrait plus jamais parler de nous.
// ============================================================

/** Validation volontairement permissive : le serveur tranchera. */
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function TrouNoir() {
  const sansMouvement = useReducedMotion();

  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 grid place-items-center">
      {/* Disque d'accrétion : un dégradé conique qui tourne, masqué en
          anneau. Le centre reste noir — c'est ce vide qui attire l'œil. */}
      <motion.div
        className="h-[38rem] w-[38rem] max-w-[95vw] rounded-full opacity-40"
        style={{
          background:
            "conic-gradient(from 0deg, transparent, #7c4dff 20%, #22d3ee 40%, transparent 60%, #c026d3 80%, transparent)",
          maskImage: "radial-gradient(circle, transparent 32%, #000 44%, #000 62%, transparent 72%)",
          WebkitMaskImage:
            "radial-gradient(circle, transparent 32%, #000 44%, #000 62%, transparent 72%)",
          filter: "blur(22px)",
        }}
        // Sans mouvement, le disque ne tourne plus : il rougeoie. La rotation
        // est la forme d'animation la plus mal supportée — un objet circulaire
        // qui tourne suffit à donner le vertige. Une variation de luminosité,
        // non.
        animate={sansMouvement ? { opacity: [0.24, 0.46, 0.24] } : { rotate: 360 }}
        transition={
          sansMouvement
            ? { duration: 11, repeat: Infinity, ease: "easeInOut" }
            : { duration: 42, repeat: Infinity, ease: "linear" }
        }
      />
      {/* Le puits lui-même : assombrit le centre pour creuser l'image. */}
      <div
        className="absolute h-[19rem] w-[19rem] max-w-[60vw] rounded-full"
        style={{ background: "radial-gradient(circle, #000 42%, transparent 72%)" }}
      />
    </div>
  );
}

export function CtaFinal() {
  const router = useRouter();
  const [email, setEmail] = React.useState("");
  const [etat, setEtat] = React.useState<"repos" | "valide" | "erreur">("repos");

  function soumettre(e: React.FormEvent) {
    e.preventDefault();
    const propre = email.trim();

    if (!EMAIL.test(propre)) {
      setEtat("erreur");
      return;
    }

    setEtat("valide");
    // La coche a le temps d'être vue avant que la page ne change.
    setTimeout(() => router.push(`/register?email=${encodeURIComponent(propre)}`), 700);
  }

  return (
    <section className="relative isolate overflow-hidden bg-black py-28 sm:py-36">
      <DegradeOrganique intensite={0.45} />
      <TrouNoir />

      <div className="relative mx-auto max-w-3xl px-6 text-center">
        <TitreRevele
          as="h2"
          texte="Votre première formation, cet après-midi."
          className="text-balance text-3xl font-semibold tracking-[-0.03em] text-white sm:text-5xl"
        />

        <Reveal delay={0.2}>
          <p className="mx-auto mt-5 max-w-xl text-[15px] leading-relaxed text-white/50">
            Déposez un support, laissez la plateforme écrire, relisez. Le reste — voix,
            quiz, certificats, export — est déjà là.
          </p>
        </Reveal>

        <Reveal delay={0.3}>
          <form onSubmit={soumettre} className="mx-auto mt-10 max-w-md">
            <div
              className={`flex items-center gap-2 rounded-full border p-1.5 backdrop-blur-sm transition-colors ${
                etat === "erreur" ? "border-rose-400/50 bg-rose-500/5" : "border-white/[0.12] bg-white/[0.04]"
              }`}
            >
              <label htmlFor="cta-email" className="sr-only">
                Votre adresse e-mail
              </label>
              <input
                id="cta-email"
                type="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (etat === "erreur") setEtat("repos");
                }}
                placeholder="vous@organisme.fr"
                autoComplete="email"
                aria-invalid={etat === "erreur"}
                aria-describedby={etat === "erreur" ? "cta-erreur" : undefined}
                className="min-w-0 flex-1 bg-transparent px-4 py-2.5 text-[14.5px] text-white placeholder:text-white/30 focus:outline-none"
              />

              <button
                type="submit"
                disabled={etat === "valide"}
                className="relative inline-flex h-11 min-w-[3rem] items-center justify-center gap-2 rounded-full bg-white px-5 text-[13.5px] font-semibold text-black transition-transform hover:scale-[1.02] active:scale-[0.98] disabled:cursor-default focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-black"
              >
                <AnimatePresence mode="wait" initial={false}>
                  {etat === "valide" ? (
                    <motion.span
                      key="ok"
                      initial={{ scale: 0.4, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      transition={{ type: "spring", stiffness: 420, damping: 18 }}
                      className="flex items-center gap-1.5"
                    >
                      <Check className="h-4 w-4" strokeWidth={3} />
                      C&apos;est parti
                    </motion.span>
                  ) : (
                    <motion.span
                      key="go"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      className="flex items-center gap-1.5"
                    >
                      Commencer
                      <ArrowRight className="h-4 w-4" />
                    </motion.span>
                  )}
                </AnimatePresence>
              </button>
            </div>

            {/* `role="alert"` : sans lui, un lecteur d'écran ne signale
                jamais que la saisie a été refusée. */}
            {etat === "erreur" && (
              <p id="cta-erreur" role="alert" className="mt-3 text-[12.5px] text-rose-300">
                Cette adresse ne semble pas valide.
              </p>
            )}

            {/* La mention « aucune carte bancaire n'est demandée » a été
                retirée : les moyens de paiement arrivent, et une promesse
                que le formulaire suivant contredit fait plus de mal qu'un
                silence. */}
            <p className="mt-4 text-[12px] text-white/30">
              Votre compte est créé en quelques secondes.
            </p>
          </form>
        </Reveal>
      </div>
    </section>
  );
}
