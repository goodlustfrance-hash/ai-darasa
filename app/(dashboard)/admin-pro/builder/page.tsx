"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRight,
  FileText,
  FileUp,
  Globe,
  Sparkles,
  Type,
  Video,
  Wand2,
} from "lucide-react";
import { PageTransition, ShimmerBlock } from "@/components/animations";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { MediaLibrary } from "@/components/builder/media-library";
import { effectiveKeys } from "@/lib/api-keys-store";
import { getActiveOrg, setActiveOrg, useRole } from "@/lib/role";
import { loadOrgs } from "@/lib/org-store";
import { aiCourseToEntity } from "@/lib/course-store";
import { createCourse } from "@/lib/course-service";
import type { AIGeneratedCourse, Organization, UserMedia } from "@/lib/types";

type SourceTab = "text" | "url" | "file" | "video";

export default function BuilderPage() {
  const router = useRouter();
  const [tab, setTab] = React.useState<SourceTab>("text");
  const [text, setText] = React.useState("");
  const [url, setUrl] = React.useState("");
  const [videoUrl, setVideoUrl] = React.useState("");
  const [file, setFile] = React.useState<File | null>(null);
  const [instructions, setInstructions] = React.useState("");
  const [media, setMedia] = React.useState<UserMedia[]>([]);
  const [generating, setGenerating] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [result, setResult] = React.useState<AIGeneratedCourse | null>(null);
  const [isDemoResult, setIsDemoResult] = React.useState(false);

  const role = useRole();
  const [orgId, setOrgId] = React.useState("org-acme");
  const [orgs, setOrgs] = React.useState<Organization[]>([]);

  React.useEffect(() => {
    setOrgs(loadOrgs());
    setOrgId(getActiveOrg());
  }, []);

  async function generate() {
    setError(null);
    setResult(null);
    setGenerating(true);
    try {
      // L'IA ne reçoit que le manifeste (id, type, description) — jamais les
      // fichiers eux-mêmes : les URLs sont réinjectées localement après coup.
      const mediaManifest = media.map((m) => ({
        id: m.id,
        kind: m.kind,
        label: m.label || (m.kind === "image" ? "Image" : "Vidéo"),
      }));

      // Clés apportées par l'organisation ou la plateforme
      const keys = effectiveKeys(orgId);

      if (tab === "file" && file) {
        // Upload fichier → Node.js → réponse JSON simple
        const form = new FormData();
        form.append("file", file);
        form.append("instructions", instructions);
        form.append("media", JSON.stringify(mediaManifest));
        if (keys.gemini) form.append("api_key", keys.gemini);
        if (keys.gemini_model) form.append("model", keys.gemini_model);
        const res = await fetch("/api/ai/generate-course", { method: "POST", body: form });
        if (!res.ok) {
          const err = await res.json().catch(() => ({ error: `Erreur ${res.status}` }));
          throw new Error(err.error ?? `Erreur ${res.status}`);
        }
        const data = await res.json() as { course: AIGeneratedCourse; demo: boolean; error?: string };
        if (data.error) throw new Error(data.error);
        setResult(data.course);
        setIsDemoResult(Boolean(data.demo));
      } else {
        // Texte / URL / Vidéo → Edge → réponse SSE (heartbeats toutes les 3 s, pas de timeout CDN)
        const payload = {
          ...(tab === "text"
            ? { kind: "text", text }
            : tab === "url"
              ? { kind: "url", url }
              : { kind: "video", url: videoUrl }),
          instructions,
          media: mediaManifest,
          api_key: keys.gemini,
          model: keys.gemini_model,
        };
        const res = await fetch("/api/ai/generate-course-fast", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        if (!res.ok) {
          const err = await res.json().catch(() => ({ error: `Erreur ${res.status}` }));
          throw new Error(err.error ?? `Erreur ${res.status}`);
        }
        // Lecture du stream SSE
        const reader = res.body!.getReader();
        const dec = new TextDecoder();
        let buf = "";
        let settled = false;
        while (!settled) {
          const { value, done } = await reader.read();
          if (done) break;
          buf += dec.decode(value, { stream: true });
          const lines = buf.split("\n");
          buf = lines.pop() ?? "";
          for (const line of lines) {
            if (!line.startsWith("data: ")) continue;
            const evt = JSON.parse(line.slice(6)) as {
              status?: string;
              done?: boolean;
              course?: AIGeneratedCourse;
              demo?: boolean;
              error?: string;
            };
            if (evt.done) {
              if (evt.error) throw new Error(evt.error);
              setResult(evt.course!);
              setIsDemoResult(Boolean(evt.demo));
              settled = true;
              break;
            }
          }
        }
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erreur inattendue");
    } finally {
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
      const draft = aiCourseToEntity(result, orgId, media);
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

  const canGenerate =
    (tab === "text" && text.trim().length > 20) ||
    (tab === "url" && url.trim().startsWith("http")) ||
    (tab === "video" && videoUrl.trim().length > 5) ||
    (tab === "file" && !!file);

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
          <CardTitle>1 · Source du contenu</CardTitle>
          <CardDescription>PDF, DOCX, page web, vidéo ou texte brut</CardDescription>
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
                  Analyse du contenu, découpage en modules, rédaction des leçons et quiz
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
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
            <Card className="glass border-primary/20">
              <CardHeader>
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <Badge className="mb-2">Cours généré ✨</Badge>
                    <CardTitle className="text-2xl">{result.title}</CardTitle>
                    <CardDescription className="mt-2">{result.description}</CardDescription>
                  </div>
                  <Button variant="gradient" onClick={openInEditor} disabled={opening}>
                    {opening ? "Enregistrement…" : "Ouvrir dans l'éditeur"}
                    {!opening && <ArrowRight className="h-4 w-4" />}
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="space-y-6">
                <div>
                  <h3 className="mb-2 text-sm font-semibold uppercase tracking-wider text-muted-foreground">
                    Objectifs pédagogiques
                  </h3>
                  <ul className="grid gap-1.5 sm:grid-cols-2">
                    {result.objectives.map((obj) => (
                      <li key={obj} className="flex items-start gap-2 text-sm">
                        <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />
                        {obj}
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="space-y-3">
                  <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
                    {result.modules.length} modules ·{" "}
                    {result.modules.reduce((a, m) => a + m.lessons.length, 0)} leçons
                  </h3>
                  {result.modules.map((mod, mi) => (
                    <div key={mi} className="rounded-lg border p-4">
                      <p className="font-semibold">
                        Module {mi + 1} — {mod.title}
                      </p>
                      <ul className="mt-2 space-y-1">
                        {mod.lessons.map((lesson, li) => (
                          <li key={li} className="flex items-center gap-2 text-sm text-muted-foreground">
                            <span className="text-xs text-primary">{mi + 1}.{li + 1}</span>
                            {lesson.title}
                            {lesson.quiz?.length ? (
                              <Badge variant="secondary" className="ml-auto text-[10px]">
                                {lesson.quiz.length} quiz
                              </Badge>
                            ) : null}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </motion.div>
        )}
      </AnimatePresence>
    </PageTransition>
  );
}
