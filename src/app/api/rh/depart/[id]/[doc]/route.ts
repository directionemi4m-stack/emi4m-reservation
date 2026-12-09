import { db } from "@/lib/db";
import { lireCoordonnees } from "@/lib/coordonneesServeur";
import { genererAccuseDemission, genererCertificatTravail } from "@/lib/rhPdf";
import { autorise, introuvable, reponsePdf } from "@/lib/rhPdfServeur";

// Documents d'un départ (direction seulement) : la lettre déposée, l'accusé de réception d'une
// démission, le certificat de travail.
export async function GET(_request: Request, { params }: { params: Promise<{ id: string; doc: string }> }) {
  const { id, doc } = await params;
  if (!(await autorise(null, false))) return introuvable();
  const d = await db.departSalarie.findUnique({
    where: { id },
    select: {
      motif: true,
      notifieLe: true,
      dernierJour: true,
      preavisMois: true,
      preavisDispense: true,
      pdf: true,
      nomFichier: true,
      salarie: { select: { prenom: true, nom: true, sexe: true, poste: true, embaucheLe: true, dateNaissance: true } },
    },
  });
  if (!d) return introuvable();
  const qui = `${d.salarie.nom.toUpperCase()} ${d.salarie.prenom}`;
  if (doc === "lettre") return d.pdf ? reponsePdf(d.pdf, d.nomFichier ?? "Lettre.pdf") : introuvable();
  const c = await lireCoordonnees();
  if (doc === "accuse" && d.motif === "DEMISSION") return reponsePdf(await genererAccuseDemission(c, d), `Accusé de réception de démission - ${qui}.pdf`);
  if (doc === "certificat") return reponsePdf(await genererCertificatTravail(c, d), `Certificat de travail - ${qui}.pdf`);
  return introuvable();
}
