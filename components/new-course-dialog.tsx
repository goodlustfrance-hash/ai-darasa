"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { BookOpen, Layers, Loader2, Sparkles, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { createCourse } from "@/lib/course-service";
import { getActiveOrg } from "@/lib/role";
import type { Course } from "@/lib/types";

const GRADIENTS = [
  { label: "Violet", value: "from-violet-500 via-purple-500 to-cyan-400" },
  { label: "Rose", value: "from-rose-500 via-pink-500 to-orange-400" },
  { label: "Émeraude", value: "from-emerald-500 via-teal-500 to-blue-500" },
  { label: "Ambre", value: "from-amber-500 via-orange-500 to-red-400" },
  { label: "Indigo", value: "from-indigo-500 via-blue-500 to-cyan-300" },
  { label: "Fuchsia", value: "from-fuchsia-500 via-violet-500 to-indigo-400" },
];

const LEVELS = ["Débutant", "Intermédiaire", "Avancé"];

interface Props {
  open: boolean;
  onClose: () => void;
}

export function NewCourseDialog({ open, onClose }: Props) {
  const router = useRouter();
  const [title, setTitle] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [level, setLevel] = React.useState("Débutant");
  const [gradient, setGradient] = React.useState(GRADIENTS[0].value);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  // Réinitialise le formulaire à chaque ouverture
  React.useEffect(() => {
    if (open) {
      setTitle("");
      setDescription("");
      setLevel("Débutant");
      setGradient(GRADIENTS[0].value);
      setError(null);
    }
  }, [open]);

  async function handleCreate() {
    if (!title.trim()) return;
    setSaving(true);
    setError(null);
    try {
      const orgId = getActiveOrg();
      const blank: Course = {
        id: `course-${Date.now()}`,
        org_id: orgId,
        title: title.trim(),
        description: description.trim() || `Cours niveau ${level}`,
        objectives: [],
        cover_gradient: gradient,
        is_published: false,
        created_at: new Date().toISOString(),
        modules: [],
      };
      const saved = await createCourse(blank, orgId);
      onClose();
      router.push(`/admin-pro/builder/${saved.id}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Impossible de créer le cours.");
      setSaving(false);
    }
  }

  return (
    <AnimatePresence>
      {open && (
        /* Overlay agissant aussi comme conteneur de centrage */
        <motion.div
          key="overlay"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/60 p-4 backdrop-blur-sm"
        >
          {/* Dialog */}
          <motion.div
            key="dialog"
            initial={{ opacity: 0, scale: 0.95, y: 24 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 24 }}
            transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="relative my-auto w-full max-w-2xl"
          >
            <div className="rounded-2xl border bg-card p-6 shadow-2xl shadow-black/40">
              {/* En-tête */}
              <div className="mb-6 flex items-center justify-between">
                <h2 className="text-xl font-bold tracking-tight">Nouvelle formation</h2>
                <button
                  onClick={onClose}
                  className="rounded-lg p-1.5 text-muted-foreground hover:bg-secondary hover:text-foreground"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="grid gap-6 md:grid-cols-2">
                {/* Colonne formulaire */}
                <div className="space-y-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="nc-title">Titre *</Label>
                    <Input
                      id="nc-title"
                      placeholder="Introduction au Marketing Digital"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      autoFocus
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="nc-desc">Description</Label>
                    <Textarea
                      id="nc-desc"
                      placeholder="Décrivez en quelques lignes le contenu et les objectifs de cette formation…"
                      rows={3}
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label>Niveau</Label>
                    <div className="flex gap-2">
                      {LEVELS.map((l) => (
                        <button
                          key={l}
                          type="button"
                          onClick={() => setLevel(l)}
                          className={`flex-1 rounded-lg border py-1.5 text-xs font-medium transition-all ${
                            level === l
                              ? "border-primary/50 bg-primary/10 text-primary"
                              : "hover:border-primary/30 hover:bg-primary/5"
                          }`}
                        >
                          {l}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label>Couleur de couverture</Label>
                    <div className="grid grid-cols-3 gap-2">
                      {GRADIENTS.map((g) => (
                        <button
                          key={g.value}
                          type="button"
                          onClick={() => setGradient(g.value)}
                          className={`h-10 rounded-lg bg-gradient-to-br transition-all ${g.value} ${
                            gradient === g.value
                              ? "ring-2 ring-primary ring-offset-2 ring-offset-card"
                              : "opacity-70 hover:opacity-100"
                          }`}
                          title={g.label}
                        />
                      ))}
                    </div>
                  </div>
                </div>

                {/* Colonne aperçu de la fiche */}
                <div className="space-y-2">
                  <Label className="text-xs text-muted-foreground">Aperçu de la fiche</Label>
                  <div className="overflow-hidden rounded-xl border bg-background shadow">
                    {/* Couverture */}
                    <div
                      className={`relative h-36 bg-gradient-to-br ${gradient}`}
                    >
                      <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-transparent" />
                      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(255,255,255,0.15),transparent_60%)]" />
                      {!title.trim() && (
                        <div className="absolute inset-0 flex items-center justify-center">
                          <span className="text-xs text-white/50">Saisissez un titre</span>
                        </div>
                      )}
                    </div>
                    {/* Infos */}
                    <div className="space-y-2 p-4">
                      <h3 className="line-clamp-2 font-semibold leading-snug">
                        {title || <span className="text-muted-foreground">Titre du cours</span>}
                      </h3>
                      <p className="line-clamp-2 text-xs text-muted-foreground">
                        {description || `Cours niveau ${level}`}
                      </p>
                      <div className="flex items-center gap-4 text-xs text-muted-foreground">
                        <span className="inline-flex items-center gap-1">
                          <Layers className="h-3 w-3" /> 0 module
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <BookOpen className="h-3 w-3" /> 0 leçon
                        </span>
                      </div>
                      <div className="pt-1">
                        <span className="rounded-full border border-dashed px-2 py-0.5 text-[10px] text-muted-foreground">
                          Brouillon · {level}
                        </span>
                      </div>
                    </div>
                  </div>
                  <p className="text-[11px] text-muted-foreground">
                    Vous pourrez ajouter du contenu, des modules et des leçons dans l&apos;éditeur.
                  </p>
                </div>
              </div>

              {error && (
                <p className="mt-4 text-sm text-destructive">{error}</p>
              )}

              {/* Actions */}
              <div className="mt-6 flex justify-end gap-3">
                <Button variant="outline" onClick={onClose} disabled={saving}>
                  Annuler
                </Button>
                <Button
                  variant="gradient"
                  disabled={!title.trim() || saving}
                  onClick={handleCreate}
                >
                  {saving ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" /> Création…
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-4 w-4" /> Créer la formation
                    </>
                  )}
                </Button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
