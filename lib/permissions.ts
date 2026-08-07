// ============================================================
// Droits attribuables à un Admin PRO par le Super Admin au
// moment de la validation de son compte.
// ============================================================

export const PRO_PERMISSIONS = [
  { key: "courses:write", label: "Créer et modifier des cours" },
  { key: "courses:publish", label: "Publier des cours" },
  { key: "students:approve", label: "Valider les comptes étudiants" },
  { key: "branding:write", label: "Personnaliser la marque blanche" },
  { key: "apikeys:write", label: "Utiliser ses propres clés API" },
  { key: "export:embed", label: "Exporter et intégrer les cours" },
] as const;

export type ProPermission = (typeof PRO_PERMISSIONS)[number]["key"];

export function isValidPermission(value: string): value is ProPermission {
  return PRO_PERMISSIONS.some((p) => p.key === value);
}
