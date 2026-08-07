import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";

// ============================================================
// GET /api/embed/[courseId]
// - ?format=js  : script Web Component <ai-darasa-course> qui
//   injecte l'iframe du cours avec Shadow DOM (style isolé).
// - sinon       : redirection vers la page /embed/[courseId].
// La restriction de domaine est vérifiée côté page embed via le
// Referer et la colonne organizations.domain (voir schema.sql).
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
