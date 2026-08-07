// ============================================================
// Nettoyage du HTML enrichi produit par l'éditeur de texte.
// N'autorise que des balises de mise en forme et l'attribut style :
// aucun script, aucun gestionnaire d'événement, aucune iframe.
// ============================================================

const ALLOWED_TAGS = new Set([
  "P", "BR", "DIV", "SPAN", "B", "STRONG", "I", "EM", "U", "S", "STRIKE",
  "SUP", "SUB", "MARK", "SMALL", "BIG", "FONT", "A", "UL", "OL", "LI",
  "H1", "H2", "H3", "H4", "BLOCKQUOTE", "CODE",
]);

const ALLOWED_STYLE_PROPS = new Set([
  "color", "background-color", "font-size", "font-family", "font-weight",
  "font-style", "text-decoration", "text-decoration-line", "text-transform",
  "text-align", "letter-spacing", "line-height",
]);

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
