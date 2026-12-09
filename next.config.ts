import type { NextConfig } from "next";

// Identifiant de cette version de l'appli, gravé dans le code envoyé au navigateur et dans le
// serveur : une page ouverte avant une mise à jour le compare à /api/version pour se recharger.
const VERSION_APPLI = process.env.VERCEL_DEPLOYMENT_ID ?? process.env.VERCEL_GIT_COMMIT_SHA ?? String(Date.now());

const nextConfig: NextConfig = {
  env: { NEXT_PUBLIC_VERSION_APPLI: VERSION_APPLI },
  experimental: {
    serverActions: {
      // Un peu au-dessus de la limite de 10 Mo appliquée aux pièces jointes (frais/identite) :
      // cette limite couvre le corps multipart entier, pas juste le fichier.
      bodySizeLimit: "11mb",
    },
    // Une page préparée à l'avance (souris posée sur un lien, doigt sur une tuile) reste
    // utilisable 30 secondes au lieu de 5 minutes : assez pour le clic qui suit, sans jamais
    // montrer des données vieilles de plusieurs minutes.
    staleTimes: { static: 30 },
  },
  async redirects() {
    return [{ source: "/reglement-interieur", destination: "/documents-ecole/reglement-interieur", permanent: false }];
  },
  async headers() {
    return [
      {
        // En-têtes de sécurité de toutes les pages : l'appli ne peut pas être affichée dans
        // le cadre d'un autre site (anti-« clickjacking »), le navigateur ne devine pas le
        // type des fichiers servis, et l'adresse des pages n'est pas transmise aux autres sites.
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=(), payment=()" },
          { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
        ],
      },
      {
        // Le service worker des notifications : jamais mis en cache, pour que chaque
        // téléphone récupère tout de suite la dernière version.
        source: "/sw.js",
        headers: [
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Content-Security-Policy", value: "default-src 'self'; script-src 'self'" },
        ],
      },
    ];
  },
};

export default nextConfig;
