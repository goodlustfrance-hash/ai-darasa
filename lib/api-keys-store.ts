"use client";

// ============================================================
// Vestige du mode « clé apportée par le navigateur » (BYOK).
//
// Les clés API étaient conservées en clair dans le localStorage, puis
// jointes à chaque requête de génération. Trois défauts :
//
//   — en clair dans le navigateur, donc lisibles par n'importe quel script
//     tiers qui parviendrait à s'exécuter sur la page ;
//   — transmises à chaque appel, alors que le serveur détient déjà la clé
//     chiffrée de l'organisation ;
//   — prioritaires sur toutes les autres dans le routeur, si bien qu'une
//     valeur déposée là s'imposait au reste.
//
// La saisie passe désormais uniquement par le panneau serveur, qui chiffre
// en base (AES-256-GCM) et ne renvoie jamais la clé au navigateur. Il ne
// reste ici qu'un nettoyage : les clés déposées par les versions
// précédentes dorment encore dans les navigateurs des formateurs.
// ============================================================

const CLES_OBSOLETES = /^ai-darasa-keys-(platform|org-)/;

/** Efface les clés API laissées dans ce navigateur par une version antérieure. */
export function purgerClesNavigateur(): void {
  if (typeof window === "undefined") return;
  try {
    const aJeter: string[] = [];
    for (let i = 0; i < localStorage.length; i += 1) {
      const cle = localStorage.key(i);
      if (cle && CLES_OBSOLETES.test(cle)) aJeter.push(cle);
    }
    for (const cle of aJeter) localStorage.removeItem(cle);
  } catch {}
}
