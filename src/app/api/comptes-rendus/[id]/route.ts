import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { mimeCompteRendu } from "@/lib/comptesRendus";
import { enFlux } from "@/lib/flux";

// Un bilan ou un compte rendu, pour tout salarié connecté : un PDF s'affiche, un fichier
// Word ou Excel se télécharge.
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session?.user) return new Response("Non autorisé", { status: 401 });

  const { id } = await params;
  const doc = await db.compteRendu.findUnique({ where: { id }, select: { contenu: true, extension: true, nomFichier: true } });
  if (!doc) return new Response("Introuvable", { status: 404 });

  return new Response(enFlux(doc.contenu), {
    headers: {
      "Content-Type": mimeCompteRendu(doc.extension),
      "Content-Disposition": `${doc.extension === "pdf" ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(doc.nomFichier)}`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-cache",
    },
  });
}
