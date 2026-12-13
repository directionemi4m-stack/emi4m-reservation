import { db } from "@/lib/db";
import { TYPES_SACEM } from "@/lib/programmes";
import { infosDeclaration, infosManquantes } from "@/lib/declarationSacem";
import type { EvenementReleve } from "@/lib/recapSacemPdf";
import type { DeclarationVue } from "@/components/sacem/DeclarationSacem";

// Aujourd'hui à minuit UTC, pour repérer les représentations passées.
export const debutDuJour = () => {
  const m = new Date();
  return new Date(Date.UTC(m.getUTCFullYear(), m.getUTCMonth(), m.getUTCDate()));
};
const enEuros = (c: number | null) => (c == null ? "" : (c / 100).toFixed(2).replace(".", ",").replace(",00", ""));

// La déclaration telle qu'affichée et complétée à l'écran (page SACEM, page de l'événement).
export function vueDeclaration(
  e: Parameters<typeof infosDeclaration>[0] & { id: string; date: Date; inscriptions: unknown[]; sacemEnvoyeeLe: Date | null; sacemUrl: string | null },
  aujourdHui: Date
): DeclarationVue {
  const passe = e.date < aujourdHui;
  return {
    id: e.id,
    passe,
    aUnProgramme: e.inscriptions.length > 0,
    entreePayante: e.sacemEntreePayante,
    tarifs: e.sacemTarifs ?? "",
    entrees: e.sacemEntrees?.toString() ?? "",
    jauge: e.sacemJauge?.toString() ?? "",
    recettes: enEuros(e.sacemRecettesCentimes),
    recettesAnnexes: enEuros(e.sacemRecettesAnnexesCentimes),
    depenses: enEuros(e.sacemDepensesCentimes),
    envoyeeLe: e.sacemEnvoyeeLe ? e.sacemEnvoyeeLe.toLocaleDateString("fr-FR", { timeZone: "Europe/Paris" }) : null,
    url: e.sacemUrl,
    manquantes: passe || e.sacemEnvoyeeLe ? infosManquantes(infosDeclaration(e)) : [],
  };
}

// Les représentations d'une période (heures musicales, concerts, auditions, autres) avec
// les œuvres jouées à chaque passage, dans l'ordre du programme.
export async function evenementsSacem(debut: Date, fin: Date) {
  return db.evenementSaison.findMany({
    where: { type: { in: [...TYPES_SACEM] }, date: { gte: debut, lt: fin } },
    orderBy: [{ date: "asc" }, { heureDebutMinutes: "asc" }],
    include: {
      lieu: true,
      inscriptions: {
        orderBy: [{ ordre: "asc" }, { creeLe: "asc" }],
        include: { morceaux: { orderBy: { ordre: "asc" } }, prof: { select: { prenom: true, nom: true } } },
      },
    },
  });
}

export type EvenementSacem = Awaited<ReturnType<typeof evenementsSacem>>[number];

export function versReleve(e: EvenementSacem): EvenementReleve {
  return {
    titre: e.titre,
    type: e.type,
    date: e.date,
    heureDebutMinutes: e.heureDebutMinutes,
    commune: e.lieu?.nom ?? null,
    lieuPrecis: e.lieuPrecis,
    passages: e.inscriptions.map((i) => ({
      interpretes: `${i.eleveNom} (${i.instrument.toLocaleLowerCase("fr")})`,
      morceaux: i.morceaux,
      programmeLibre: i.programme,
    })),
  };
}

// Période demandée (« 2026-09-01 »…), par défaut la saison en cours ; la fin est incluse.
export function lirePeriode(debutTexte: string | null | undefined, finTexte: string | null | undefined, saison: number) {
  const date = (t: string | null | undefined) => (t && /^\d{4}-\d{2}-\d{2}$/.test(t) ? new Date(`${t}T00:00:00.000Z`) : null);
  const debut = date(debutTexte) ?? new Date(Date.UTC(saison, 8, 1));
  const finIncluse = date(finTexte) ?? new Date(Date.UTC(saison + 1, 7, 31));
  return { debut, finIncluse, fin: new Date(finIncluse.getTime() + 86400000) };
}
