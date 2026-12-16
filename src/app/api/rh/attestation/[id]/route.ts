import { db } from "@/lib/db";
import { autorise, introuvable, reponsePdf } from "@/lib/rhPdfServeur";

// Attestation de travail : la direction, et le salarié concerné pour la sienne.
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const a = await db.attestationTravail.findUnique({
    where: { id },
    select: { pdf: true, salarie: { select: { userId: true, nom: true, prenom: true } } },
  });
  if (!a || !(await autorise(a.salarie.userId, true))) return introuvable();
  return reponsePdf(a.pdf, `Attestation de travail - ${a.salarie.nom.toUpperCase()} ${a.salarie.prenom}.pdf`);
}
