/** @type {import('next').NextConfig} */
const nextConfig = {
  experimental: {
    // Paquets Node.js utilisés uniquement dans les routes API
    serverComponentsExternalPackages: ["pdf-parse", "mammoth", "msedge-tts"],
  },
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "**" },
    ],
  },
  async headers() {
    return [
      {
        // La route embed doit pouvoir être chargée en iframe depuis les domaines clients
        source: "/embed/:path*",
        headers: [
          { key: "Content-Security-Policy", value: "frame-ancestors *" },
        ],
      },
    ];
  },
};

export default nextConfig;
