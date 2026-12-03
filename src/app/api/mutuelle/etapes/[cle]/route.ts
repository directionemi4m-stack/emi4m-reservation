import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";

// Le fichier déposé pour une pièce employeur du dossier mutuelle (direction seulement).
export async function GET(_request: Request, { params }: { params: Promise<{ cle: string }> }) {
  const session = await auth();
  if (session?.user?.role !== "ADMIN") return new NextResponse("Introuvable.", { status: 404 });
  const { cle } = await params;
  const e = await db.etapeMutuelle.findUnique({ where: { cle } });
  if (!e?.contenu) return new NextResponse("Introuvable.", { status: 404 });
  return new NextResponse(Buffer.from(e.contenu), {
    headers: {
      "Content-Type": e.mimeType ?? "application/pdf",
      "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(e.nomFichier ?? "document.pdf")}`,
      "Cache-Control": "no-store",
    },
  });
}
