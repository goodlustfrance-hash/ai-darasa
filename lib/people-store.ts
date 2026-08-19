"use client";

import { demoCourses } from "./demo-data";
import { loadProgress } from "./course-store";
import type { UserRole } from "./types";

// ============================================================
// Comptes et progressions (mode démo, persistés en localStorage).
// En production → tables `users` + `enrollments` de Neon (lib/db/schema.ts).
// ============================================================

export interface LearnerEnrollment {
  id?: string;           // UUID enrollment (DB mode uniquement)
  course_id: string;
  progress: number;      // 0 → 100
  completed: boolean;
  /** ISO — `null` tant que l'étudiant n'a pas ouvert le cours */
  last_active: string | null;
  quiz_score: number | null;
  /** Nombre de réponses justes et de questions posées, tous quiz confondus. */
  quiz_correct?: number | null;
  quiz_total?: number | null;
  status?: string;       // "PENDING" | "APPROVED" | "REJECTED" (DB mode)
}

export interface PersonStatus {
  account: string;       // "PENDING" | "ACTIVE" | "SUSPENDED"
}

export interface Person {
  id: string;
  org_id: string | null;
  /** Nom de l'organisation, fourni par le serveur (jointure) */
  org_name?: string | null;
  /**
   * Compte rattaché à un AUTRE organisme, mais inscrit à nos formations.
   *
   * Sans cette mention, un nom inconnu apparaît dans la liste du formateur
   * sans que rien n'explique d'où il sort.
   */
  externe?: boolean;
  /** Dernière connexion réelle — `null` si le compte ne s'est jamais connecté */
  last_login_at?: string | null;
  role: UserRole;
  name: string;
  email: string;
  created_at: string;
  enrollments: LearnerEnrollment[];
  account_status?: string; // "PENDING" | "ACTIVE" | "SUSPENDED" (DB mode)
}

const STORAGE_KEY = "ai-darasa-people";
const DELETED_KEY = "ai-darasa-people-deleted";

function daysAgo(n: number): string {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return d.toISOString();
}

/** Jeu de comptes de démonstration réparti sur les organisations. */
const SEED: Person[] = [
  {
    id: "u-super",
    org_id: null,
    role: "SUPER_ADMIN",
    name: "Awa Diallo",
    email: "owner@aidarasa.com",
    created_at: daysAgo(210),
    enrollments: [],
  },
  {
    id: "u-pro",
    org_id: "org-acme",
    role: "PRO_ADMIN",
    name: "Karim Benali",
    email: "admin@acme-formation.fr",
    created_at: daysAgo(160),
    enrollments: [],
  },
  {
    id: "u-pro-2",
    org_id: "org-novatech",
    role: "PRO_ADMIN",
    name: "Léa Fontaine",
    email: "admin@novatech.io",
    created_at: daysAgo(80),
    enrollments: [],
  },
  {
    id: "u-student",
    org_id: "org-acme",
    role: "STUDENT",
    name: "Sam Lefèvre",
    email: "sam@exemple.fr",
    created_at: daysAgo(45),
    enrollments: [
      { course_id: "course-ia-gen", progress: 50, completed: false, last_active: daysAgo(1), quiz_score: 78 },
      { course_id: "course-nocode", progress: 100, completed: true, last_active: daysAgo(6), quiz_score: 92 },
    ],
  },
  {
    id: "u-s2",
    org_id: "org-acme",
    role: "STUDENT",
    name: "Nadia Cherif",
    email: "nadia.cherif@acme-formation.fr",
    created_at: daysAgo(38),
    enrollments: [
      { course_id: "course-ia-gen", progress: 100, completed: true, last_active: daysAgo(2), quiz_score: 95 },
      { course_id: "course-nocode", progress: 65, completed: false, last_active: daysAgo(2), quiz_score: 81 },
    ],
  },
  {
    id: "u-s3",
    org_id: "org-acme",
    role: "STUDENT",
    name: "Thomas Roux",
    email: "thomas.roux@acme-formation.fr",
    created_at: daysAgo(31),
    enrollments: [
      { course_id: "course-ia-gen", progress: 25, completed: false, last_active: daysAgo(9), quiz_score: 60 },
    ],
  },
  {
    id: "u-s4",
    org_id: "org-acme",
    role: "STUDENT",
    name: "Inès Moreau",
    email: "ines.moreau@acme-formation.fr",
    created_at: daysAgo(24),
    enrollments: [
      { course_id: "course-nocode", progress: 100, completed: true, last_active: daysAgo(3), quiz_score: 88 },
      { course_id: "course-ia-gen", progress: 75, completed: false, last_active: daysAgo(1), quiz_score: 84 },
    ],
  },
  {
    id: "u-s5",
    org_id: "org-acme",
    role: "STUDENT",
    name: "Yanis Berger",
    email: "yanis.berger@acme-formation.fr",
    created_at: daysAgo(18),
    enrollments: [
      { course_id: "course-ia-gen", progress: 10, completed: false, last_active: daysAgo(14), quiz_score: null },
    ],
  },
  {
    id: "u-s6",
    org_id: "org-novatech",
    role: "STUDENT",
    name: "Camille Dubois",
    email: "camille.dubois@novatech.io",
    created_at: daysAgo(29),
    enrollments: [
      { course_id: "course-cyber", progress: 100, completed: true, last_active: daysAgo(4), quiz_score: 97 },
    ],
  },
  {
    id: "u-s7",
    org_id: "org-novatech",
    role: "STUDENT",
    name: "Hugo Martin",
    email: "hugo.martin@novatech.io",
    created_at: daysAgo(20),
    enrollments: [
      { course_id: "course-cyber", progress: 40, completed: false, last_active: daysAgo(5), quiz_score: 70 },
    ],
  },
  {
    id: "u-s8",
    org_id: "org-novatech",
    role: "STUDENT",
    name: "Sofia Lambert",
    email: "sofia.lambert@novatech.io",
    created_at: daysAgo(12),
    enrollments: [
      { course_id: "course-cyber", progress: 85, completed: false, last_active: daysAgo(1), quiz_score: 90 },
    ],
  },
  {
    id: "u-s9",
    org_id: "org-darasa",
    role: "STUDENT",
    name: "Marc Petit",
    email: "marc.petit@aidarasa.com",
    created_at: daysAgo(7),
    enrollments: [],
  },
];

