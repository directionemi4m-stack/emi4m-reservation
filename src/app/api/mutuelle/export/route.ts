import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { archiveCourtier } from "@/lib/mutuelleServeur";

export const maxDuration = 60;

// L'archive ZIP des pièces à envoyer au courtier (direction seulement).
export async function GET() {
  const session = await auth();
  if (session?.user?.role !== "ADMIN") return new NextResponse("Introuvable.", { status: 404 });
  const { zip, nomFichier } = await archiveCourtier();
  return new NextResponse(Buffer.from(zip), {
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(nomFichier)}`,
      "Cache-Control": "no-store",
    },
  });
}
