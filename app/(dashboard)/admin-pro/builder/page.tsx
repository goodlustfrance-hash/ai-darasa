"use client";

import { Academie } from "@/components/landing/academie";

import * as React from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRight,
  Check,
  FileText,
  FileUp,
  Globe,
  Plus,
  Sparkles,
  Type,
  Video,
  Wand2,
  X,
} from "lucide-react";
import { PageTransition } from "@/components/animations";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { MediaLibrary } from "@/components/builder/media-library";
import { CourseDocument, documentDepuisGeneration } from "@/components/course-document";
import { purgerClesNavigateur } from "@/lib/api-keys-store";
import { getActiveOrg, setActiveOrg, useRole } from "@/lib/role";
import { loadOrgs } from "@/lib/org-store";
import { aiCourseToEntity } from "@/lib/course-store";
import { illustrer, trouverVideos } from "@/lib/ai-parsers/illustrer";
import { assainirDiaporama } from "@/lib/diaporama";
import { assemblerCours } from "@/lib/ai-parsers/assembler";
import {
  GenerationArretee,
  appelerGeneration,
  lireCorps,
  type OptionsAppel,
} from "@/lib/ai-parsers/appel-generation";
import { extraitPertinent } from "@/lib/ai-parsers/extrait";
import { ProgressionGeneration } from "@/components/builder/progression-generation";
import {
  etatsInitiaux,
  type EtatPhase,
  type Etats,
  type Phase,
} from "@/lib/progression-generation";
import {
  assainirQcm,
  repartirQcm,
  sommaireQcm,
  zonesQcm,
  type QcmSource,
} from "@/lib/qcm-source";
import { VOICE_LANGS, voicesForLang, voixParDefaut, type VoiceLang } from "@/lib/voices";
import { LANGUES_FORMATION, type LangueFormation } from "@/lib/langue-formation";
import { createCourse } from "@/lib/course-service";
import type { AIGeneratedCourse, Organization, UserMedia } from "@/lib/types";

type SourceTab = "text" | "url" | "file" | "video";

/** Une ressource ajoutée à la liste : l'IA les combinera toutes. */
interface Source {
  id: string;
  kind: SourceTab;
  /** Libellé affiché dans la liste */
  label: string;
  text?: string;
  url?: string;
  file?: File;
}

const SOURCE_ICON: Record<SourceTab, typeof Type> = {
  text: Type,
  url: Globe,
  file: FileText,
  video: Video,
};

/** Une option de production : une vraie case, avec ce qu'elle coûte. */
function ChoixProduction({
  coche,
  onChange,
  titre,
  detail,
}: {
  coche: boolean;
  onChange: (v: boolean) => void;
  titre: string;
  detail: string;
}) {
  return (
    <label className="flex cursor-pointer items-start gap-3">
      <input
        type="checkbox"
        checked={coche}
        onChange={(e) => onChange(e.target.checked)}
        className="peer sr-only"
      />
      <span
        aria-hidden
        className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded border border-input transition-colors peer-checked:border-primary peer-checked:bg-primary peer-focus-visible:ring-2 peer-focus-visible:ring-ring peer-focus-visible:ring-offset-2"
      >
        {coche && <Check className="h-3.5 w-3.5 text-primary-foreground" />}
      </span>
      <span className="min-w-0">
        <span className="block text-sm font-medium">{titre}</span>
        <span className="block text-xs text-muted-foreground">{detail}</span>
      </span>
    </label>
  );
}

/** Une IA que le formateur peut nommer — jamais sa clé, qui reste côté serveur. */
interface IaDisponible {
  provider: string;
  label: string;
  model: string;
  defaut?: boolean;
}

type EtapeIa = "plan" | "lecons" | "qcm" | "diaporama" | "images";

const CHOIX_IA_VIDE: Record<EtapeIa, string> = { plan: "", lecons: "", qcm: "", diaporama: "", images: "" };
const CLE_CHOIX_IA = "ai-darasa-ia-par-etape";

const ETAPES_IA: { id: EtapeIa; modalite: "texte" | "image"; titre: string; detail: string }[] = [
  { id: "plan", modalite: "texte", titre: "Le plan du cours", detail: "Modules et leçons. Un modèle rapide suffit." },
  { id: "lecons", modalite: "texte", titre: "La rédaction des leçons", detail: "Le plus gros du travail : préférez le modèle qui écrit le mieux." },
  { id: "qcm", modalite: "texte", titre: "Les QCM de vos supports", detail: "Relève les questions déjà présentes dans vos documents." },
  { id: "diaporama", modalite: "texte", titre: "Les diaporamas commentés", detail: "Résume chaque leçon en quelques diapositives." },
  { id: "images", modalite: "image", titre: "Les illustrations", detail: "Couverture et images des leçons. Toujours payant chez le fournisseur." },
];

