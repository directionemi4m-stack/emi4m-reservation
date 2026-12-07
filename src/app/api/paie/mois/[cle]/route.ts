import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { lireCleMois } from "@/lib/paie";
import { creerZip } from "@/lib/zip";

export const maxDuration = 60;

// Tous les bulletins d'un mois, en ZIP (direction seulement).
export async function GET(_request: Request, { params }: { params: Promise<{ cle: string }> }) {
  const session = await auth();
  if (session?.user?.role !== "ADMIN") return new NextResponse("Introuvable.", { status: 404 });
  const { cle } = await params;
  const mois = lireCleMois(cle);
  if (!mois) return new NextResponse("Introuvable.", { status: 404 });
  const bulletins = await db.bulletinPaie.findMany({ where: { mois, salarieId: { not: null } }, orderBy: [{ nom: "asc" }, { prenom: "asc" }], select: { contenu: true, nomFichier: true } });
  if (!bulletins.length) return new NextResponse("Aucun bulletin pour ce mois.", { status: 404 });
  const zip = creerZip(bulletins.map((b) => ({ chemin: b.nomFichier, contenu: b.contenu })));
  return new NextResponse(Buffer.from(zip), {
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(`Bulletins_paie_${cle}.zip`)}`,
      "Cache-Control": "no-store",
    },
  });
}
