import { db } from "@/lib/db";
import type { JourSemaine } from "@/generated/prisma/client";

// Les cours de l'emploi du temps d'un prof (agenda) qui ont une salle occupent cette salle
// chaque semaine de l'année scolaire : ils comptent dans le planning général et bloquent
// les autres réservations, comme une réservation à l'année saisie par la direction.

export interface CoursAvecSalle {
  profId: string;
  salleId: string;
  jourSemaine: JourSemaine;
  heureDebutMinutes: number;
  dureeMinutes: number;
}

export interface PlageAgenda {
  profId: string;
  salleId: string;
  jourSemaine: JourSemaine;
  debut: number; // minutes depuis minuit
  fin: number;
}

export interface ReservationAnnuelle {
  profId: string;
  salleId: string;
  jourSemaine: JourSemaine;
  heureDebut: Date; // heure sur le 1er janvier 1970 (UTC)
  heureFin: Date;
}

export const minutesDe = (heure: Date) => heure.getUTCHours() * 60 + heure.getUTCMinutes();
export const heureDe = (minutes: number) => new Date(Date.UTC(1970, 0, 1, Math.floor(minutes / 60), minutes % 60));

// Les cours qui se suivent sans interruption (même prof, même salle, même jour) forment
// une seule plage : 16h–16h30 puis 16h30–17h → 16h–17h.
export function plagesDesCours(cours: CoursAvecSalle[]): PlageAgenda[] {
  const tries = [...cours].sort(
    (a, b) =>
      a.profId.localeCompare(b.profId) ||
      a.salleId.localeCompare(b.salleId) ||
      a.jourSemaine.localeCompare(b.jourSemaine) ||
      a.heureDebutMinutes - b.heureDebutMinutes
  );
  const plages: PlageAgenda[] = [];
  for (const c of tries) {
    const fin = c.heureDebutMinutes + c.dureeMinutes;
    const derniere = plages.at(-1);
    if (
      derniere &&
      derniere.profId === c.profId &&
      derniere.salleId === c.salleId &&
      derniere.jourSemaine === c.jourSemaine &&
      c.heureDebutMinutes <= derniere.fin
    ) {
      derniere.fin = Math.max(derniere.fin, fin);
    } else {
      plages.push({ profId: c.profId, salleId: c.salleId, jourSemaine: c.jourSemaine, debut: c.heureDebutMinutes, fin });
    }
  }
  return plages;
}

// La salle est déjà affichée comme occupée là où une réservation à l'année existe (du
// même prof, ou d'un collègue avec qui il partage le cours) : on n'affiche que le reste
// de la plage, et seulement s'il dure au moins un quart d'heure (un cours qui finit à
// 20 h pour une salle réservée jusqu'à 19 h 55 ne fait pas un second bloc).
export const RESTE_MINIMUM = 15;

export function plagesNonCouvertes(plages: PlageAgenda[], reservations: ReservationAnnuelle[]): PlageAgenda[] {
  const resultat: PlageAgenda[] = [];
  for (const p of plages) {
    let morceaux: Array<[number, number]> = [[p.debut, p.fin]];
    for (const r of reservations) {
      if (r.salleId !== p.salleId || r.jourSemaine !== p.jourSemaine) continue;
      const [rd, rf] = [minutesDe(r.heureDebut), minutesDe(r.heureFin)];
      morceaux = morceaux.flatMap(([d, f]): Array<[number, number]> => {
        if (rf <= d || rd >= f) return [[d, f]];
        const restes: Array<[number, number]> = [];
        if (rd > d) restes.push([d, rd]);
        if (rf < f) restes.push([rf, f]);
        return restes;
      });
    }
    for (const [d, f] of morceaux) if (f - d >= RESTE_MINIMUM) resultat.push({ ...p, debut: d, fin: f });
  }
  return resultat;
}

// L'emploi du temps vaut pour l'année scolaire en cours, jusqu'au 3 juillet (comme les
// réservations à l'année) : il n'occupe pas les salles l'été ni les années suivantes.
export function dateCouverteParAgenda(date: Date, aujourdHui = new Date()): boolean {
  const debutAnnee = (d: Date) => (d.getUTCMonth() >= 8 ? d.getUTCFullYear() : d.getUTCFullYear() - 1);
  if (debutAnnee(date) !== debutAnnee(aujourdHui)) return false;
  const mois = date.getUTCMonth();
  if (mois === 7) return false; // août
  if (mois === 6 && date.getUTCDate() > 3) return false;
  return true;
}

// Plages d'emploi du temps occupant ces salles (hors celles déjà couvertes par une
// réservation à l'année du même prof).
export async function chargerPlagesAgenda(filtre: {
  salleIds: string[];
  jourSemaine?: JourSemaine;
  exclureProfId?: string;
  exclureCoursId?: string;
}) {
  if (filtre.salleIds.length === 0) return [];
  const cours = await db.creneauAgenda.findMany({
    where: {
      salleId: { in: filtre.salleIds },
      ...(filtre.jourSemaine ? { jourSemaine: filtre.jourSemaine } : {}),
      ...(filtre.exclureProfId ? { profId: { not: filtre.exclureProfId } } : {}),
      ...(filtre.exclureCoursId ? { id: { not: filtre.exclureCoursId } } : {}),
    },
    select: { profId: true, salleId: true, jourSemaine: true, heureDebutMinutes: true, dureeMinutes: true },
  });
  const avecSalle = cours.filter((c): c is CoursAvecSalle => c.salleId !== null);
  const reservations = await db.creneauRecurrent.findMany({
    where: { salleId: { in: filtre.salleIds }, actif: true },
    select: { profId: true, salleId: true, jourSemaine: true, heureDebut: true, heureFin: true },
  });
  return plagesNonCouvertes(plagesDesCours(avecSalle), reservations);
}