export default function BuilderPage() {
  const router = useRouter();
  const [tab, setTab] = React.useState<SourceTab>("text");
  const [text, setText] = React.useState("");
  const [url, setUrl] = React.useState("");
  const [videoUrl, setVideoUrl] = React.useState("");
  const [file, setFile] = React.useState<File | null>(null);
  const [sources, setSources] = React.useState<Source[]>([]);
  const [instructions, setInstructions] = React.useState("");
  const [media, setMedia] = React.useState<UserMedia[]>([]);
  const [generating, setGenerating] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [result, setResult] = React.useState<AIGeneratedCourse | null>(null);
  const [isDemoResult, setIsDemoResult] = React.useState(false);
  // Avancement de la génération — voir lib/progression-generation.ts.
  const [etats, setEtats] = React.useState<Etats>(etatsInitiaux);
  const [action, setAction] = React.useState("");
  const [via, setVia] = React.useState<string | null>(null);
  const [debutGeneration, setDebutGeneration] = React.useState(0);
  const [arretDemande, setArretDemande] = React.useState(false);
  // Une référence et non un état : la boucle de génération doit lire la
  // valeur DU MOMENT, pas celle du rendu où elle a démarré.
  const arretRef = React.useRef(false);
  /** Ce que la dernière génération a produit, en chiffres. */
  const [resume, setResume] = React.useState<string[]>([]);

  // ── Ce que la génération produit en plus du texte ──────────────────────
  // Tout est coché d'emblée : un cours qui sort complet se retouche plus
  // vite qu'un cours qui sort nu et qu'il faut habiller leçon par leçon.
  const [avecDiaporama, setAvecDiaporama] = React.useState(true);
  const [avecVoix, setAvecVoix] = React.useState(true);
  const [langueVoix, setLangueVoix] = React.useState<VoiceLang>("fr");
  /**
   * Langue de la formation : celle du texte, des quiz, de la voix proposée et
   * des mots que les illustrations affichent. Elle n'existait pas — tout était
   * rédigé en français, et les infographies sortaient en anglais.
   */
  const [langue, setLangue] = React.useState<LangueFormation>("fr");
  const [voixId, setVoixId] = React.useState(voixParDefaut("fr"));
  /** Ce que la dernière génération n'a pas pu produire, dit sans détour. */
  const [bilan, setBilan] = React.useState<string[]>([]);

  // ── Quelle IA pour quelle étape ────────────────────────────────────────
  // Le formateur choisit parmi SES clés ; « auto » laisse faire le classement
  // de Clés API. Le choix est retenu sur ce navigateur : on ne le refait pas à
  // chaque cours.
  const [iaDisponibles, setIaDisponibles] = React.useState<Record<"texte" | "image", IaDisponible[]>>({
    texte: [],
    image: [],
  });
  const [choixIa, setChoixIa] = React.useState<Record<EtapeIa, string>>(CHOIX_IA_VIDE);

  React.useEffect(() => {
    try {
      const garde = JSON.parse(localStorage.getItem(CLE_CHOIX_IA) ?? "{}");
      setChoixIa((c) => ({ ...c, ...garde }));
    } catch {}
    fetch("/api/ai/fournisseurs", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!d) return;
        setIaDisponibles({
          texte: Array.isArray(d.texte) ? d.texte : [],
          image: Array.isArray(d.image) ? d.image : [],
        });
      })
      .catch(() => {});
  }, []);

  const choisirIa = (etape: EtapeIa, provider: string) => {
    setChoixIa((c) => {
      const suite = { ...c, [etape]: provider };
      try {
        localStorage.setItem(CLE_CHOIX_IA, JSON.stringify(suite));
      } catch {}
      return suite;
    });
  };

  /** Le fournisseur à nommer au serveur — rien, si la clé choisie n'existe plus. */
  const iaPour = (etape: EtapeIa): string | undefined => {
    const voulu = choixIa[etape];
    const liste = iaDisponibles[etape === "images" ? "image" : "texte"];
    return voulu && liste.some((i) => i.provider === voulu) ? voulu : undefined;
  };

  const role = useRole();
  const [orgId, setOrgId] = React.useState("org-acme");
  const [orgs, setOrgs] = React.useState<Organization[]>([]);

  // Clés réellement utilisables, dans leur ordre d'essai, et à qui elles
  // appartiennent — la réponse vient du même calcul que le générateur.
  const [ordreCles, setOrdreCles] = React.useState<string[]>([]);
  const [portefeuille, setPortefeuille] = React.useState("");

  React.useEffect(() => {
    fetch("/api/admin/api-keys?scope=organization", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { generation_order?: string[]; generation_scope?: string } | null) => {
        setOrdreCles(d?.generation_order ?? []);
        setPortefeuille(d?.generation_scope ?? "");
      })
      .catch(() => {});
  }, []);

  React.useEffect(() => {
    setOrgs(loadOrgs());
    setOrgId(getActiveOrg());

    // Le Super Admin crée pour n'importe quelle organisation : la liste doit
    // être celle de la base, et non les organisations de démonstration du
    // navigateur, dont les identifiants ne correspondent à rien.
    fetch("/api/admin/super/orgs", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { orgs?: { id: string; name: string }[] } | null) => {
        const liste = d?.orgs ?? [];
        if (!liste.length) return;
        setOrgs(liste as Organization[]);
        // Une organisation active héritée d'une démo ne désigne rien : on
        // retombe sur la première réelle.
        setOrgId((actuel) => (liste.some((o) => o.id === actuel) ? actuel : liste[0].id));
      })
      .catch(() => {});
  }, []);

  // Les versions antérieures conservaient les clés API en clair dans ce
  // navigateur. Elles n'y servent plus à rien, mais y dormiraient
  // indéfiniment : on les efface au premier passage dans l'éditeur, l'écran
  // que les formateurs concernés ouvrent forcément.
  React.useEffect(() => {
    purgerClesNavigateur();
  }, []);

  // ── Gestion de la liste des sources ────────────────────────────────────
  const newSourceId = () => `src-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

  /** La saisie courante de l'onglet actif est-elle valide ? */
  const pendingIsValid =
    (tab === "text" && text.trim().length > 20) ||
    (tab === "url" && url.trim().startsWith("http")) ||
    (tab === "video" && videoUrl.trim().length > 5) ||
    (tab === "file" && !!file);

  function addSource() {
    if (!pendingIsValid) return;
    const id = newSourceId();
    if (tab === "text") {
      const words = text.trim().split(/\s+/).length;
      setSources((s) => [...s, { id, kind: "text", label: `Texte collé — ${words} mots`, text }]);
      setText("");
    } else if (tab === "url") {
      setSources((s) => [...s, { id, kind: "url", label: url.trim(), url: url.trim() }]);
      setUrl("");
    } else if (tab === "video") {
      setSources((s) => [...s, { id, kind: "video", label: videoUrl.trim(), url: videoUrl.trim() }]);
      setVideoUrl("");
    } else if (file) {
      setSources((s) => [...s, { id, kind: "file", label: file.name, file }]);
      setFile(null);
    }
  }

  function removeSource(id: string) {
    setSources((s) => s.filter((x) => x.id !== id));
  }

  // ── Avancement ─────────────────────────────────────────────────────────
  function majPhase(phase: Phase, patch: Partial<EtatPhase>) {
    setEtats((prec) => ({ ...prec, [phase]: { ...prec[phase], ...patch } }));
  }
  const commencer = (phase: Phase, total: number) =>
    majPhase(phase, { etat: "encours", fait: 0, total: Math.max(1, total), debut: Date.now() });
  const finir = (phase: Phase) =>
    setEtats((prec) => ({ ...prec, [phase]: { ...prec[phase], etat: "fini", fait: prec[phase].total } }));
  const sauter = (phase: Phase) => majPhase(phase, { etat: "saute" });
  /** Nomme l'IA qui vient de répondre : « auto » ne doit pas rester une boîte noire. */
  const dire = (info?: { label?: string; model?: string } | null) => {
    if (info?.label) setVia(info.model ? `${info.label} — ${info.model}` : info.label);
  };

  function arreter() {
    arretRef.current = true;
    setArretDemande(true);
  }

  async function generate() {
    setError(null);
    setResult(null);
    setBilan([]);
    setResume([]);
    setGenerating(true);
    setEtats(etatsInitiaux());
    setAction("Préparation…");
    setVia(null);
    setArretDemande(false);
    setDebutGeneration(Date.now());
    arretRef.current = false;

    const manques: string[] = [];
    const faits: string[] = [];
    const verifierArret = () => {
      if (arretRef.current) throw new GenerationArretee();
    };
    // Les mêmes règles de reprise pour toutes les étapes — voir
    // lib/ai-parsers/appel-generation.ts.
    const options: OptionsAppel = {
      arret: () => arretRef.current,
      surAttente: (motif, secondes) => setAction(`${motif} (${secondes} s)…`),
    };

    try {
      // L'IA ne reçoit que le manifeste (id, type, description) — jamais les
      // fichiers eux-mêmes : les URLs sont réinjectées localement après coup.
      const construireManifeste = (liste: UserMedia[]) =>
        liste.map((m) => ({
          id: m.id,
          kind: m.kind,
          label: m.label || (m.kind === "image" ? "Image" : "Vidéo"),
        }));

      // Aucune clé n'est jointe à la requête : le serveur choisit lui-même,
      // à partir de la SESSION, la clé chiffrée de l'organisation.

      // ── Étape 1 — lecture des ressources ────────────────────────────────
      // Chaque ressource est convertie en texte, puis toutes sont
      // concaténées : c'est ce qui permet de combiner PDF, pages web, vidéos
      // et texte collé dans un seul et même cours. La saisie en cours non
      // encore ajoutée est prise en compte, pour ne jamais perdre le travail
      // de quelqu'un qui oublie « Ajouter ».
      const pending: Source[] = [];
      if (pendingIsValid) {
        const id = "pending";
        if (tab === "text") pending.push({ id, kind: "text", label: "Texte collé", text });
        else if (tab === "url") pending.push({ id, kind: "url", label: url, url });
        else if (tab === "video") pending.push({ id, kind: "video", label: videoUrl, url: videoUrl });
        else if (file) pending.push({ id, kind: "file", label: file.name, file });
      }
      const allSources = [...sources, ...pending];
      if (!allSources.length) throw new Error("Ajoutez au moins une ressource.");

      commencer("ressources", allSources.length);
      const extracted: string[] = [];
      // Les illustrations trouvées DANS les documents importés. Elles
      // rejoignent les médias joints à la main : même manifeste, même
      // répartition par l'IA.
      const imagesDesDocuments: UserMedia[] = [];
      for (let i = 0; i < allSources.length; i++) {
        verifierArret();
        const src = allSources[i];
        setAction(`Lecture de « ${src.label.slice(0, 60)} »`);

        let res: Response;
        if (src.kind === "file" && src.file) {
          const form = new FormData();
          form.append("file", src.file);
          res = await fetch("/api/ai/extract-file", { method: "POST", body: form });
        } else {
          res = await fetch("/api/ai/extract-file", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ kind: src.kind, url: src.url, text: src.text }),
          });
        }
        const data = lireCorps<{ text?: string; images?: { url: string; label: string }[] }>(
          await res.text(),
          res.status
        );
        if (!res.ok || data.error || !data.text) {
          throw new Error(data.error ?? `Impossible de lire « ${src.label} »`);
        }
        extracted.push(`--- RESSOURCE ${i + 1} : ${src.label} ---\n\n${data.text}`);
        for (const img of data.images ?? []) {
          imagesDesDocuments.push({
            id: `doc-img-${imagesDesDocuments.length + 1}`,
            kind: "image",
            label: img.label,
            url: img.url,
          });
        }
        majPhase("ressources", { fait: i + 1 });
      }
      finir("ressources");

      // Ajoutées à la liste visible : le formateur voit ce qui a été trouvé
      // dans ses documents, et peut en retirer avant de relancer.
      if (imagesDesDocuments.length) {
        setMedia((prec) => [...prec, ...imagesDesDocuments]);
      }
      const tousMedias = [...media, ...imagesDesDocuments];
      const combined = extracted.join("\n\n\n");

      // ── Étape 2 — les QCM que le support contient déjà ──────────────────
      // Repérés sans IA : s'il n'y en a pas, l'étape est sautée et ne coûte
      // rien. Un échec ici n'arrête pas la génération — le cours aura les
      // questions de l'IA, et le bilan le dira.
      const banque: QcmSource[] = [];
      const zones = zonesQcm(combined);
      if (!zones.length) {
        sauter("qcm");
      } else {
        commencer("qcm", zones.length);
        const dejaVues = new Set<string>();
        let illisibles = 0;
        for (let i = 0; i < zones.length; i++) {
          setAction(`Relevé des questions de votre support — passage ${i + 1} / ${zones.length}`);
          try {
            const data = await appelerGeneration<{ qcm?: unknown }>(
              "/api/ai/qcm-source",
              { texte: zones[i], prefixe: `s${i + 1}`, provider: iaPour("qcm") },
              { ...options, essais: 2 }
            );
            banque.push(...assainirQcm(data.qcm, `s${i + 1}`, dejaVues));
          } catch (e) {
            if (e instanceof GenerationArretee) throw e;
            illisibles += 1;
          }
          majPhase("qcm", { fait: i + 1 });
        }
        finir("qcm");
        if (illisibles && !banque.length) {
          manques.push(
            "Votre support semble contenir des QCM, mais l'IA n'a pas pu les relever : les quiz du cours ont été rédigés par elle. Vous pouvez recopier les vôtres dans les blocs Quiz."
          );
        }
      }

      // ── Étape 3 — le plan ───────────────────────────────────────────────
      commencer("plan", 1);
      setAction("Construction du plan du cours…");
      const outlineData = await appelerGeneration<{
        outline?: {
          title: string;
          description: string;
          objectives: string[];
          cover_image_prompt?: string;
          modules: { title: string; lessons: { title: string; media_ids?: string[] }[] }[];
        };
        via?: { label?: string; model?: string } | null;
      }>(
        "/api/ai/course-outline",
        {
          kind: "text",
          text: combined,
          instructions,
          langue,
          media: construireManifeste(tousMedias),
          provider: iaPour("plan"),
          // Aucun `org_id` ni `api_key` : le portefeuille de clés vient de la
          // session. Le sélecteur ci-dessus ne décide que du PROPRIÉTAIRE du
          // cours.
        },
        options
      );
      if (!outlineData.outline) throw new Error("Le plan du cours n'a pas pu être construit.");
      const outline = outlineData.outline;
      dire(outlineData.via);
      finir("plan");

      // ── Étape 4 — rédaction leçon par leçon ─────────────────────────────
      // Concurrence limitée à 2 : le quota gratuit Gemini (~15 req/min)
      // rejette les rafales parallèles avec un HTTP 429.
      const jobs = outline.modules.flatMap((mod, mi) =>
        mod.lessons.map((les, li) => ({ mi, li, mod, les }))
      );
      const total = jobs.length;
      commencer("lecons", total);

      // Une leçon compte pour 1 ; quand un diaporama la suit, l'écriture en
      // vaut 0,7 et le diaporama 0,3 — la barre avance aux deux moments.
      const partTexte = avecDiaporama ? 0.7 : 1;
      let avancement = 0;
      let redigees = 0;
      const avancer = (part: number) => {
        avancement += part;
        majPhase("lecons", { fait: avancement });
      };

      const sommaire = sommaireQcm(banque);
      const lessonContents = new Array<Record<string, unknown>>(total);
      const CONCURRENCY = 2;
      let cursor = 0;

      const worker = async (): Promise<void> => {
        while (cursor < jobs.length) {
          const idx = cursor++;
          const job = jobs[idx];
          const mediaIds = job.les.media_ids ?? [];
          const sujet = `${job.les.title} ${job.mod.title} ${outline.title}`;
          setAction(`Rédaction — « ${job.les.title.slice(0, 70)} »`);

          let data: { lesson?: Record<string, unknown>; via?: { label?: string; model?: string } | null };
          try {
            data = await appelerGeneration(
              "/api/ai/course-lesson",
              {
                course_title: outline.title,
                module_title: job.mod.title,
                lesson_title: job.les.title,
                // La portion du support qui parle de CETTE leçon, choisie
                // dans le support ENTIER. Le serveur ne rendait que ses
                // quinze mille premiers signes : sur un document de cent
                // pages, le rédacteur de la dernière leçon n'en recevait
                // que l'introduction.
                source: extraitPertinent(combined, sujet, 15_000),
                // La consigne du formateur suit jusqu'au rédacteur.
                instructions,
                langue,
                provider: iaPour("lecons"),
                has_image: mediaIds.some((id) => tousMedias.find((m) => m.id === id)?.kind === "image"),
                has_video: mediaIds.some((id) => tousMedias.find((m) => m.id === id)?.kind === "video"),
                ...(sommaire.length ? { qcm_source: sommaire } : {}),
              },
              { ...options, essais: 4 }
            );
          } catch (e) {
            if (e instanceof GenerationArretee) throw e;
            throw new Error(`${e instanceof Error ? e.message : "Erreur"} — leçon « ${job.les.title} »`);
          }
          const lesson = data.lesson;
          if (!lesson) throw new Error(`Leçon vide — « ${job.les.title} »`);
          dire(data.via);
          avancer(partTexte);
          redigees += 1;

          // Diaporama commenté — demandé À PART, une fois le texte écrit :
          // il travaille sur le texte de la leçon, et son échec ne coûte
          // rien, la leçon est déjà là.
          if (avecDiaporama) {
            setAction(`Diaporama — « ${job.les.title.slice(0, 70)} » (${redigees} / ${total} leçons rédigées)`);
            try {
              const d = await appelerGeneration<{ resultat?: { diaporama?: unknown } }>(
                "/api/ai/regenerer",
                {
                  cible: "diaporama",
                  langue,
                  provider: iaPour("diaporama"),
                  cours: outline.title,
                  module: job.mod.title,
                  lecon: job.les.title,
                  matiere: String(lesson.text_content ?? "").slice(0, 6_000),
                  // Les consignes du formateur ne sont PAS jointes : elles
                  // parlent du cours (« cinq modules de trois leçons ») et
                  // égareraient un appel qui ne doit produire que des
                  // diapositives. Le ton demandé est déjà dans le texte.
                },
                { ...options, essais: 2 }
              );
              const diapos = assainirDiaporama(d.resultat?.diaporama);
              if (diapos.length >= 2) lesson.diaporama = diapos;
            } catch (e) {
              if (e instanceof GenerationArretee) throw e;
            }
            avancer(1 - partTexte);
          }

          lessonContents[idx] = lesson;
        }
      };

      await Promise.all(Array.from({ length: Math.min(CONCURRENCY, total) }, () => worker()));
      finir("lecons");

      // Les questions du support rejoignent leurs leçons — avant
      // l'assemblage, qui n'a ainsi rien de particulier à savoir d'elles.
      const qcm = repartirQcm(lessonContents, banque);
      if (qcm.reprises) {
        faits.push(
          `${qcm.reprises} question${qcm.reprises > 1 ? "s" : ""} reprise${qcm.reprises > 1 ? "s" : ""} de votre support${
            qcm.enFin ? `, dont ${qcm.enFin} réunie${qcm.enFin > 1 ? "s" : ""} en fin de cours faute de leçon correspondante` : ""
          }`
        );
        if (qcm.aVerifier) {
          manques.push(
            qcm.aVerifier > 1
              ? `${qcm.aVerifier} questions de votre support n'avaient pas de corrigé : l'IA a déduit leur bonne réponse. L'éditeur les signale — confirmez-les avant de publier.`
              : "1 question de votre support n'avait pas de corrigé : l'IA a déduit sa bonne réponse. L'éditeur la signale — confirmez-la avant de publier."
          );
        }
      }

      // Assemblage final — voir lib/ai-parsers/assembler.ts.
      // `lessonContents` est déjà dans l'ordre de lecture, celui de `jobs`.
      const course = assemblerCours(outline, lessonContents);
      const lecons = course.modules.flatMap((m) => m.lessons);
      faits.unshift(`${course.modules.length} modules, ${lecons.length} leçons rédigées`);

      // ── Étape 5 — illustrations, là où l'IA en a demandé ────────────────
      const images = await illustrer(
        course,
        (a) => {
          verifierArret();
          majPhase("images", { etat: "encours", fait: a.done, total: Math.max(1, a.total) });
          setAction(a.label);
        },
        iaPour("images"),
        langue
      );
      if (images.demandees === 0 || (images.sansCle && images.produites === 0)) sauter("images");
      else finir("images");
      if (images.produites) {
        faits.push(`${images.produites} illustration${images.produites > 1 ? "s" : ""}`);
      }
      if (images.demandees > images.produites) {
        const reste = images.demandees - images.produites;
        manques.push(
          images.sansCle
            ? `${reste} illustration${reste > 1 ? "s" : ""} non produite${reste > 1 ? "s" : ""} : aucune clé d'images n'est enregistrée. Une clé Gemini ou OpenRouter suffit. Chaque image s'ajoute ensuite d'un clic sur « Image par IA ».`
            : `${reste} illustration${reste > 1 ? "s" : ""} sur ${images.demandees} n'${reste > 1 ? "ont" : "a"} pas abouti : le bouton « Image par IA » du bloc concerné la refera.`
        );
      }

      // ── Étape 6 — les démonstrations filmées ────────────────────────────
      const videos = await trouverVideos(
        course,
        (a) => {
          verifierArret();
          majPhase("videos", { etat: "encours", fait: a.done, total: Math.max(1, a.total) });
          setAction(a.label);
        },
        langue
      );
      if (videos.demandees === 0 || (videos.sansCle && videos.trouvees === 0)) sauter("videos");
      else finir("videos");
      if (videos.trouvees) {
        faits.push(`${videos.trouvees} vidéo${videos.trouvees > 1 ? "s" : ""} de démonstration`);
      }
      if (videos.demandees > videos.trouvees) {
        const reste = videos.demandees - videos.trouvees;
        manques.push(
          videos.sansCle
            ? `${reste} démonstration${reste > 1 ? "s" : ""} vidéo à choisir vous-même : aucune clé YouTube n'est enregistrée dans Clés API. Les emplacements sont prêts dans l'éditeur, avec la recherche suggérée.`
            : `${reste} démonstration${reste > 1 ? "s" : ""} vidéo sans résultat convenable : l'emplacement reste à compléter dans l'éditeur.`
        );
      }

      if (avecDiaporama) {
        const avec = lecons.filter((l) => l.diaporama?.length).length;
        if (avec) faits.push(`${avec} diaporama${avec > 1 ? "s" : ""} commenté${avec > 1 ? "s" : ""}`);
        const sans = lecons.length - avec;
        if (sans > 0) {
          manques.push(
            `${sans} leçon${sans > 1 ? "s" : ""} sur ${lecons.length} sans diaporama : l'IA n'a pas répondu à temps. Le bouton « Créer le diaporama commenté » de l'éditeur le refera en un clic.`
          );
        }
      }

      setResume(faits);
      setBilan(manques);
      setResult(course);
      setIsDemoResult(false);
    } catch (e) {
      setError(
        e instanceof GenerationArretee
          ? "Génération arrêtée. Rien n'a été enregistré."
          : e instanceof Error
            ? e.message
            : "Erreur inattendue"
      );
    } finally {
      setGenerating(false);
      setArretDemande(false);
    }
  }

  const [opening, setOpening] = React.useState(false);

  async function openInEditor() {
    if (!result) return;
    setOpening(true);
    setError(null);
    try {
      // Les médias du formateur sont réinjectés ici (URLs réelles)
      const draft = aiCourseToEntity(result, orgId, media, {
        voix: avecVoix ? { lang: langueVoix, voice_id: voixId } : null,
        langue,
      });
      // createCourse renvoie le cours enregistré, avec son identifiant définitif
      const saved = await createCourse(draft, orgId);
      router.push(`/admin-pro/builder/${saved.id}`);
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Impossible d'enregistrer le cours."
      );
      setOpening(false);
    }
  }

  // Générable dès qu'une ressource est dans la liste, ou qu'une saisie
  // valide est en cours (l'oubli du bouton « Ajouter » ne doit rien bloquer).
  const canGenerate = sources.length > 0 || pendingIsValid;

  return (
    <PageTransition className="mx-auto max-w-4xl space-y-8">
      <div className="campus-banniere">
        <Academie sujet="livres" />
        <h1 className="flex items-center gap-3 text-3xl font-bold tracking-tight">
          <Wand2 className="h-7 w-7 text-primary" /> Course Builder IA
        </h1>
        <p className="mt-1 text-muted-foreground">
          Importez vos ressources — l&apos;IA structure un cours complet : modules,
          leçons, exercices et quiz.
        </p>
      </div>

      {/* Le Super Admin choisit pour quelle organisation il crée le cours */}
      {role === "SUPER_ADMIN" && (
        <Card className="glass border-primary/20">
          <CardContent className="flex flex-wrap items-center gap-3 p-4">
            <Badge>Super Admin</Badge>
            <span className="text-sm text-muted-foreground">Créer ce cours pour :</span>
            <select
              value={orgId}
              onChange={(e) => {
                setOrgId(e.target.value);
                setActiveOrg(e.target.value);
              }}
              className="h-9 rounded-md border border-input bg-transparent px-2 text-sm"
            >
              {orgs.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                </option>
              ))}
            </select>
          </CardContent>
        </Card>
      )}

      <Card className="glass border-0">
        <CardHeader>
          <CardTitle>1 · Sources du contenu</CardTitle>
          <CardDescription>
            Combinez autant de ressources que vous voulez — PDF, DOCX, pages web,
            vidéos et texte brut. L&apos;IA les croisera pour bâtir un seul cours.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Tabs value={tab} onValueChange={(v) => setTab(v as SourceTab)}>
            <TabsList className="flex-wrap">
              <TabsTrigger value="text"><Type className="h-4 w-4" /> Texte</TabsTrigger>
              <TabsTrigger value="url"><Globe className="h-4 w-4" /> URL web</TabsTrigger>
              <TabsTrigger value="file"><FileUp className="h-4 w-4" /> PDF / DOCX</TabsTrigger>
              <TabsTrigger value="video"><Video className="h-4 w-4" /> Vidéo</TabsTrigger>
            </TabsList>

            <TabsContent value="text">
              <Textarea
                value={text}
                onChange={(e) => setText(e.target.value)}
                rows={8}
                placeholder="Collez ici votre contenu source : notes, article, support de formation… (min. 20 caractères)"
              />
            </TabsContent>

            <TabsContent value="url" className="space-y-2">
              <Input
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://exemple.fr/article-de-reference"
              />
              <p className="text-xs text-muted-foreground">
                La page sera lue et son texte principal extrait automatiquement.
              </p>
            </TabsContent>

            <TabsContent value="file">
              <label className="flex cursor-pointer flex-col items-center gap-3 rounded-xl border-2 border-dashed p-10 text-center transition-colors hover:border-primary/50 hover:bg-primary/5">
                <FileText className="h-8 w-8 text-primary" />
                <span className="text-sm font-medium">
                  {file ? file.name : "Déposez un fichier PDF ou DOCX"}
                </span>
                <span className="text-xs text-muted-foreground">
                  Le document sera analysé et transformé en cours structuré
                </span>
                <input
                  type="file"
                  accept=".pdf,.docx"
                  className="hidden"
                  onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                />
              </label>
            </TabsContent>

            <TabsContent value="video" className="space-y-2">
              <Input
                value={videoUrl}
                onChange={(e) => setVideoUrl(e.target.value)}
                placeholder="https://www.youtube.com/watch?v=…"
              />
              <p className="text-xs text-muted-foreground">
                Le titre, la description et la transcription disponible seront analysés.
              </p>
            </TabsContent>
          </Tabs>

          {/* Ajout à la liste : c'est ce qui permet de cumuler les ressources */}
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <Button
              type="button"
              variant="outline"
              onClick={addSource}
              disabled={!pendingIsValid}
              className="gap-1.5"
            >
              <Plus className="h-4 w-4" />
              Ajouter cette ressource
            </Button>
            {pendingIsValid && (
              <span className="text-xs text-muted-foreground">
                puis changez d&apos;onglet pour en ajouter une autre
              </span>
            )}
          </div>

          {/* Liste des ressources retenues */}
          {sources.length > 0 && (
            <div className="mt-4 space-y-2">
              <p className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
                {sources.length} ressource{sources.length > 1 ? "s" : ""} à combiner
              </p>
              {sources.map((src, i) => {
                const Icon = SOURCE_ICON[src.kind];
                return (
                  <div
                    key={src.id}
                    className="flex items-center gap-3 rounded-lg border bg-secondary/30 px-3 py-2"
                  >
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-primary/10">
                      <Icon className="h-3.5 w-3.5 text-primary" />
                    </span>
                    <span className="min-w-0 flex-1 truncate text-sm" title={src.label}>
                      <span className="mr-2 text-xs text-muted-foreground">{i + 1}.</span>
                      {src.label}
                    </span>
                    <button
                      type="button"
                      onClick={() => removeSource(src.id)}
                      className="shrink-0 rounded-md p-1 text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
                      aria-label={`Retirer ${src.label}`}
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* 2 · Consignes pour guider l'IA */}
      <Card className="glass border-0">
        <CardHeader>
          <CardTitle>2 · Vos consignes pour l&apos;IA</CardTitle>
          <CardDescription>
            Dictez la structure et l&apos;angle du cours — ces instructions priment sur
            tout le reste
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <Textarea
            value={instructions}
            onChange={(e) => setInstructions(e.target.value)}
            rows={4}
            placeholder={`Exemples :\n« Je veux exactement 5 modules sur la sécurité au travail, 3 leçons par module, pour des ouvriers du BTP, ton simple et concret. »\n« Fais 4 modules progressifs, insiste sur les cas pratiques et ajoute un exercice chiffré par leçon. »`}
          />
          <div className="flex flex-wrap gap-2">
            {[
              "5 modules de 3 leçons chacun",
              "Public débutant, ton simple et concret",
              "Insiste sur les cas pratiques et exemples chiffrés",
              "Cours court : 3 modules, 2 leçons par module",
            ].map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() =>
                  setInstructions((prev) => (prev ? `${prev.trim()}. ${preset}` : preset))
                }
                className="rounded-full border px-3 py-1 text-xs text-muted-foreground transition-colors hover:border-primary/40 hover:bg-primary/5 hover:text-foreground"
              >
                + {preset}
              </button>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* 3 · Médias du formateur */}
      <Card className="glass border-0">
        <CardHeader>
          <CardTitle>3 · Vos images et vidéos (optionnel)</CardTitle>
          <CardDescription>
            Fournissez vos propres visuels : l&apos;IA les répartira dans les leçons
            adaptées plutôt que d&apos;en générer
          </CardDescription>
        </CardHeader>
        <CardContent>
          <MediaLibrary media={media} onChange={setMedia} />
        </CardContent>
      </Card>

      {/* 4 · Ce que la génération produit */}
      <Card className="glass border-0">
        <CardHeader>
          <CardTitle>4 · Ce que l&apos;IA prépare pour vous</CardTitle>
          <CardDescription>
            Le texte, les exercices et les quiz sont toujours produits. Le reste se
            choisit ici — et tout reste modifiable ensuite, bloc par bloc.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap items-center gap-2 rounded-lg border bg-secondary/30 p-3">
            <label htmlFor="langue-formation" className="text-sm font-medium">
              Langue de la formation
            </label>
            <select
              id="langue-formation"
              value={langue}
              onChange={(e) => {
                const l = e.target.value as LangueFormation;
                setLangue(l);
                // La voix suit : une leçon espagnole lue par une voix
                // française ne s'écoute pas.
                setLangueVoix(l);
                setVoixId(voixParDefaut(l));
              }}
              className="h-9 rounded-md border border-input bg-transparent px-2 text-sm"
            >
              {LANGUES_FORMATION.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.label}
                </option>
              ))}
            </select>
            <p className="w-full text-xs text-muted-foreground">
              Le texte, les quiz et les exercices sont rédigés dans cette langue, et les
              illustrations y écrivent leurs titres et leurs étiquettes.
            </p>
          </div>
          <ChoixProduction
            coche={avecDiaporama}
            onChange={setAvecDiaporama}
            titre="Un diaporama commenté par leçon"
            detail="Quatre à six diapositives qui résument la leçon, lues par la voix off : l'apprenant les regarde comme une courte vidéo avant de lire le détail. Compte un appel à l'IA de plus par leçon."
          />
          <ChoixProduction
            coche={avecVoix}
            onChange={setAvecVoix}
            titre="La voix off, déjà activée"
            detail="Chaque texte reçoit son bouton « Écouter » et le cours sa voix, sans réglage à faire. Gratuit : la voix est synthétisée à la lecture."
          />
          {(avecVoix || avecDiaporama) && (
            <div className="flex flex-wrap items-center gap-2 pl-8">
              <span className="text-xs font-medium text-muted-foreground">Voix :</span>
              <select
                aria-label="Langue de la voix"
                value={langueVoix}
                onChange={(e) => {
                  const l = e.target.value as VoiceLang;
                  setLangueVoix(l);
                  setVoixId(voixParDefaut(l));
                }}
                className="h-9 rounded-md border border-input bg-transparent px-2 text-sm"
              >
                {VOICE_LANGS.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.flag} {l.label}
                  </option>
                ))}
              </select>
              <select
                aria-label="Voix"
                value={voixId}
                onChange={(e) => setVoixId(e.target.value)}
                className="h-9 min-w-0 max-w-full rounded-md border border-input bg-transparent px-2 text-sm"
              >
                {voicesForLang(langueVoix).map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.label} — {v.gender === "F" ? "voix féminine" : "voix masculine"}, {v.accent}
                  </option>
                ))}
              </select>
            </div>
          )}
          <p className="pl-8 text-xs text-muted-foreground">
            Les illustrations et les démonstrations vidéo ne sont ajoutées que là où
            elles servent la leçon — l&apos;IA en juge, leçon par leçon.
          </p>
        </CardContent>
      </Card>

      {/* 5 · Quelle IA pour quelle étape */}
      <Card className="glass border-0">
        <CardHeader>
          <CardTitle>5 · Quelle IA pour chaque étape</CardTitle>
          <CardDescription>
            Chaque étape peut passer par une IA différente, parmi vos clés. Si celle que vous
            choisissez ne répond pas (crédits épuisés, quota atteint), la suivante prend le relais
            et l&apos;écran de progression vous dit laquelle a travaillé.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {iaDisponibles.texte.length === 0 && iaDisponibles.image.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Aucune clé n&apos;est encore enregistrée. Ajoutez-en une dans Clés API pour choisir ici.
            </p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {ETAPES_IA.filter((e) => e.id !== "diaporama" || avecDiaporama).map((etape) => {
                const liste = iaDisponibles[etape.modalite];
                const parDefaut = liste.find((i) => i.defaut) ?? liste[0];
                return (
                  <label key={etape.id} className="block space-y-1.5 rounded-lg border p-3">
                    <span className="block text-sm font-medium">{etape.titre}</span>
                    <span className="block text-xs text-muted-foreground">{etape.detail}</span>
                    <select
                      value={iaPour(etape.id) ?? ""}
                      disabled={liste.length === 0}
                      onChange={(e) => choisirIa(etape.id, e.target.value)}
                      className="h-10 w-full min-w-0 rounded-md border border-input bg-transparent px-2 text-sm disabled:opacity-60"
                    >
                      <option value="">
                        {liste.length === 0
                          ? "Aucune clé pour cette étape"
                          : `Automatique — ${parDefaut.label}`}
                      </option>
                      {liste.map((ia) => (
                        <option key={ia.provider} value={ia.provider}>
                          {ia.label} — {ia.model}
                        </option>
                      ))}
                    </select>
                  </label>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Quelle clé va servir ? La question se posait sans réponse : on
          l'affiche AVANT de lancer, plutôt qu'après un échec. */}
      {ordreCles.length > 0 && (
        <div className="rounded-lg border border-primary/30 bg-primary/5 p-3">
          <p className="text-xs font-semibold">
            Clé utilisée pour cette génération :{" "}
            <span className="text-primary">{ordreCles[0]}</span>
          </p>
          {portefeuille && (
            <p className="mt-1 text-[11px] text-muted-foreground">
              Facturée à <strong>{portefeuille}</strong>
              {role === "SUPER_ADMIN"
                ? " — le cours est attribué à l'organisation choisie ci-dessus, mais la génération reste sur vos clés."
                : " — les clés de la plateforme ne sont pas sollicitées."}
            </p>
          )}
          {ordreCles.length > 1 && (
            <p className="mt-1 text-[11px] text-muted-foreground">
              En cas d&apos;échec (quota, crédits épuisés, clé refusée), la suite est
              essayée : {ordreCles.slice(1).join(" · ")}
            </p>
          )}
        </div>
      )}
      {/* `portefeuille` n'est renseigné qu'une fois la réponse reçue : sans
          cette garde, l'avertissement clignoterait à chaque chargement. */}
      {portefeuille && ordreCles.length === 0 && (
        <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
          Aucune clé API n&apos;est enregistrée pour <strong>{portefeuille}</strong>.
          Ajoutez-en une dans <strong>Clés API</strong> avant de générer.
        </div>
      )}

      {/* Lancement */}
      <div className="flex flex-wrap items-center gap-4">
        <Button
          variant="gradient"
          size="lg"
          disabled={!canGenerate || generating}
          onClick={generate}
        >
          <Sparkles className="h-4 w-4" />
          {generating ? "Génération en cours…" : "Générer le cours avec l'IA"}
        </Button>
        {media.length > 0 && (
          <span className="text-sm text-muted-foreground">
            {media.length} média{media.length > 1 ? "s" : ""} à assembler
          </span>
        )}
        {error && <p className="text-sm text-destructive">{error}</p>}
      </div>

      {/* Avancement : pourcentage, temps restant, étape en cours */}
      <AnimatePresence>
        {generating && (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
          >
            <Card className="glass border-0">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Sparkles className="h-5 w-5 text-primary" />
                  Votre cours se construit
                </CardTitle>
              </CardHeader>
              <CardContent>
                <ProgressionGeneration
                  etats={etats}
                  debut={debutGeneration}
                  action={action}
                  via={via}
                  onArreter={arreter}
                  arretDemande={arretDemande}
                />
              </CardContent>
            </Card>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Guide de configuration pour la génération réelle */}
      <AnimatePresence>
        {isDemoResult && !generating && (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
          >
            <Card className="border-amber-500/40 bg-amber-500/5">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  ⚡ Résultat de démonstration — activez la génération réelle
                </CardTitle>
                <CardDescription>
                  Aucune clé IA n&apos;est configurée. Trois étapes (gratuit) :
                </CardDescription>
              </CardHeader>
              <CardContent>
                <ol className="list-decimal space-y-2 pl-5 text-sm">
                  <li>
                    Créez une clé API gratuite sur{" "}
                    <a
                      href="https://aistudio.google.com/apikey"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-medium text-primary underline underline-offset-2"
                    >
                      aistudio.google.com/apikey
                    </a>{" "}
                    (connexion Google, bouton « Create API key »).
                  </li>
                  <li>
                    À la racine du projet, copiez <code className="rounded bg-secondary px-1.5 py-0.5 text-xs">.env.example</code> vers{" "}
                    <code className="rounded bg-secondary px-1.5 py-0.5 text-xs">.env</code> et collez la clé :{" "}
                    <code className="rounded bg-secondary px-1.5 py-0.5 text-xs">GEMINI_API_KEY=AIza…</code>
                  </li>
                  <li>
                    Redémarrez le serveur (<code className="rounded bg-secondary px-1.5 py-0.5 text-xs">npm run dev</code>) puis relancez la génération.
                  </li>
                </ol>
              </CardContent>
            </Card>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Résultat */}
      <AnimatePresence>
        {result && !generating && (
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
          >
            {resume.length > 0 && (
              <p className="mb-3 rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3 text-sm">
                <span className="font-semibold">Le cours est prêt.</span>{" "}
                <span className="text-muted-foreground">{resume.join(" · ")}.</span>
              </p>
            )}
            {bilan.length > 0 && (
              <div className="mb-4 space-y-1.5 rounded-lg border border-amber-400/50 bg-amber-50 p-3 text-xs text-amber-900 dark:bg-amber-500/10 dark:text-amber-100">
                <p className="font-semibold">Ce qui reste à votre main :</p>
                <ul className="list-disc space-y-1 pl-4">
                  {bilan.map((ligne) => (
                    <li key={ligne}>{ligne}</li>
                  ))}
                </ul>
              </div>
            )}
            <Card className="glass border-primary/20">
              <CardContent className="pt-6">
                {/* Même composant que la fiche publique : le visiteur verra
                    exactement ce document, marque de l'organisation à la
                    place de la pastille « Cours généré ». */}
                <CourseDocument
                  course={documentDepuisGeneration(result)}
                  action={
                    <Button variant="gradient" onClick={openInEditor} disabled={opening}>
                      {opening ? "Enregistrement…" : "Ouvrir dans l'éditeur"}
                      {!opening && <ArrowRight className="h-4 w-4" />}
                    </Button>
                  }
                />
              </CardContent>
            </Card>
          </motion.div>
        )}
      </AnimatePresence>
    </PageTransition>
  );
}
