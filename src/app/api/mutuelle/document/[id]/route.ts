import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { documentDossier } from "@/lib/mutuelleServeur";

// Le bulletin d'affiliation (pré-rempli, puis signé) ou la demande de dispense d'un dossier
// mutuelle : pour la direction, ou pour le salarié concerné.
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session?.user) return new NextResponse("Non connecté.", { status: 401 });
  const { id } = await params;
  const d = await db.dossierMutuelle.findUnique({ where: { id }, select: { userId: true } });
  if (!d || (session.user.role !== "ADMIN" && d.userId !== session.user.id)) return new NextResponse("Introuvable.", { status: 404 });
  const version = new URL(request.url).searchParams.get("version");
  const doc = await documentDossier(id, version === "dispense" ? "DISPENSE" : version === "bulletin" ? "AFFILIATION" : undefined);
  if (!doc) return new NextResponse("Pas de document pour ce dossier.", { status: 404 });
  return new NextResponse(Buffer.from(doc.pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(doc.nomFichier)}`,
      "Cache-Control": "no-store",
    },
  });
}
