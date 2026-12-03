import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";

// Une pièce d'un dossier mutuelle (RIB, attestation…) : pour la direction, ou pour le
// salarié concerné.
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session?.user) return new NextResponse("Non connecté.", { status: 401 });
  const { id } = await params;
  const p = await db.pieceMutuelle.findUnique({ where: { id }, include: { dossier: { select: { userId: true } } } });
  if (!p || (session.user.role !== "ADMIN" && p.dossier.userId !== session.user.id)) return new NextResponse("Introuvable.", { status: 404 });
  return new NextResponse(Buffer.from(p.contenu), {
    headers: {
      "Content-Type": p.mimeType,
      "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(p.nomFichier)}`,
      "Cache-Control": "no-store",
    },
  });
}
