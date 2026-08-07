"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BarChart3,
  Building2,
  Globe,
  GraduationCap,
  Home,
  Key,
  LayoutDashboard,
  LogOut,
  Palette,
  Settings,
  UserCheck,
  Users,
  Wand2,
  Award,
  BookOpen,
} from "lucide-react";
import { motion } from "framer-motion";
import { useBranding } from "@/components/branding-provider";
import { ThemeToggle } from "@/components/theme-toggle";
import { useRole, setRole } from "@/lib/role";
import { cn } from "@/lib/utils";

type NavItem = { href: string; label: string; icon: React.ElementType };

const NAV: Record<string, { title: string; items: NavItem[] }> = {
  "admin-super": {
    title: "Super Admin",
    items: [
      { href: "/admin-super", label: "Vue globale", icon: LayoutDashboard },
      { href: "/admin-super/approvals", label: "Validations", icon: UserCheck },
      { href: "/admin-super/clients", label: "Clients PRO", icon: Building2 },
      { href: "/admin-super/users", label: "Comptes & progressions", icon: Users },
      { href: "/admin-super/api-keys", label: "Clés API", icon: Key },
      // Accès total : le Super Admin dispose aussi de tous les outils PRO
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

export function AppSidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const { branding } = useBranding();
  const role = useRole();

  // Plein écran pendant la lecture d'un cours
  if (pathname.startsWith("/student/player/")) return null;

  async function handleLogout() {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } catch {}
    setRole("PRO_ADMIN");
    router.push("/login");
  }

  // Le menu suit le RÔLE, pas l'URL : un Super Admin qui ouvre le
  // Course Builder (/admin-pro/builder) garde son menu Super Admin.
  const section = pathname.startsWith("/student")
    ? "student"
    : role === "SUPER_ADMIN"
      ? "admin-super"
      : role === "STUDENT"
        ? "student"
        : "admin-pro";

  const nav = NAV[section];

  return (
    <aside className="glass-strong fixed inset-y-0 left-0 z-40 hidden w-64 flex-col border-r p-4 md:flex">
      <Link href="/" className="mb-8 flex items-center gap-2.5 px-2">
        {branding.logoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={branding.logoUrl} alt={branding.name} className="h-8 w-8 rounded-lg object-contain" />
        ) : (
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-[hsl(var(--brand-primary))] to-[hsl(var(--brand-secondary))] text-white shadow-lg shadow-primary/30">
            <GraduationCap className="h-5 w-5" />
          </span>
        )}
        <span className="text-lg font-bold tracking-tight">{branding.name}</span>
      </Link>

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
                "relative flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                active
                  ? "text-primary"
                  : "text-muted-foreground hover:bg-secondary hover:text-foreground"
              )}
            >
              {active && (
                <motion.span
                  layoutId="sidebar-active"
                  className="absolute inset-0 rounded-lg bg-primary/10 ring-1 ring-primary/20"
                  transition={{ type: "spring", stiffness: 400, damping: 30 }}
                />
              )}
              <item.icon className="relative z-10 h-4 w-4" />
              <span className="relative z-10">{item.label}</span>
            </Link>
          );
        })}
      </nav>

      <div className="mt-auto space-y-2">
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
