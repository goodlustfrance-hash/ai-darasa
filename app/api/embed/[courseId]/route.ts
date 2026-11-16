import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";

// ============================================================
// GET /api/embed/[courseId]
// - ?format=js  : script Web Component <ai-darasa-course> qui
//   injecte l'iframe du cours avec Shadow DOM (style isolé).
// - sinon       : redirection vers la page /embed/[courseId].
// La restriction de domaine est appliquée par la page /embed elle-même,
// côté serveur, d'après le site qui affiche l'iframe (en-tête Referer) et
// les domaines déclarés par l'organisme — voir lib/domaines-embed.ts.
// ============================================================

export async function GET(
  req: NextRequest,
  { params }: { params: { courseId: string } }
) {
  const { courseId } = params;
  const origin = req.nextUrl.origin;

  if (req.nextUrl.searchParams.get("format") === "js") {
    const script = `
(function () {
  if (customElements.get("ai-darasa-course")) return;
  class AIDarasaCourse extends HTMLElement {
    connectedCallback() {
      const courseId = this.getAttribute("course-id") || ${JSON.stringify(courseId)};
      const height = this.getAttribute("height") || "720";
      const shadow = this.attachShadow({ mode: "open" });
      const style = document.createElement("style");
      style.textContent = ":host{display:block;width:100%}iframe{width:100%;height:" + height + "px;border:0;border-radius:16px;overflow:hidden;box-shadow:0 8px 32px rgba(0,0,0,.15)}";
      const iframe = document.createElement("iframe");
      iframe.src = ${JSON.stringify(origin)} + "/embed/" + encodeURIComponent(courseId);
      iframe.allow = "autoplay; fullscreen";
      // Le site hôte peut demander au navigateur de taire son adresse
      // (Referrer-Policy: no-referrer). L'iframe ne saurait alors plus dire
      // où elle s'affiche, et serait refusée. Cet attribut ne vaut que pour
      // elle, et n'envoie que l'origine du site — jamais l'adresse de la page.
      iframe.referrerPolicy = "strict-origin-when-cross-origin";
      iframe.loading = "lazy";
      iframe.title = "Cours AI Darasa";
      shadow.append(style, iframe);
    }
  }
  customElements.define("ai-darasa-course", AIDarasaCourse);
})();`;

    return new NextResponse(script, {
      headers: {
        "Content-Type": "application/javascript; charset=utf-8",
        "Cache-Control": "public, max-age=3600",
        "Access-Control-Allow-Origin": "*",
      },
    });
  }

  return NextResponse.redirect(`${origin}/embed/${courseId}`);
}
