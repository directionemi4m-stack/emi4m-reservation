// Version de l'appli actuellement en ligne (cf. next.config.ts) : une page ouverte avant une
// mise à jour s'en sert pour se recharger avant que ses boutons ne visent l'ancienne version.
export function GET() {
  return Response.json({ version: process.env.NEXT_PUBLIC_VERSION_APPLI ?? "" }, { headers: { "Cache-Control": "no-store" } });
}
