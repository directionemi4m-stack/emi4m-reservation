import { lireCoordonnees } from "@/lib/coordonneesServeur";
import { genererRegistrePersonnel } from "@/lib/rhPdf";
import { autorise, introuvable, reponsePdf } from "@/lib/rhPdfServeur";
import { aujourdHuiUTC, lignesRegistre } from "@/lib/rhServeur";

// Registre unique du personnel en PDF (direction seulement).
export async function GET() {
  if (!(await autorise(null, false))) return introuvable();
  const [c, lignes] = await Promise.all([lireCoordonnees(), lignesRegistre()]);
  return reponsePdf(await genererRegistrePersonnel(c, lignes.map((l) => l.ligne)), `Registre unique du personnel - ${aujourdHuiUTC().toISOString().slice(0, 10)}.pdf`);
}
