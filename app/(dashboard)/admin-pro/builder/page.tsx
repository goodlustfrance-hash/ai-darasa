"use client";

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
import { PageTransition, ShimmerBlock } from "@/components/animations";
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
import { VOICE_LANGS, voicesForLang, voixParDefaut, type VoiceLang } from "@/lib/voices";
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
  const [progress, setProgress] = React.useState<{ done: number; total: number; label: string } | null>(null);

  // ── Ce que la génération produit en plus du texte ──────────────────────
  // Tout est coché d'emblée : un cours qui sort complet se retouche plus
  // vite qu'un cours qui sort nu et qu'il faut habiller leçon par leçon.
  const [avecDiaporama, setAvecDiaporama] = React.useState(true);
  const [avecVoix, setAvecVoix] = React.useState(true);
  const [langueVoix, setLangueVoix] = React.useState<VoiceLang>("fr");
  const [voixId, setVoixId] = React.useState(voixParDefaut("fr"));
  /** Ce que la dernière génération n'a pas pu produire, dit sans détour. */
  const [bilan, setBilan] = React.useState<string[]>([]);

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

  /**
   * Lit une réponse d'API sans supposer qu'elle est du JSON.
   *
   * Quand une fonction serverless dépasse sa durée maximale, Vercel renvoie
   * une page HTML d'erreur : `res.json()` échouait alors sur
   * « Unexpected token 'A' », message qui ne disait rien de ce qui s'était
   * réellement passé.
   */
  async function lireReponse<T>(res: Response): Promise<T & { error?: string }> {
    const brut = await res.text();
    try {
      return JSON.parse(brut) as T & { error?: string };
    } catch {
      const delaiDepasse = res.status === 504 || /timeout|FUNCTION_INVOCATION/i.test(brut);
      return {
        error: delaiDepasse
          ? "Le fournisseur a mis trop de temps à répondre (limite de 60 s). Essayez un modèle plus rapide — mistral-small-latest, gemini-flash-latest — ou réduisez le nombre de leçons demandées."
          : `Réponse inattendue du serveur (HTTP ${res.status}). ${brut.slice(0, 120)}`,
      } as T & { error?: string };
    }
  }

  async function generate() {
    setError(null);
    setResult(null);
    setBilan([]);
    setGenerating(true);
    setProgress(null);
    const manques: string[] = [];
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
      // à partir de la SESSION, la clé chiffrée de l'organisation. Les clés
      // transitaient auparavant depuis le localStorage du navigateur — en
      // clair, à chaque appel, et prioritaires sur toutes les autres.

      // Un cours complet en un seul appel Gemini prend ~50 s : au-delà de
      // toutes les limites Vercel. La génération est donc découpée en appels
      // courts — squelette (~9 s) puis une leçon à la fois (~15 s).

      // Étape 0 — chaque ressource est convertie en texte, puis toutes sont
      // concaténées : c'est ce qui permet de combiner PDF, pages web, vidéos
      // et texte collé dans un seul et même cours.
      // La saisie en cours non encore ajoutée est prise en compte, pour ne
      // jamais perdre le travail de quelqu'un qui oublie « Ajouter ».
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

      const extracted: string[] = [];
      // Les illustrations trouvées DANS les documents importés. Elles
      // rejoignent les médias joints à la main : même manifeste, même
      // répartition par l'IA. Jusqu'ici elles restaient dans le fichier, et
      // le cours se retrouvait illustré d'infographies inventées pendant que
      // les schémas du formateur dormaient dans son PDF.
      const imagesDesDocuments: UserMedia[] = [];
      for (let i = 0; i < allSources.length; i++) {
        const src = allSources[i];
        setProgress({
          done: i,
          total: allSources.length,
          label: `Lecture des ressources — ${i + 1} / ${allSources.length} : ${src.label.slice(0, 60)}`,
        });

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
        const data = await lireReponse<{
          text?: string;
          images?: { url: string; label: string }[];
        }>(res);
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
      }

      // Ajoutées à la liste visible : le formateur voit ce qui a été trouvé
      // dans ses documents, et peut en retirer avant de relancer.
      if (imagesDesDocuments.length) {
        setMedia((prec) => [...prec, ...imagesDesDocuments]);
      }
      const tousMedias = [...media, ...imagesDesDocuments];

      const combined = extracted.join("\n\n\n");
      const sourcePayload: Record<string, string> = { kind: "text", text: combined };

      // Étape 1 — squelette du cours
      setProgress({ done: 0, total: 1, label: "Construction du plan de cours…" });
      const outlineRes = await fetch("/api/ai/course-outline", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...sourcePayload,
          instructions,
          media: construireManifeste(tousMedias),
          // Aucun `org_id` ni `api_key` : le portefeuille de clés vient de la
          // session. Le sélecteur ci-dessus ne décide que du PROPRIÉTAIRE du
          // cours.
        }),
      });
      const outlineData = await lireReponse<{
        outline?: {
          title: string;
          description: string;
          objectives: string[];
          cover_image_prompt?: string;
          modules: { title: string; lessons: { title: string; media_ids?: string[] }[] }[];
        };
        source?: string;
      }>(outlineRes);
      if (!outlineRes.ok || outlineData.error || !outlineData.outline) {
        throw new Error(outlineData.error ?? `Erreur ${outlineRes.status}`);
      }
      const outline = outlineData.outline;
      const source = outlineData.source ?? "";

      // Étape 2 — rédaction leçon par leçon.
      // Concurrence limitée à 2 : le quota gratuit Gemini (~15 req/min)
      // rejette les rafales parallèles avec un HTTP 429.
      const jobs = outline.modules.flatMap((mod, mi) =>
        mod.lessons.map((les, li) => ({ mi, li, mod, les }))
      );
      const total = jobs.length;
      let completed = 0;
      setProgress({ done: 0, total, label: `0 / ${total} leçons rédigées` });

      const lessonContents = new Array<Record<string, unknown>>(total);
      const CONCURRENCY = 2;
      let cursor = 0;

      const worker = async (): Promise<void> => {
        while (cursor < jobs.length) {
          const idx = cursor++;
          const job = jobs[idx];
          const mediaIds = job.les.media_ids ?? [];

          // Le quota gratuit Gemini se compte par minute : on patiente ici,
          // dans le navigateur, plutôt que dans la fonction serverless qui
          // serait tuée par sa propre limite de durée.
          let lesson: Record<string, unknown> | null = null;
          let lastError = "";
          for (let attempt = 0; attempt < 4 && !lesson; attempt++) {
            const res = await fetch("/api/ai/course-lesson", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                course_title: outline.title,
                module_title: job.mod.title,
                lesson_title: job.les.title,
                source,
                // La consigne du formateur suit jusqu'au rédacteur. Elle ne
                // partait qu'avec le plan, qui ne produit que des titres :
                // tout le texte était donc écrit sans elle.
                instructions,
                has_image: mediaIds.some((id) => tousMedias.find((m) => m.id === id)?.kind === "image"),
                has_video: mediaIds.some((id) => tousMedias.find((m) => m.id === id)?.kind === "video"),
              }),
            });
            const data = await lireReponse<{ lesson?: Record<string, unknown> }>(res);

            if (res.ok && data.lesson) {
              lesson = data.lesson;
              break;
            }

            lastError = data.error ?? `Erreur ${res.status}`;
            const isQuota = /quota|429|patientez/i.test(lastError);
            // Un dépassement de délai n'est pas une fatalité : le même appel
            // repasse souvent du premier coup. Il ne coûtait qu'un abandon.
            const isDelai = /n'a pas répondu|trop de temps|timeout|504/i.test(lastError);
            if ((!isQuota && !isDelai) || attempt === 3) break;

            const wait = isDelai ? 5 : 20 * (attempt + 1); // délai : reprise rapide
            setProgress({
              done: completed,
              total,
              label: isDelai
                ? `Le fournisseur a été trop lent — nouvel essai dans ${wait} s (${completed} / ${total} leçons)`
                : `Quota atteint — reprise dans ${wait} s (${completed} / ${total} leçons)`,
            });
            await new Promise((r) => setTimeout(r, wait * 1000));
          }

          if (!lesson) {
            throw new Error(`${lastError} — leçon « ${job.les.title} »`);
          }

          // Diaporama commenté — demandé À PART, une fois le texte écrit.
          //
          // Le loger dans l'appel de rédaction aurait allongé la réponse la
          // plus lente de toute la génération, celle qui frôle déjà la
          // limite de 60 s sur les gros modèles. Séparé, il travaille sur le
          // texte de la leçon plutôt que sur le support entier, et son échec
          // ne coûte rien : la leçon est déjà là.
          if (avecDiaporama) {
            setProgress({
              done: completed,
              total,
              label: `${completed} / ${total} leçons rédigées — diaporama de « ${job.les.title.slice(0, 50)} »`,
            });
            for (let essai = 0; essai < 2 && !lesson.diaporama; essai++) {
              try {
                const res = await fetch("/api/ai/regenerer", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    cible: "diaporama",
                    cours: outline.title,
                    module: job.mod.title,
                    lecon: job.les.title,
                    matiere: String(lesson.text_content ?? "").slice(0, 6_000),
                    // Les consignes du formateur ne sont PAS jointes : elles
                    // parlent du cours (« cinq modules de trois leçons ») et,
                    // présentées ici comme prioritaires, elles égareraient un
                    // appel qui ne doit produire que des diapositives. Le ton
                    // demandé est déjà dans le texte de la leçon.
                  }),
                });
                const data = await lireReponse<{ resultat?: { diaporama?: unknown } }>(res);
                const diapos = assainirDiaporama(data.resultat?.diaporama);
                if (res.ok && diapos.length >= 2) {
                  lesson.diaporama = diapos;
                  break;
                }
                // Quota à la minute : une seule attente, puis on renonce.
                if (!/quota|429|patientez/i.test(data.error ?? "") || essai === 1) break;
                await new Promise((r) => setTimeout(r, 20_000));
              } catch {
                break;
              }
            }
          }

          lessonContents[idx] = lesson;
          completed += 1;
          setProgress({ done: completed, total, label: `${completed} / ${total} leçons rédigées` });
        }
      };

      await Promise.all(Array.from({ length: Math.min(CONCURRENCY, total) }, () => worker()));

      // Assemblage final — voir lib/ai-parsers/assembler.ts : la recopie
      // champ par champ qui vivait ici oubliait les citations, les
      // accordéons et les chiffres-clés, que la route produisait pourtant.
      // `lessonContents` est déjà dans l'ordre de lecture, celui de `jobs`.
      const course = assemblerCours(outline, lessonContents);

      // Étape 3 — illustrations réelles, uniquement là où l'IA en a demandé.
      const images = await illustrer(course, setProgress);
      if (images.demandees > images.produites) {
        const reste = images.demandees - images.produites;
        manques.push(
          images.sansCle
            ? `${reste} illustration${reste > 1 ? "s" : ""} non produite${reste > 1 ? "s" : ""} : aucune clé d'images n'est enregistrée. Une clé Gemini suffit — la même que pour le texte — ou Replicate, OpenAI, Stability. Chaque image s'ajoute ensuite d'un clic sur « Image par IA ».`
            : `${reste} illustration${reste > 1 ? "s" : ""} sur ${images.demandees} n'${reste > 1 ? "ont" : "a"} pas abouti : le bouton « Image par IA » du bloc concerné la refera.`
        );
      }

      // Étape 4 — les démonstrations filmées : chaque requête suggérée par
      // le rédacteur est résolue en une vraie vidéo, ou laissée à compléter.
      const videos = await trouverVideos(course, setProgress);
      if (videos.demandees > videos.trouvees) {
        const reste = videos.demandees - videos.trouvees;
        manques.push(
          videos.sansCle
            ? `${reste} démonstration${reste > 1 ? "s" : ""} vidéo à choisir vous-même : aucune clé YouTube n'est enregistrée dans Clés API. Les emplacements sont prêts dans l'éditeur, avec la recherche suggérée.`
            : `${reste} démonstration${reste > 1 ? "s" : ""} vidéo sans résultat convenable : l'emplacement reste à compléter dans l'éditeur.`
        );
      }

      if (avecDiaporama) {
        const lecons = course.modules.flatMap((m) => m.lessons);
        const sans = lecons.filter((l) => !l.diaporama?.length).length;
        if (sans > 0) {
          manques.push(
            `${sans} leçon${sans > 1 ? "s" : ""} sur ${lecons.length} sans diaporama : l'IA n'a pas répondu à temps. Le bouton « Créer le diaporama commenté » de l'éditeur le refera en un clic.`
          );
        }
      }
      setBilan(manques);

      setResult(course);
      setIsDemoResult(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erreur inattendue");
    } finally {
      setProgress(null);
      setGenerating(false);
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
      <div>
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

      {/* Shimmer pendant la génération */}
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
                  <Sparkles className="h-5 w-5 animate-pulse text-primary" />
                  L&apos;IA structure votre cours…
                </CardTitle>
                <CardDescription>
                  {progress?.label ?? "Analyse du contenu…"}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {progress && progress.total > 1 && (
                  <div className="space-y-1.5 pb-2">
                    <div className="h-2 w-full overflow-hidden rounded-full bg-secondary">
                      <motion.div
                        className="h-full rounded-full bg-primary"
                        initial={{ width: 0 }}
                        animate={{ width: `${(progress.done / progress.total) * 100}%` }}
                        transition={{ duration: 0.4, ease: "easeOut" }}
                      />
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Chaque leçon est rédigée séparément pour un contenu plus riche —
                      comptez environ 15 secondes par leçon.
                    </p>
                  </div>
                )}
                <ShimmerBlock className="h-8 w-2/3" />
                <ShimmerBlock className="h-4 w-full" />
                <ShimmerBlock className="h-4 w-5/6" />
                <div className="grid gap-3 pt-2 sm:grid-cols-3">
                  <ShimmerBlock className="h-24" />
                  <ShimmerBlock className="h-24" />
                  <ShimmerBlock className="h-24" />
                </div>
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
            {bilan.length > 0 && (
              <div className="mb-4 space-y-1.5 rounded-lg border border-amber-400/50 bg-amber-50 p-3 text-xs text-amber-900 dark:bg-amber-500/10 dark:text-amber-100">
                <p className="font-semibold">Le cours est prêt. Ce qui reste à votre main :</p>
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
