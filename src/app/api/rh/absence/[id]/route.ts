import { db } from "@/lib/db";
import { autorise, introuvable, reponsePdf } from "@/lib/rhPdfServeur";

// Arrêt de travail ou justificatif : la direction, ou le salarié concerné.
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const a = await db.absenceSalarie.findUnique({ where: { id }, select: { pdf: true, nomFichier: true, salarie: { select: { userId: true } } } });
  if (!a?.pdf || !(await autorise(a.salarie.userId, true))) return introuvable();
  return reponsePdf(a.pdf, a.nomFichier ?? "Arrêt de travail.pdf");
}
