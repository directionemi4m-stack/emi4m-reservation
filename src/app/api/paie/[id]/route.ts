import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";

// Un bulletin de paie : pour la direction, ou pour le salarié concerné.
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session?.user) return new NextResponse("Non connecté.", { status: 401 });
  const { id } = await params;
  const b = await db.bulletinPaie.findUnique({ where: { id }, select: { contenu: true, nomFichier: true, salarieId: true } });
  if (!b || (session.user.role !== "ADMIN" && b.salarieId !== session.user.id)) return new NextResponse("Introuvable.", { status: 404 });
  return new NextResponse(Buffer.from(b.contenu), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(b.nomFichier)}`,
      "Cache-Control": "no-store",
    },
  });
}
