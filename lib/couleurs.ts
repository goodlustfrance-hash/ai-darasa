// ============================================================
// Lisibilité d'une couleur de marque selon le thème.
//
// Les couleurs d'une organisation sont posées en style en ligne — aucune
// feuille de style ne peut les corriger. Choisies pour du texte sombre sur
// fond clair, elles deviennent illisibles en mode sombre : mesuré sur la
// fiche de formation, un bleu de marque tombait à 1,88:1 sur le fond noir,
// là où il en faut 4,5.
//
// On ne remplace pas la couleur : on l'éclaircit juste assez pour qu'elle
// redevienne lisible. La teinte de l'organisation est conservée.
// ============================================================

interface RVB {
  r: number;
  g: number;
  b: number;
}

function versRvb(couleur: string): RVB | null {
  const hex = couleur.trim().replace(/^#/, "");
  if (/^[0-9a-f]{3}$/i.test(hex)) {
    return {
      r: parseInt(hex[0] + hex[0], 16),
      g: parseInt(hex[1] + hex[1], 16),
      b: parseInt(hex[2] + hex[2], 16),
    };
  }
  if (/^[0-9a-f]{6}$/i.test(hex)) {
    return {
      r: parseInt(hex.slice(0, 2), 16),
      g: parseInt(hex.slice(2, 4), 16),
      b: parseInt(hex.slice(4, 6), 16),
    };
  }
  const m = couleur.match(/\d+/g);
  if (m && m.length >= 3) {
    return { r: Number(m[0]), g: Number(m[1]), b: Number(m[2]) };
  }
  return null;
}

function versHex({ r, g, b }: RVB): string {
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0");
  return `#${c(r)}${c(g)}${c(b)}`;
}

/** Luminance relative, au sens WCAG. */
function luminance({ r, g, b }: RVB): number {
  const f = (v: number) => {
    const x = v / 255;
    return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}

export function contraste(a: string, b: string): number {
  const ca = versRvb(a);
  const cb = versRvb(b);
  if (!ca || !cb) return 21;
  const la = luminance(ca);
  const lb = luminance(cb);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/**
 * Éclaircit une couleur jusqu'à ce qu'elle soit lisible sur `fond`.
 *
 * Procède par petits pas vers le blanc : la teinte reste reconnaissable
 * tant qu'on ne pousse pas trop loin. Si même le blanc ne suffisait pas —
 * cas impossible sur un fond sombre — on rend la couleur d'origine plutôt
 * que d'inventer.
 */
export function lisibleSur(couleur: string, fond: string, cible = 4.5): string {
  const base = versRvb(couleur);
  const cf = versRvb(fond);
  if (!base || !cf) return couleur;
  if (contraste(couleur, fond) >= cible) return couleur;

  const versClair = luminance(cf) < 0.5;
  for (let pas = 1; pas <= 20; pas++) {
    const k = pas / 20;
    const cible2: RVB = versClair
      ? { r: base.r + (255 - base.r) * k, g: base.g + (255 - base.g) * k, b: base.b + (255 - base.b) * k }
      : { r: base.r * (1 - k), g: base.g * (1 - k), b: base.b * (1 - k) };
    const hex = versHex(cible2);
    if (contraste(hex, fond) >= cible) return hex;
  }
  return versClair ? "#ffffff" : "#000000";
}

/**
 * Encre à poser SUR une couleur de marque : blanc ou presque noir, selon
 * celle qui se lit le mieux.
 *
 * Le blanc était systématique. Sur un orange de marque, cela donnait 3,06:1
 * — sous le seuil, et ce dans les deux thèmes : le défaut ne venait pas du
 * mode sombre mais du choix figé.
 */
export function encreSur(fond: string): string {
  return contraste("#ffffff", fond) >= contraste("#111111", fond) ? "#ffffff" : "#111111";
}
