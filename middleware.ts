import { NextRequest, NextResponse } from "next/server";

// ============================================================
// Première barrière : redirige vers /login toute tentative
// d'accès au tableau de bord sans cookie de session.
//
// Ce n'est PAS le contrôle d'accès final — le middleware ne peut
// pas interroger la base. L'autorisation réelle (rôle, statut,
// appartenance à l'organisation) est vérifiée dans chaque route
// API et Server Component via requireUser / requireSuperAdmin.
// ============================================================

const PROTECTED = ["/admin-super", "/admin-pro", "/student"];

export function middleware(req: NextRequest) {
  // Sans base de données, l'application tourne en mode démonstration
  if (!process.env.DATABASE_URL) return NextResponse.next();

  const { pathname } = req.nextUrl;
  if (!PROTECTED.some((p) => pathname.startsWith(p))) return NextResponse.next();

  const hasSession = req.cookies.has("aidarasa_session");
  if (hasSession) return NextResponse.next();

  const url = req.nextUrl.clone();
  url.pathname = "/login";
  url.searchParams.set("next", pathname);
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/admin-super/:path*", "/admin-pro/:path*", "/student/:path*"],
};
