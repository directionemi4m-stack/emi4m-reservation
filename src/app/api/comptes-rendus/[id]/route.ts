import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { mimeCompteRendu } from "@/lib/comptesRendus";

const MORCEAU = 256 * 1024;

// Un bilan ou un compte rendu, pour tout salarié connecté : un PDF s'affiche, un fichier
// Word ou Excel se télécharge.
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session?.user) return new Response("Non autorisé", { status: 401 });

  const { id } = await params;
  const doc = await db.compteRendu.findUnique({ where: { id }, select: { contenu: true, extension: true, nomFichier: true } });
  if (!doc) return new Response("Introuvable", { status: 404 });

  // Envoyé en flux : l'hébergement refuse une réponse d'un bloc de plus de 4,5 Mo.
  const octets = new Uint8Array(doc.contenu);
  let position = 0;
  const flux = new ReadableStream<Uint8Array>({
    pull(controleur) {
      if (position >= octets.length) return controleur.close();
      controleur.enqueue(octets.slice(position, position + MORCEAU));
      position += MORCEAU;
    },
  });
  return new Response(flux, {
    headers: {
      "Content-Type": mimeCompteRendu(doc.extension),
      "Content-Disposition": `${doc.extension === "pdf" ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(doc.nomFichier)}`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-cache",
    },
  });
}
