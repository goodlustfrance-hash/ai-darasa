"use client";

import { loadOrgs } from "./org-store";
import type { Organization } from "./types";

// ============================================================
// Organisations réelles.
//
// Les écrans du Super Admin lisaient `loadOrgs()`, qui sert le jeu de
// démonstration du navigateur : « Acme Formation » et « NovaTech Academy »
// apparaissaient dans les listes déroulantes et dans les graphiques, à côté
// — ou à la place — des vrais clients. On interroge désormais la base, et le
// jeu de démonstration ne ressort que si la plateforme tourne sans base.
// ============================================================

interface OrgApi {
  id: string;
  name: string;
  slug: string | null;
  logo_url?: string | null;
  primary_color: string;
  status: string;
  created_at: string | Date;
}

export async function fetchOrgs(): Promise<Organization[]> {
  try {
    const res = await fetch("/api/admin/super/orgs", { cache: "no-store" });
    if (!res.ok) throw new Error("indisponible");
    const data = await res.json();
    const orgs = (data.orgs ?? []) as OrgApi[];
    return orgs
      // Un Admin PRO sans organisation est remonté comme « ORPHAN » pour être
      // visible dans la liste des clients ; ce n'est pas une organisation.
      .filter((o) => o.status !== "ORPHAN")
      .map((o) => ({
        id: o.id,
        name: o.name,
        logo_url: o.logo_url ?? null,
        primary_color: o.primary_color || "#8b5cf6",
        secondary_color: "#06b6d4",
        domain: null,
        created_at: String(o.created_at),
      }));
  } catch {
    // Mode démonstration : pas de base, pas de session.
    return loadOrgs();
  }
}
