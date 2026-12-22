import "server-only";
import { readFileSync } from "node:fs";
import { nomDomaineValide } from "./slug";

// Liste publiée atomiquement par le service du VPS après vérification HTTPS.
// Le navigateur ne reçoit que le statut de l'organisme du cours.
export function domainesActifs(): Set<string> {
  try {
    const texte = readFileSync("/var/lib/aidarasa-domaines/actifs", "utf8");
    return new Set(texte.split("\n").filter(nomDomaineValide));
  } catch {
    // Compatibilité avec les installations sans service automatique.
    return new Set((process.env.NEXT_PUBLIC_DOMAINES_FORMATEURS ?? "")
      .split(",").map(s => s.trim()).filter(nomDomaineValide));
  }
}
