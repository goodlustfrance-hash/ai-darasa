"use client";

import { loadPeople, type Person } from "./people-store";
import type { UserRole } from "./types";

// Vérifie si la base de données est configurée (réutilise le même endpoint)
let dbMode: boolean | null = null;
async function useDatabase(): Promise<boolean> {
  if (dbMode !== null) return dbMode;
  try {
    const res = await fetch("/api/admin/status", { cache: "no-store" });
    const data = await res.json();
    dbMode = Boolean(data?.database?.configured);
  } catch {
    dbMode = false;
  }
  return dbMode;
}

/** Charge les étudiants depuis la DB ou le localStorage selon la config. */
export async function fetchStudents(): Promise<Person[]> {
  if (!(await useDatabase())) {
    return loadPeople();
  }

  const res = await fetch("/api/admin/students", { cache: "no-store" });
  if (!res.ok) {
    if (res.status === 401) throw new Error("Session expirée — reconnectez-vous.");
    throw new Error("Impossible de charger les étudiants.");
  }
  const data = await res.json();

  return (data.students as ApiStudent[]).map(toPersonShape);
}

interface ApiStudent {
  id: string;
  org_id: string | null;
  org_name?: string | null;
  externe?: boolean;
  email: string;
  name: string;
  status: string;
  /** Le Super Admin reçoit aussi les Admin PRO : le rôle vient du serveur */
  role?: string;
  created_at: string;
  last_login_at: string | null;
  enrollments: {
    id?: string;
    course_id: string;
    progress: number;
    completed: boolean;
    quiz_score: number | null;
    last_active: string;
    status: string;
  }[];
}

function toPersonShape(s: ApiStudent): Person {
  return {
    id: s.id,
    org_id: s.org_id,
    org_name: s.org_name ?? null,
    externe: s.externe ?? false,
    last_login_at: s.last_login_at,
    // Le rôle était figé à STUDENT : un Admin PRO renvoyé par le serveur
    // s'affichait comme étudiant, avec une colonne de progression qui n'a
    // aucun sens pour lui.
    role: (s.role === "PRO_ADMIN" || s.role === "SUPER_ADMIN"
      ? s.role
      : "STUDENT") as UserRole,
    name: s.name,
    email: s.email,
    created_at: s.created_at,
    account_status: s.status,
    enrollments: s.enrollments.map((e) => ({
      id: e.id,
      course_id: e.course_id,
      progress: e.progress,
      completed: e.completed,
      last_active: e.last_active ?? null,
      quiz_score: e.quiz_score,
      status: e.status,
    })),
  };
}
