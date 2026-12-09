import { db } from "@/lib/db";
import { autorise, introuvable, reponsePdf } from "@/lib/rhPdfServeur";

// Compte rendu d'entretien professionnel (direction seulement).
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const e = await db.entretienSalarie.findUnique({ where: { id }, select: { pdf: true, nomFichier: true } });
  if (!e?.pdf || !(await autorise(null, false))) return introuvable();
  return reponsePdf(e.pdf, e.nomFichier ?? "Entretien professionnel.pdf");
}
