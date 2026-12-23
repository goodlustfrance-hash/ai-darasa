import {
  Award,
  MessagesSquare,
  BarChart3,
  BookMarked,
  BookOpen,
  Building2,
  ClipboardCheck,
  CreditCard,
  FileText,
  Globe,
  Home,
  Key,
  Languages,
  LayoutDashboard,
  Mail,
  Palette,
  Phone,
  Settings,
  Tag,
  UserCheck,
  Users,
  Wand2,
} from "lucide-react";
import type { UserRole } from "./types";

// ============================================================
// Menu des espaces d'administration.
//
// La barre latérale (bureau) et le tiroir (mobile) affichaient chacun leur
// propre copie de cette liste. Les rubriques ajoutées ensuite — Page
// d'accueil, Comptes & progressions, Langues, Offres et tarifs,
// Abonnements — n'avaient été reportées que dans la première : sur
// téléphone, elles étaient tout simplement introuvables. Une seule
// définition, désormais, pour les deux affichages.
// ============================================================

export type NavItem = { href: string; label: string; icon: React.ElementType };
export type NavSection = "admin-super" | "admin-pro" | "student";

export const NAV: Record<NavSection, { title: string; items: NavItem[] }> = {
  "admin-super": {
    title: "Super Admin",
    items: [
      { href: "/admin-super", label: "Vue globale", icon: LayoutDashboard },
      { href: "/admin-super/homepage", label: "Page d'accueil", icon: Home },
      { href: "/admin-super/pages", label: "Pages du site", icon: FileText },
      { href: "/admin-super/contact-info", label: "Coordonnées", icon: Phone },
      { href: "/admin-super/approvals", label: "Validations", icon: UserCheck },
      { href: "/admin-super/clients", label: "Clients PRO", icon: Building2 },
      { href: "/admin-super/courses", label: "Formations", icon: BookMarked },
      { href: "/admin-super/users", label: "Comptes & progressions", icon: Users },
      { href: "/admin-super/api-keys", label: "Clés API", icon: Key },
      { href: "/admin-super/langues", label: "Langues", icon: Languages },
      { href: "/admin-super/tarifs", label: "Offres et tarifs", icon: Tag },
      { href: "/admin-super/subscriptions", label: "Abonnements", icon: CreditCard },
      { href: "/admin-super/emails", label: "Journal des emails", icon: Mail },
      // Accès total : le Super Admin dispose aussi de tous les outils PRO
      { href: "/admin-pro/builder", label: "Créer un cours", icon: Wand2 },
      { href: "/admin-pro/exercices", label: "Exercices à corriger", icon: ClipboardCheck },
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
      { href: "/admin-pro/messages", label: "Messagerie", icon: MessagesSquare },
      { href: "/admin-pro/approvals", label: "Validations", icon: UserCheck },
      { href: "/admin-pro/builder", label: "Course Builder", icon: Wand2 },
      { href: "/admin-pro/students", label: "Mes étudiants", icon: Users },
      { href: "/admin-pro/exercices", label: "Exercices à corriger", icon: ClipboardCheck },
      { href: "/admin-pro/branding", label: "Marque blanche", icon: Palette },
      { href: "/admin-pro/analytics", label: "Analytics", icon: BarChart3 },
      { href: "/admin-pro/api-keys", label: "Mes clés API", icon: Key },
      { href: "/admin-pro/abonnement", label: "Mon abonnement", icon: CreditCard },
      { href: "/admin-pro/paiements", label: "Paiements des formations", icon: CreditCard },
      { href: "/admin-pro/export", label: "Export & Embed", icon: Globe },
      { href: "/settings", label: "Paramètres", icon: Settings },
    ],
  },
  student: {
    title: "Espace Étudiant",
    items: [
      { href: "/student", label: "Mes cours", icon: BookOpen },
      { href: "/student/messages", label: "Messagerie", icon: MessagesSquare },
      { href: "/student/certificates", label: "Certificats", icon: Award },
      { href: "/settings", label: "Paramètres", icon: Settings },
    ],
  },
};

/** Espace à afficher pour un rôle et un chemin donnés. */
export function sectionPour(pathname: string, role: UserRole): NavSection {
  if (pathname.startsWith("/student")) return "student";
  if (role === "SUPER_ADMIN") return "admin-super";
  if (role === "STUDENT") return "student";
  return "admin-pro";
}

/** Rubrique active — les sections racines demandent une correspondance exacte. */
export function estActif(href: string, pathname: string, section: NavSection): boolean {
  return href === `/${section}` ? pathname === href : pathname.startsWith(href);
}
