"use client";

import { demoOrganizations } from "./demo-data";
import type { Organization } from "./types";

// ============================================================
// Store local des organisations (mode démo) : CRUD complet
// persisté en localStorage. En production → table `organizations`.
// ============================================================

const STORAGE_KEY = "ai-darasa-orgs";
const DELETED_KEY = "ai-darasa-orgs-deleted";

export function loadOrgs(): Organization[] {
  if (typeof window === "undefined") return demoOrganizations;
  try {
    const saved: Organization[] = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]");
    const deleted: string[] = JSON.parse(localStorage.getItem(DELETED_KEY) ?? "[]");
    const savedIds = new Set(saved.map((o) => o.id));
    return [
      ...saved,
      ...demoOrganizations.filter((o) => !savedIds.has(o.id) && !deleted.includes(o.id)),
    ];
  } catch {
    return demoOrganizations;
  }
}

export function saveOrg(org: Organization) {
  if (typeof window === "undefined") return;
  try {
    const saved: Organization[] = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]");
    const idx = saved.findIndex((o) => o.id === org.id);
    if (idx >= 0) saved[idx] = org;
    else saved.unshift(org);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(saved));
  } catch {}
}

export function deleteOrg(orgId: string) {
  if (typeof window === "undefined") return;
  try {
    const saved: Organization[] = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]");
    localStorage.setItem(STORAGE_KEY, JSON.stringify(saved.filter((o) => o.id !== orgId)));
    const deleted: string[] = JSON.parse(localStorage.getItem(DELETED_KEY) ?? "[]");
    if (!deleted.includes(orgId)) deleted.push(orgId);
    localStorage.setItem(DELETED_KEY, JSON.stringify(deleted));
  } catch {}
}

export function newOrg(): Organization {
  return {
    id: `org-${Date.now()}`,
    name: "",
    logo_url: null,
    primary_color: "#8b5cf6",
    secondary_color: "#06b6d4",
    domain: null,
    created_at: new Date().toISOString(),
  };
}