export function loadPeople(): Person[] {
  if (typeof window === "undefined") return SEED;
  try {
    const saved: Person[] = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]");
    const deleted: string[] = JSON.parse(localStorage.getItem(DELETED_KEY) ?? "[]");
    const savedIds = new Set(saved.map((p) => p.id));
    const merged = [
      ...saved,
      ...SEED.filter((p) => !savedIds.has(p.id) && !deleted.includes(p.id)),
    ];
    // La progression réelle du navigateur prime pour le compte de démo
    const localProgress = loadProgress();
    return merged.map((p) => {
      if (p.id !== "u-student") return p;
      const enrollments = p.enrollments.map((e) => {
        const done = localProgress[e.course_id]?.completedLessonIds.length;
        if (done == null) return e;
        const course = demoCourses.find((c) => c.id === e.course_id);
        const total = course
          ? course.modules.reduce((a, m) => a + m.lessons.length, 0)
          : 0;
        if (!total) return e;
        const progress = Math.min(100, Math.round((done / total) * 100));
        return { ...e, progress, completed: progress >= 100 };
      });
      return { ...p, enrollments };
    });
  } catch {
    return SEED;
  }
}

export function savePerson(person: Person) {
  if (typeof window === "undefined") return;
  try {
    const saved: Person[] = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]");
    const idx = saved.findIndex((p) => p.id === person.id);
    if (idx >= 0) saved[idx] = person;
    else saved.unshift(person);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(saved));
  } catch {}
}

export function deletePerson(id: string) {
  if (typeof window === "undefined") return;
  try {
    const saved: Person[] = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]");
    localStorage.setItem(STORAGE_KEY, JSON.stringify(saved.filter((p) => p.id !== id)));
    const deleted: string[] = JSON.parse(localStorage.getItem(DELETED_KEY) ?? "[]");
    if (!deleted.includes(id)) deleted.push(id);
    localStorage.setItem(DELETED_KEY, JSON.stringify(deleted));
  } catch {}
}

export function newPerson(orgId: string | null): Person {
  return {
    id: `u-${Date.now()}`,
    org_id: orgId,
    role: "STUDENT",
    name: "",
    email: "",
    created_at: new Date().toISOString(),
    enrollments: [],
  };
}

// ---------- Agrégats ----------

export function averageProgress(person: Person): number {
  if (person.enrollments.length === 0) return 0;
  const sum = person.enrollments.reduce((a, e) => a + e.progress, 0);
  return Math.round(sum / person.enrollments.length);
}

/**
 * Le compte s'est-il manifesté récemment ?
 *
 * La dernière connexion compte autant que l'activité dans un cours. Le
 * calcul portait auparavant sur `last_active`, que le serveur remplissait
 * avec la date de création faute de mieux : un compte jamais ouvert était
 * donc affiché « actif ».
 */
export function isActive(person: Person, days = 7): boolean {
  const limite = Date.now() - days * 86400_000;
  const recent = (iso?: string | null) =>
    !!iso && Number.isFinite(new Date(iso).getTime()) && new Date(iso).getTime() > limite;

  return recent(person.last_login_at) || person.enrollments.some((e) => recent(e.last_active));
}

/** Série d'inscriptions cumulées par semaine, pour les courbes. */
export function signupSeries(people: Person[], weeks = 12): { label: string; value: number }[] {
  const now = Date.now();
  const series: { label: string; value: number }[] = [];
  for (let w = weeks - 1; w >= 0; w--) {
    const cutoff = now - w * 7 * 86400_000;
    const count = people.filter((p) => new Date(p.created_at).getTime() <= cutoff).length;
    const d = new Date(cutoff);
    series.push({
      label: `${d.getDate()}/${d.getMonth() + 1}`,
      value: count,
    });
  }
  return series;
}

/** Répartition des apprenants par tranche de progression. */
export function progressBuckets(people: Person[]): { label: string; value: number }[] {
  const learners = people.filter((p) => p.role === "STUDENT" && p.enrollments.length > 0);
  const buckets = [
    { label: "0-25 %", min: 0, max: 25 },
    { label: "26-50 %", min: 26, max: 50 },
    { label: "51-75 %", min: 51, max: 75 },
    { label: "76-99 %", min: 76, max: 99 },
    { label: "Terminé", min: 100, max: 100 },
  ];
  return buckets.map((b) => ({
    label: b.label,
    value: learners.filter((p) => {
      const avg = averageProgress(p);
      return avg >= b.min && avg <= b.max;
    }).length,
  }));
}
