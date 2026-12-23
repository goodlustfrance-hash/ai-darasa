/** @type {import('next').NextConfig} */
const nextConfig = {
  experimental: {
    instrumentationHook: true,
    // Paquets Node.js utilisés uniquement dans les routes API
    serverComponentsExternalPackages: ["pdf-parse", "mammoth", "msedge-tts"],
  },
  images: {
    // Optimiseur d'images DÉSACTIVÉ, et aucun hôte distant autorisé.
    //
    // La configuration précédente acceptait `hostname: "**"` — tout Internet.
    // Or `next/image` n'est importé NULLE PART dans ce projet : les images
    // sont servies telles quelles par `/api/media/<id>` ou par des balises
    // `img`. L'ouverture ne servait donc à rien, mais elle exposait bel et
    // bien la route `/_next/image` : vérifié le 17 août 2026 en production,
    // une requête anonyme faisait télécharger puis ré-encoder par le serveur
    // une image hébergée ailleurs. Autrement dit un optimiseur d'images
    // gratuit pour n'importe qui, payé en processeur et en bande passante —
    // c'est précisément l'avis GHSA visant `remotePatterns` sur les
    // installations auto-hébergées.
    //
    // Si `next/image` devait servir un jour, remettre `remotePatterns` avec
    // la LISTE EXACTE des hôtes attendus, jamais un joker.
    unoptimized: true,
    remotePatterns: [],
  },
  async headers() {
    return [
      // ── Sécurité globale ──────────────────────────────────────────────────
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options",    value: "nosniff" },
          { key: "X-DNS-Prefetch-Control",    value: "off" },
          { key: "Referrer-Policy",           value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy",        value: "camera=(), microphone=(), geolocation=(), interest-cohort=()" },
          { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
        ],
      },
      // Autoriser le micro dans les lecteurs et les deux messageries.
      ...["/student/messages", "/admin-pro/messages", "/student/player/:id", "/preview/:id", "/embed/:id", "/l/:code",
        "/:org([a-z0-9-]+)/:formation([a-z0-9-]+)/:code([23456789abcdefghjkmnpqrstuvwxyz]{10})"].map(source => ({
        source,
        headers: [
          { key: "Permissions-Policy", value: "camera=(), microphone=(self), geolocation=(), interest-cohort=()" },
        ],
      })),
      // ── Anti-clickjacking : toutes les pages sauf /embed ─────────────────
      {
        source: "/((?!embed).*)",
        headers: [
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
        ],
      },
      // ── Embed : autorisé dans n'importe quel iframe ───────────────────────
      {
        source: "/embed/:path*",
        headers: [
          { key: "Content-Security-Policy", value: "frame-ancestors *" },
        ],
      },
    ];
  },
};

export default nextConfig;
