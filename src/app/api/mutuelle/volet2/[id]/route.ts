import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { documentVolet2 } from "@/lib/volet2Serveur";

// Le volet 2 (ayants droit, options) d'un dossier mutuelle, rempli puis signé : pour la
// direction, ou pour le salarié concerné.
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session?.user) return new NextResponse("Non connecté.", { status: 401 });
  const { id } = await params;
  const d = await db.dossierMutuelle.findUnique({ where: { id }, select: { userId: true } });
  if (!d || (session.user.role !== "ADMIN" && d.userId !== session.user.id)) return new NextResponse("Introuvable.", { status: 404 });
  const doc = await documentVolet2(id);
  if (!doc) return new NextResponse("Pas de volet 2 pour ce dossier.", { status: 404 });
  return new NextResponse(Buffer.from(doc.pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(doc.nomFichier)}`,
      "Cache-Control": "no-store",
    },
  });
}
