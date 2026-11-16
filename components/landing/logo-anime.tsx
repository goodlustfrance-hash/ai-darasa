// ============================================================
// Le logo AI Darasa dans la page d'accueil.
//
// Le fichier d'origine (public/logo.png, 1056 × 576, fond transparent) est
// dessiné pour un fond CLAIR : son nom est écrit en bleu nuit, la couleur
// même du fond de cette page. Posé tel quel sur le bleu nuit, il perdrait
// son texte.
//
// Deux présentations, donc, toutes deux tirées du MÊME fichier — aucune
// copie retouchée du logo ne traîne dans le projet, et remplacer logo.png
// suffit à tout mettre à jour :
//
//   · l'emblème seul (le livre et son « D »), sur une plaque ivoire ;
//   · le logo complet, sur une plaque ivoire elle aussi.
//
// Le recadrage se fait par la fenêtre de vue d'un SVG : pas de second
// fichier à produire, et l'image reste nette à toutes les tailles.
//
// DEUX SVG emboîtés, et ce n'est pas une coquetterie. Une fenêtre de vue ne
// rogne rien : quand le cadre n'a pas exactement ses proportions, le SVG
// l'y centre et laisse voir ce qui dépasse — ici, le haut du nom « AI
// DARASA » venait s'afficher sous l'emblème. Le SVG intérieur, lui, découpe
// à ses propres bords, quelles que soient les proportions du cadre.
//
// Les mesures ci-dessous ont été relevées sur le fichier, pixel par pixel :
//   emblème   x 404 → 654, y 117 → 320
//   nom       x 272 → 785, y 331 → 404
//   signature x 288 → 761, y 406 → 430
// Si le logo change de composition, ce sont elles qu'il faut reprendre.
// ============================================================

const LARGEUR = 1056;
const HAUTEUR = 576;

/** Le livre et son « D », sans le nom. Décoratif : le lien qui le porte est déjà nommé. */
export function Embleme({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 270 222" aria-hidden focusable="false">
      <svg width="270" height="222" viewBox="394 107 270 222">
        <image href="/logo.png" width={LARGEUR} height={HAUTEUR} />
      </svg>
    </svg>
  );
}

/** Le logo complet : emblème, nom et signature. */
export function LogoComplet({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 537 334"
      role="img"
      aria-label="AI Darasa — Intelligent Learning Platform"
      focusable="false"
    >
      <svg width="537" height="334" viewBox="260 105 537 334">
        <image href="/logo.png" width={LARGEUR} height={HAUTEUR} />
      </svg>
    </svg>
  );
}

/**
 * L'emblème au centre de deux orbites.
 *
 * Les deux points qui tournent reprennent les nœuds bleus et orange du
 * logo — c'est son propre motif qui s'anime, pas un effet ajouté. Purement
 * décoratif ; immobile pour qui a demandé moins de mouvement.
 */
export function LogoEnOrbite() {
  return (
    <div className="pd-logo-orbite" aria-hidden>
      <span className="pd-logo-anneau pd-logo-anneau-1">
        <i />
      </span>
      <span className="pd-logo-anneau pd-logo-anneau-2">
        <i />
      </span>
      <span className="pd-logo-disque">
        <Embleme />
      </span>
    </div>
  );
}
