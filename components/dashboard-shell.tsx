"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Award,
  BarChart3,
  BookOpen,
  Building2,
  FileText,
  Globe,
  Home,
  Key,
  LayoutDashboard,
  LogOut,
  Menu,
  Palette,
  Phone,
  Settings,
  UserCheck,
  Users,
  Wand2,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useBranding } from "@/components/branding-provider";
import { clearLocalSession, useRole } from "@/lib/role";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/theme-toggle";

type NavItem = { href: string; label: string; icon: React.ElementType };

const NAV: Record<string, { title: string; items: NavItem[] }> = {
  "admin-super": {
    title: "Super Admin",
    items: [
      { href: "/admin-super", label: "Vue globale", icon: LayoutDashboard },
      { href: "/admin-super/pages", label: "Pages du site", icon: FileText },
      { href: "/admin-super/contact-info", label: "Coordonnées", icon: Phone },
      { href: "/admin-super/approvals", label: "Validations", icon: UserCheck },
      { href: "/admin-super/clients", label: "Clients PRO", icon: Building2 },
      { href: "/admin-super/users", label: "Comptes", icon: Users },
      { href: "/admin-super/api-keys", label: "Clés API", icon: Key },
      { href: "/admin-pro/builder", label: "Créer un cours", icon: Wand2 },
      { href: "/admin-pro/branding", label: "Marque blanche", icon: Palette },
      { href: "/admin-pro/analytics", label: "Analytics", icon: BarChart3 },
      { href: "/admin-pro/export", label: "Export & Embed", icon: Globe },
      { href: "/settings", label: "Paramètres", icon: Settings },
    ],
  },
  "admin-pro": {
    title: "Admin PRO",
    items: [
      { href: "/admin-pro", label: "Tableau de bord", icon: LayoutDashboard },
      { href: "/admin-pro/approvals", label: "Validations", icon: UserCheck },
      { href: "/admin-pro/builder", label: "Course Builder", icon: Wand2 },
      { href: "/admin-pro/students", label: "Mes étudiants", icon: Users },
      { href: "/admin-pro/branding", label: "Marque blanche", icon: Palette },
      { href: "/admin-pro/analytics", label: "Analytics", icon: BarChart3 },
      { href: "/admin-pro/api-keys", label: "Mes clés API", icon: Key },
      { href: "/admin-pro/export", label: "Export & Embed", icon: Globe },
      { href: "/settings", label: "Paramètres", icon: Settings },
    ],
  },
  student: {
    title: "Espace Étudiant",
    items: [
      { href: "/student", label: "Mes cours", icon: BookOpen },
      { href: "/student/certificates", label: "Certificats", icon: Award },
      { href: "/settings", label: "Paramètres", icon: Settings },
    ],
  },
};

export function DashboardShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { branding } = useBranding();
  const role = useRole();
  const [menuOpen, setMenuOpen] = React.useState(false);

  // Fermer le menu lors des changements de route
  React.useEffect(() => { setMenuOpen(false); }, [pathname]);

  const isPlayer = pathname.startsWith("/student/player/");

  const section = pathname.startsWith("/student")
    ? "student"
    : role === "SUPER_ADMIN"
      ? "admin-super"
      : role === "STUDENT"
        ? "student"
        : "admin-pro";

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
        <header className="glass-strong fixed left-0 right-0 top-0 z-50 flex h-14 items-center justify-between border-b px-4 md:hidden">
          <Link href="/" className="flex items-center gap-2 min-w-0">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={branding.logoUrl ?? "/logo.png"}
              alt={branding.name}
              className="h-10 w-auto shrink-0 object-contain"
            />
          </Link>
          <div className="ml-2 flex shrink-0 items-center gap-1">
            <ThemeToggle />
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setMenuOpen((v) => !v)}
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
          <div className="glass-strong fixed left-0 top-14 z-40 flex h-[calc(100dvh-3.5rem)] w-64 flex-col overflow-y-auto border-r p-4 md:hidden">
            <p className="mb-2 px-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              {nav.title}
            </p>
            <nav className="flex flex-1 flex-col gap-1">
              {nav.items.map((item) => {
                const active =
                  item.href === `/${section}`
                    ? pathname === item.href
                    : pathname.startsWith(item.href);
                return (
                  <Link
                    key={item.href}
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
                  </Link>
                );
              })}
            </nav>
            <div className="space-y-1 border-t pt-3">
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
          "min-h-screen overflow-x-hidden",
          isPlayer
            ? "p-0"
            : "pt-14 px-3 pb-8 md:pt-0 md:ml-64 md:px-8 md:py-10"
        )}
      >
        {children}
      </main>
    </>
  );
}
