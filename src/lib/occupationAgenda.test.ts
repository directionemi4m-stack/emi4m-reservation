import { describe, expect, it } from "vitest";
import { dateCouverteParAgenda, heureDe, plagesDesCours, plagesNonCouvertes } from "./occupationAgenda";

const cours = (heureDebutMinutes: number, dureeMinutes: number, salleId = "bartok", profId = "mb") => ({
  profId,
  salleId,
  jourSemaine: "LUNDI" as const,
  heureDebutMinutes,
  dureeMinutes,
});

describe("plagesDesCours", () => {
  it("regroupe les cours qui se suivent dans la même salle", () => {
    expect(plagesDesCours([cours(900, 30), cours(870, 30), cours(930, 30)])).toEqual([
      { profId: "mb", salleId: "bartok", jourSemaine: "LUNDI", debut: 870, fin: 960 },
    ]);
  });

  it("sépare les cours interrompus, ou dans une autre salle", () => {
    expect(plagesDesCours([cours(870, 30), cours(930, 30), cours(900, 30, "debussy")])).toHaveLength(3);
  });
});

describe("plagesNonCouvertes", () => {
  const plage = { profId: "mb", salleId: "bartok", jourSemaine: "LUNDI" as const, debut: 870, fin: 960 };
  const resa = (profId: string, debut: number, fin: number) => ({
    profId,
    salleId: "bartok",
    jourSemaine: "LUNDI" as const,
    heureDebut: heureDe(debut),
    heureFin: heureDe(fin),
  });

  it("cache une plage déjà réservée à l'année dans la même salle", () => {
    expect(plagesNonCouvertes([plage], [resa("mb", 855, 990)])).toEqual([]);
    expect(plagesNonCouvertes([plage], [resa("collegue", 855, 990)])).toEqual([]);
  });

  it("garde la partie non réservée, si elle dure au moins un quart d'heure", () => {
    expect(plagesNonCouvertes([plage], [resa("mb", 870, 930)])).toEqual([{ ...plage, debut: 930, fin: 960 }]);
    expect(plagesNonCouvertes([plage], [resa("mb", 870, 955)])).toEqual([]);
  });
});

describe("dateCouverteParAgenda", () => {
  const aujourdHui = new Date("2026-12-19T10:00:00Z");
  it("couvre l'année scolaire en cours jusqu'au 3 juillet", () => {
    expect(dateCouverteParAgenda(new Date("2027-03-15T00:00:00Z"), aujourdHui)).toBe(true);
    expect(dateCouverteParAgenda(new Date("2027-07-03T00:00:00Z"), aujourdHui)).toBe(true);
    expect(dateCouverteParAgenda(new Date("2027-07-05T00:00:00Z"), aujourdHui)).toBe(false);
    expect(dateCouverteParAgenda(new Date("2027-09-13T00:00:00Z"), aujourdHui)).toBe(false);
  });
});
