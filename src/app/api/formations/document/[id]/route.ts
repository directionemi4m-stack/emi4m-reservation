import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { enFlux } from "@/lib/flux";
import { documentLisible } from "@/lib/formations";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session?.user) return new Response("Non autorisé", { status: 401 });

  const { id } = await params;
  const doc = await db.documentFormation.findUnique({ where: { id }, select: { type: true, userId: true, formationId: true, contenu: true, nomFichier: true } });
  if (!doc) return new Response("Introuvable", { status: 404 });
  const participe = (await db.documentFormation.count({ where: { formationId: doc.formationId, userId: session.user.id } })) > 0;
  if (!documentLisible(doc, { id: session.user.id, estDirection: session.user.role === "ADMIN" && !session.user.impersonation, participe })) return new Response("Introuvable", { status: 404 });

  return new Response(enFlux(doc.contenu), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(doc.nomFichier)}`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
    },
  });
}
