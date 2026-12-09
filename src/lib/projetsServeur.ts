import { db } from "@/lib/db";
import { totalDocument } from "@/lib/devis";
import { alerteEcheance, alertesSubvention, bilanProjet, type Alerte, type StatutSubvention } from "@/lib/projets";

export function aujourdHuiUTC() {
  const m = new Date();
  return new Date(Date.UTC(m.getUTCFullYear(), m.getUTCMonth(), m.getUTCDate()));
}

// Ce dont le bilan et les alertes d'un projet ont besoin (les pages en chargent davantage).
interface ProjetPourSynthese {
  statut: string;
  depensesPrevuesCentimes: number | null;
  recettesPrevuesCentimes: number | null;
  factures: { montantCentimes: number | null; payeeLe: Date | null }[];
  devisRecus: { montantCentimes: number | null; statut: string; factureId: string | null }[];
  facturesEmises: { payeeLe: Date | null; lignes: { quantite: number; prixUnitaireCentimes: number }[] }[];
  subventions: {
    financeur: string;
    statut: StatutSubvention;
    dateLimite: Date | null;
    demandeCentimes: number | null;
    accordeCentimes: number | null;
    bilanAvant: Date | null;
    bilanRenduLe: Date | null;
    versements: { montantCentimes: number }[];
  }[];
  echeances: { libelle: string; date: Date; faiteLe: Date | null }[];
}

export function syntheseProjet(p: ProjetPourSynthese, aujourdHui: Date) {
  const subventions = p.subventions.map((s) => ({ ...s, verseCentimes: s.versements.reduce((t, v) => t + v.montantCentimes, 0) }));
  const bilan = bilanProjet({
    depensesPrevuesCentimes: p.depensesPrevuesCentimes,
    recettesPrevuesCentimes: p.recettesPrevuesCentimes,
    factures: p.factures.map((f) => ({ montantCentimes: f.montantCentimes, payee: !!f.payeeLe })),
    devisSignesNonFactures: p.devisRecus.filter((d) => d.statut === "SIGNE" && !d.factureId),
    facturesEmises: p.facturesEmises.map((f) => ({ totalCentimes: totalDocument(f.lignes), payee: !!f.payeeLe })),
    subventions,
  });
  const alertes: Alerte[] =
    p.statut === "ABANDONNE"
      ? []
      : [
          ...subventions.flatMap((s) => alertesSubvention(s, aujourdHui)),
          ...p.echeances.flatMap((e) => alerteEcheance(e, aujourdHui) ?? []),
        ];
  return { bilan, alertes };
}

// Tous les projets, avec leur bilan et ce qui demande une action.
export async function projetsAvecBilan() {
  const aujourdHui = aujourdHuiUTC();
  const projets = await db.projet.findMany({
    orderBy: [{ debut: { sort: "desc", nulls: "last" } }, { creeLe: "desc" }],
    include: {
      factures: { select: { montantCentimes: true, payeeLe: true } },
      devisRecus: { select: { montantCentimes: true, statut: true, factureId: true } },
      facturesEmises: { select: { payeeLe: true, lignes: { select: { quantite: true, prixUnitaireCentimes: true } } } },
      subventions: { include: { versements: { select: { montantCentimes: true } } } },
      echeances: { select: { libelle: true, date: true, faiteLe: true } },
      _count: { select: { documents: true, evenements: true } },
    },
  });
  return projets.map((p) => ({ ...p, ...syntheseProjet(p, aujourdHui) }));
}

// Pour la tuile d'accueil : projets en cours, et échéances (subventions et libres) proches
// ou dépassées.
export async function etatProjets(): Promise<{ alertes: number; actifs: number }> {
  const aujourdHui = aujourdHuiUTC();
  const [subventions, echeances, actifs] = await Promise.all([
    db.subventionProjet.findMany({
      where: { projet: { statut: { not: "ABANDONNE" } }, statut: { in: ["A_DEPOSER", "ACCORDEE"] } },
      select: { financeur: true, statut: true, dateLimite: true, accordeCentimes: true, bilanAvant: true, bilanRenduLe: true },
    }),
    db.echeanceProjet.findMany({ where: { faiteLe: null, projet: { statut: { not: "ABANDONNE" } } }, select: { libelle: true, date: true, faiteLe: true } }),
    db.projet.count({ where: { statut: { in: ["PREPARATION", "EN_COURS"] } } }),
  ]);
  const alertes =
    subventions.flatMap((s) => alertesSubvention({ ...s, verseCentimes: 0 }, aujourdHui)).length +
    echeances.filter((e) => alerteEcheance(e, aujourdHui)).length;
  return { alertes, actifs };
}
