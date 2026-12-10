import { auth } from "@/lib/auth";
import { db } from "@/lib/db";

// L'affiche d'un événement : publique quand la page de l'événement est publiée (Facebook
// et les autres réseaux viennent la chercher pour l'aperçu du lien), sinon réservée aux
// comptes de l'appli.
export async function GET(_requete: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const affiche = await db.afficheEvenement.findUnique({
    where: { evenementId: id },
    select: { contenu: true, evenement: { select: { pagePublique: true, titre: true } } },
  });
  if (!affiche) return new Response("Affiche introuvable", { status: 404 });
  const publique = affiche.evenement.pagePublique;
  if (!publique && !(await auth())?.user) return new Response("Affiche introuvable", { status: 404 });

  return new Response(Buffer.from(affiche.contenu), {
    headers: {
      "Content-Type": "image/jpeg",
      // L'adresse change à chaque nouvelle affiche (?v=…) : le cache peut durer.
      "Cache-Control": publique ? "public, max-age=86400" : "private, max-age=300",
    },
  });
}
