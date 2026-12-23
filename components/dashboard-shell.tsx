"use client";
import { MessageBadge, MobileBell } from "./message-notifications";

import { useMenuMobile } from "@/components/navigation-mobile";

import { Embleme } from "@/components/landing/logo-anime";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, LogOut, Menu, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { useBranding } from "@/components/branding-provider";
import { NAV, estActif, sectionPour } from "@/lib/nav";
import { clearLocalSession, useRole } from "@/lib/role";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/theme-toggle";
import { InstallButton } from "@/components/install-app";
import { ConsultationBanner } from "@/components/consultation-banner";

export function DashboardShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { branding } = useBranding();
  const role = useRole();
  const [menuOpen, setMenuOpen] = React.useState(false);

  useMenuMobile(menuOpen, setMenuOpen, 768);
  // Fermer le menu lors des changements de route
  React.useEffect(() => { setMenuOpen(false); }, [pathname]);

  const isPlayer = pathname.startsWith("/student/player/");

  const section = sectionPour(pathname, role);
  const nav = NAV[section];

  async function handleLogout() {
    try { await fetch("/api/auth/logout", { method: "POST" }); } catch {}
    // Rôle, organisation active et marque blanche du compte quitté sont
    // effacés, et la navigation complète vide les caches en mémoire : sans
    // cela, le compte suivant héritait de l'affichage du précédent.
    clearLocalSession();
    window.location.assign("/login");
  }

  return (
    <>
      {/* ── Barre mobile fixe (< md) ── masquée pendant la lecture */}
      {!isPlayer && (
        <header className="campus-tiroir glass-strong fixed left-0 right-0 top-0 z-50 flex h-14 items-center justify-between border-b px-4 md:hidden">
          <Link href="/" className="flex items-center gap-2 min-w-0">
            {branding.logoUrl ? (
              <img className="campus-logo" src={branding.logoUrl} alt={branding.name} />
            ) : (
              <span className="campus-marque"><Embleme />{branding.name || "AI Darasa"}</span>
            )}
          </Link>
          <div className="ml-2 flex shrink-0 items-center gap-1">
            <MobileBell section={section} />
            <ThemeToggle />
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setMenuOpen((v) => !v)}
              aria-expanded={menuOpen}
              aria-label={menuOpen ? "Fermer le menu" : "Ouvrir le menu"}
            >
              {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </Button>
          </div>
        </header>
      )}

      {/* ── Drawer mobile ── */}
      {menuOpen && !isPlayer && (
        <>
          {/* Fond semi-opaque */}
          <div
            className="fixed inset-0 z-40 bg-black/40 backdrop-blur-sm md:hidden"
            onClick={() => setMenuOpen(false)}
            aria-hidden
          />
          {/* Panneau nav */}
          {/* Le Super Admin a dix-sept rubriques : c'est la LISTE qui défile,
              pas le panneau entier — sinon « Déconnexion » tombe sous
              l'écran et devient inatteignable. */}
          <div className="campus-tiroir glass-strong fixed left-0 top-14 z-40 flex h-[calc(100dvh-3.5rem)] w-64 flex-col border-r p-4 md:hidden">
            <p className="mb-2 shrink-0 px-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              {nav.title}
            </p>
            <nav className="-mx-1 flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto overscroll-contain px-1">
              {nav.items.map((item) => {
                const active = estActif(item.href, pathname, section);
                const NavLink = item.href.endsWith("/messages") ? "a" : Link;
                return (
                  <NavLink
                    key={item.href}
                    aria-current={active ? "page" : undefined}
                    onClick={() => setMenuOpen(false)}
                    href={item.href}
                    className={cn(
                      "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
                      active
                        ? "bg-primary/10 text-primary ring-1 ring-primary/20"
                        : "text-muted-foreground hover:bg-secondary hover:text-foreground"
                    )}
                  >
                    <item.icon className="h-4 w-4 shrink-0" />
                    {item.label}
                    <MessageBadge href={item.href} />
                  </NavLink>
                );
              })}
              <InstallButton />
            </nav>
            <div className="mt-2 shrink-0 space-y-1 border-t pt-3">
              <Link
                href="/"
                className="flex items-center gap-2 rounded-lg px-3 py-2 text-xs text-muted-foreground hover:text-foreground"
              >
                <Home className="h-3.5 w-3.5" /> Accueil
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
              >
                <LogOut className="h-4 w-4" /> Déconnexion
              </button>
            </div>
          </div>
        </>
      )}

      {/* ── Contenu principal ── */}
      <main
        className={cn(
          "drs-espace min-h-screen overflow-x-hidden",
          isPlayer
            ? "p-0"
            : "campus-bureau pt-14 px-3 pb-8 md:pt-0 md:ml-64 md:px-8 md:py-10"
        )}
      >
        {/* Rappel permanent : sans lui, le Super Admin ne saurait plus de
            quel compte il agit, ni comment revenir au sien. */}
        <ConsultationBanner />
        {children}
      </main>
    </>
  );
}
