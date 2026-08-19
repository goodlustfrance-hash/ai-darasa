// ============================================================
// Nettoyage du HTML enrichi produit par l'éditeur de texte.
// N'autorise que des balises de mise en forme et l'attribut style :
// aucun script, aucun gestionnaire d'événement, aucune iframe.
// ============================================================

const ALLOWED_TAGS = new Set([
  "P", "BR", "HR", "DIV", "SPAN", "B", "STRONG", "I", "EM", "U", "S", "STRIKE",
  "SUP", "SUB", "MARK", "SMALL", "BIG", "FONT", "A", "UL", "OL", "LI",
  "H1", "H2", "H3", "H4", "BLOCKQUOTE", "CODE", "PRE",
  // Images et tableaux : l'éditeur du Course Builder sait maintenant les
  // insérer. Sans eux ici, ils étaient aplatis en texte au premier
  // enregistrement — le formateur voyait son tableau disparaître.
  "IMG", "TABLE", "THEAD", "TBODY", "TFOOT", "TR", "TD", "TH", "CAPTION",
  "COLGROUP", "COL",
]);

const ALLOWED_STYLE_PROPS = new Set([
  "color", "background-color", "font-size", "font-family", "font-weight",
  "font-style", "text-decoration", "text-decoration-line", "text-transform",
  "text-align", "letter-spacing", "line-height",
  // Mise en page des images et des tableaux insérés depuis l'éditeur.
  "width", "height", "max-width", "min-width", "margin", "margin-left",
  "margin-right", "margin-top", "margin-bottom", "padding", "padding-left",
  "padding-right", "padding-top", "padding-bottom", "border", "border-top",
  "border-right", "border-bottom", "border-left", "border-color",
  "border-collapse", "border-radius", "vertical-align", "display", "float",
  "object-fit", "text-indent",
]);

/**
 * Adresses d'image acceptées.
 *
 * Tout sauf `javascript:` ne suffit pas : `data:text/html` exécute du script
 * dans certains contextes. On n'autorise donc que ce dont l'éditeur a
 * réellement besoin — une image importée sur la plateforme, une adresse
 * http(s), ou une image encodée.
 */
function sourceImageSure(url: string): boolean {
  const v = url.trim().toLowerCase();
  if (v.startsWith("data:image/")) return true;
  if (v.startsWith("/") && !v.startsWith("//")) return true;
  return /^https?:\/\//.test(v);
}

/** Filtre une déclaration `style` pour ne garder que les propriétés sûres. */
function cleanStyle(style: string): string {
  return style
    .split(";")
    .map((d) => d.trim())
    .filter(Boolean)
    .filter((d) => {
      const prop = d.split(":")[0]?.trim().toLowerCase();
      const value = d.slice(d.indexOf(":") + 1).toLowerCase();
      if (!prop || !ALLOWED_STYLE_PROPS.has(prop)) return false;
      // Bloque url(), expression() et autres vecteurs
      return !/url\s*\(|expression\s*\(|javascript:/i.test(value);
    })
    .join("; ");
}

/** Nettoie du HTML enrichi côté navigateur (DOM natif). */
export function sanitizeHtml(html: string): string {
  if (typeof window === "undefined") return stripTags(html);
  const doc = new DOMParser().parseFromString(`<div>${html}</div>`, "text/html");
  const root = doc.body.firstElementChild;
  if (!root) return "";

  const walk = (node: Element) => {
    for (const child of Array.from(node.children)) {
      if (!ALLOWED_TAGS.has(child.tagName)) {
        // Balise interdite : on conserve son texte, on retire l'élément
        const text = doc.createTextNode(child.textContent ?? "");
        child.replaceWith(text);
        continue;
      }
      for (const attr of Array.from(child.attributes)) {
        const name = attr.name.toLowerCase();
        if (name === "style") {
          const cleaned = cleanStyle(attr.value);
          if (cleaned) child.setAttribute("style", cleaned);
          else child.removeAttribute("style");
        } else if (name === "href" && child.tagName === "A") {
          if (/^\s*javascript:/i.test(attr.value)) child.removeAttribute("href");
          else {
            child.setAttribute("target", "_blank");
            child.setAttribute("rel", "noopener noreferrer");
          }
        } else if (name === "src" && child.tagName === "IMG") {
          if (!sourceImageSure(attr.value)) child.remove();
        } else if (name === "alt" && child.tagName === "IMG") {
          // légende alternative : conservée telle quelle
        } else if (
          (name === "colspan" || name === "rowspan") &&
          (child.tagName === "TD" || child.tagName === "TH")
        ) {
          // fusion de cellules : uniquement des nombres
          if (!/^\d{1,3}$/.test(attr.value)) child.removeAttribute(attr.name);
        } else if (name === "target" || name === "rel") {
          // posés par nos soins sur les liens ; laissés en place
        } else if (name === "color" || name === "face" || name === "size") {
          // attributs <font> hérités : tolérés
        } else {
          child.removeAttribute(attr.name);
        }
      }
      walk(child);
    }
  };

  walk(root);
  return root.innerHTML;
}

/** Repli côté serveur : supprime toute balise. */
function stripTags(html: string): string {
  return html.replace(/<[^>]*>/g, "");
}

/** Texte brut d'un HTML enrichi (pour la voix off et les résumés). */
export function htmlToPlainText(html: string): string {
  if (typeof window === "undefined") {
    return stripTags(html).replace(/\s+/g, " ").trim();
  }
  const doc = new DOMParser().parseFromString(html, "text/html");
  return (doc.body.textContent ?? "").replace(/\s+/g, " ").trim();
}
