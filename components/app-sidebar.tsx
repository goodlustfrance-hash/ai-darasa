"use client";
import { MessageBadge } from "./message-notifications";

import { Embleme } from "@/components/landing/logo-anime";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, LogOut } from "lucide-react";
import { motion } from "framer-motion";
import { useBranding } from "@/components/branding-provider";
import { ThemeToggle } from "@/components/theme-toggle";
import { InstallButton } from "@/components/install-app";
import { NAV, estActif, sectionPour } from "@/lib/nav";
import { clearLocalSession, useRole } from "@/lib/role";
import { cn } from "@/lib/utils";

export function AppSidebar() {
  const pathname = usePathname();
  const { branding } = useBranding();
  const role = useRole();

  // Plein écran pendant la lecture d'un cours
  if (pathname.startsWith("/student/player/")) return null;

  async function handleLogout() {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } catch {}
    // Voir dashboard-shell : purge locale + navigation complète, sinon le
    // compte suivant hérite du rôle et de la marque du précédent.
    clearLocalSession();
    window.location.assign("/login");
  }

  // Le menu suit le RÔLE, pas l'URL : un Super Admin qui ouvre le
  // Course Builder (/admin-pro/builder) garde son menu Super Admin.
  const section = sectionPour(pathname, role);
  const nav = NAV[section];

  return (
    <aside className="studio-sidebar glass-strong fixed inset-y-0 left-0 z-40 hidden w-64 flex-col border-r md:flex">
      {/* ── En-tête (logo + section) — fixe ── */}
      <div className="shrink-0 px-4 pt-4 pb-2">
        <Link href="/" className="mb-4 flex items-center px-2">
          {branding.logoUrl ? (
              <img className="campus-logo" src={branding.logoUrl} alt={branding.name} />
            ) : (
              <span className="campus-marque"><Embleme />{branding.name || "AI Darasa"}</span>
            )}
        </Link>
        <p className="px-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
          {nav.title}
        </p>
      </div>

      {/* ── Navigation — défile si trop d'items ── */}
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-1">
        <nav className="flex flex-col gap-1">
          {nav.items.map((item) => {
            const active = estActif(item.href, pathname, section);
            // Le navigateur applique la politique du micro au chargement du document.
            const NavLink = item.href.endsWith("/messages") ? "a" : Link;
            return (
              <NavLink
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "relative flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                  active
                    ? "text-primary-foreground"
                    : "text-muted-foreground hover:bg-secondary hover:text-foreground"
                )}
              >
                {active && (
                  <motion.span
                    layoutId="sidebar-active"
                    className="absolute inset-0 rounded-lg bg-primary"
                    transition={{ type: "spring", stiffness: 400, damping: 30 }}
                  />
                )}
                <item.icon className="relative z-10 h-4 w-4" />
                <span className="relative z-10">{item.label}</span>
                <MessageBadge href={item.href} />
              </NavLink>
            );
          })}
          <InstallButton />
        </nav>
      </div>

      {/* ── Pied (Accueil + Déconnexion) — toujours visible ── */}
      <div className="shrink-0 space-y-2 border-t px-4 py-3">
        <div className="glass flex items-center justify-between rounded-lg px-3 py-2">
          <div className="flex items-center gap-1 text-xs text-muted-foreground">
            <Home className="h-3 w-3" />
            <Link href="/" className="hover:text-foreground">Accueil</Link>
          </div>
          <ThemeToggle />
        </div>
        <button
          type="button"
          onClick={handleLogout}
          className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
        >
          <LogOut className="h-4 w-4" />
          Déconnexion
        </button>
      </div>
    </aside>
  );
}
