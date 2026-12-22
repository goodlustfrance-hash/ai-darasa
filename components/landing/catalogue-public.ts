// Une seule relance pour les interruptions transitoires du catalogue public.
export async function chargerCatalogue(signal: AbortSignal) {
  const lire = () => fetch("/api/public/courses", { cache:"no-store", signal });
  const premiere = await lire().catch(() => null);
  const reponse = !premiere || premiere.status >= 500 ? await lire() : premiere;
  if (!reponse.ok) throw new Error(String(reponse.status));
  const donnees = await reponse.json();
  if (!Array.isArray(donnees?.orgs)) throw new Error();
  return donnees;
}

export function remplacerCouverture(e: React.SyntheticEvent<HTMLImageElement>) {
  const image = e.currentTarget;
  if (image.dataset.secours) return;
  image.dataset.secours = "1";
  image.style.objectFit = "contain";
  image.src = "/images/premium/livres.webp";
}
