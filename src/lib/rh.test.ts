import { describe, expect, it } from "vitest";
import {
  casierAnnee,
  chaines,
  dernierJourPropose,
  doitRappelerRH,
  echeancesSalarie,
  echeanceVisible,
  etatEtapes,
  etatRH,
  joursDansAnnee,
  preavisPropose,
  prochainBilan,
  prochainEntretien,
  repriseObligatoire,
  ruptureConventionnelleAuPlusTot,
  type SalariePourEcheances,
} from "./rh";

const d = (s: string) => new Date(`${s}T00:00:00.000Z`);
const iso = (x: Date | null) => x?.toISOString().slice(0, 10) ?? null;

describe("chaines d'arrêts", () => {
  it("réunit un arrêt et ses prolongations, jour après jour", () => {
    const c = chaines([
      { id: "b", type: "MALADIE", debut: d("2026-11-15"), fin: d("2026-12-15") },
      { id: "a", type: "MALADIE", debut: d("2026-10-16"), fin: d("2026-11-14") },
      { id: "c", type: "MALADIE", debut: d("2027-01-10"), fin: d("2027-01-12") },
    ]);
    expect(c).toHaveLength(2);
    expect(c[0]).toMatchObject({ ids: ["a", "b"], jours: 61 });
    expect(iso(c[0].fin)).toBe("2026-12-15");
  });
  it("ne réunit pas deux types différents", () => {
    expect(chaines([
      { id: "a", type: "MALADIE", debut: d("2026-10-01"), fin: d("2026-10-10") },
      { id: "b", type: "ACCIDENT_TRAVAIL", debut: d("2026-10-11"), fin: d("2026-10-20") },
    ])).toHaveLength(2);
  });
});

describe("visite de reprise", () => {
  it("suit l'article R4624-31", () => {
    expect(repriseObligatoire("MALADIE", 59)).toBe(false);
    expect(repriseObligatoire("MALADIE", 60)).toBe(true);
    expect(repriseObligatoire("ACCIDENT_TRAVAIL", 30)).toBe(true);
    expect(repriseObligatoire("ACCIDENT_TRAVAIL", 29)).toBe(false);
    expect(repriseObligatoire("MATERNITE", 1)).toBe(true);
    expect(repriseObligatoire("MALADIE_PRO", 3)).toBe(true);
    expect(repriseObligatoire("PATERNITE", 30)).toBe(false);
  });
});

it("compte les jours d'absence d'une année", () => {
  expect(joursDansAnnee({ debut: d("2026-12-20"), fin: d("2027-01-05") }, 2026)).toBe(12);
  expect(joursDansAnnee({ debut: d("2026-12-20"), fin: d("2027-01-05") }, 2027)).toBe(5);
  expect(joursDansAnnee({ debut: d("2026-12-20"), fin: d("2027-01-05") }, 2025)).toBe(0);
});

describe("préavis", () => {
  it("démission selon la convention ÉCLAT", () => {
    expect(preavisPropose("DEMISSION", "PROFESSEUR", null, d("2026-12-01"))).toBe(2);
    expect(preavisPropose("DEMISSION", "EMPLOYE", null, d("2026-12-01"))).toBe(1);
    expect(preavisPropose("DEMISSION", "CADRE", null, d("2026-12-01"))).toBe(3);
  });
  it("retraite : minimum légal selon l'ancienneté", () => {
    expect(preavisPropose("RETRAITE", "PROFESSEUR", d("2020-09-01"), d("2026-12-01"))).toBe(2);
    expect(preavisPropose("RETRAITE", "PROFESSEUR", d("2026-01-01"), d("2026-12-01"))).toBe(1);
    expect(preavisPropose("RETRAITE", "PROFESSEUR", d("2026-09-01"), d("2026-12-01"))).toBe(0);
  });
  it("pas de proposition pour une rupture conventionnelle", () => {
    expect(preavisPropose("RUPTURE_CONVENTIONNELLE", "PROFESSEUR", null, d("2026-12-01"))).toBeNull();
  });
  it("dernier jour : la veille du même quantième", () => {
    expect(iso(dernierJourPropose(d("2026-03-10"), 2))).toBe("2026-05-09");
    expect(iso(dernierJourPropose(d("2026-12-31"), 2))).toBe("2027-02-27");
    expect(iso(dernierJourPropose(d("2026-12-31"), 0))).toBe("2026-12-31");
  });
  it("rupture conventionnelle : rétractation puis homologation", () => {
    // Signée le mardi 1er décembre 2026 : rétractation jusqu'au mercredi 16, demande le 17,
    // 15 jours ouvrables (dimanches exclus) jusqu'au lundi 4 janvier, rupture le 5 au plus tôt ;
    // avec Noël et le jour de l'An fériés, jusqu'au mercredi 6, rupture le 7.
    expect(iso(ruptureConventionnelleAuPlusTot(d("2026-12-01")))).toBe("2027-01-05");
    expect(iso(ruptureConventionnelleAuPlusTot(d("2026-12-01"), new Set([d("2026-12-25").getTime(), d("2027-01-01").getTime()])))).toBe("2027-01-07");
  });
});

describe("état du salarié", () => {
  const auj = d("2026-12-09");
  it("absent pendant un arrêt validé", () => {
    const e = etatRH({ sortieLe: null }, [{ id: "a", type: "MALADIE", debut: d("2026-12-01"), fin: d("2026-12-20"), statut: "VALIDEE" }], null, auj);
    expect(e.etat).toBe("ABSENT");
    expect(iso(e.jusquAu)).toBe("2026-12-20");
  });
  it("un arrêt à valider ne compte pas encore", () => {
    expect(etatRH({ sortieLe: null }, [{ id: "a", type: "MALADIE", debut: d("2026-12-01"), fin: d("2026-12-20"), statut: "A_VALIDER" }], null, auj).etat).toBe("EN_POSTE");
  });
  it("préavis puis parti", () => {
    expect(etatRH({ sortieLe: null }, [], { dernierJour: d("2027-01-31") }, auj).etat).toBe("PREAVIS");
    expect(etatRH({ sortieLe: null }, [], { dernierJour: d("2026-11-30") }, auj).etat).toBe("PARTI");
  });
});

describe("entretiens", () => {
  it("le premier dans l'année d'embauche, puis tous les 4 ans", () => {
    expect(iso(prochainEntretien(d("2026-10-01"), []))).toBe("2027-10-01");
    expect(iso(prochainEntretien(d("2010-10-01"), [{ type: "PARCOURS", date: d("2024-03-15") }]))).toBe("2028-03-15");
    expect(prochainEntretien(null, [])).toBeNull();
  });
  it("bilan tous les 8 ans", () => {
    expect(iso(prochainBilan(d("2020-09-01"), []))).toBe("2028-09-01");
    expect(iso(prochainBilan(d("2010-09-01"), [{ type: "BILAN", date: d("2022-06-01") }]))).toBe("2030-06-01");
  });
});

it("casier B3 : un par année scolaire, avant le 1er novembre", () => {
  expect(casierAnnee(d("2026-09-15"), d("2026-12-09"))).toEqual({ avant: d("2026-11-01"), fait: true });
  expect(casierAnnee(d("2026-05-15"), d("2026-12-09")).fait).toBe(false);
  expect(iso(casierAnnee(null, d("2027-03-01")).avant)).toBe("2026-11-01");
});

describe("départ", () => {
  it("l'accusé de réception ne concerne que la démission ; cabinet et compte cochés par l'appli", () => {
    const e = etatEtapes({ motif: "FIN_CDD", etapesFaites: ["CLES"], cabinetPrevenuLe: new Date(), compteFermeLe: null });
    expect(e.some((x) => x.cle === "ACCUSE")).toBe(false);
    expect(e.find((x) => x.cle === "CABINET")?.fait).toBe(true);
    expect(e.find((x) => x.cle === "CLES")?.fait).toBe(true);
    expect(e.find((x) => x.cle === "COMPTE")?.fait).toBe(false);
    expect(etatEtapes({ motif: "FIN_CDD", etapesFaites: [], cabinetPrevenuLe: null, compteFermeLe: null }, true).some((x) => x.cle === "COMPTE")).toBe(false);
  });
});

describe("échéances", () => {
  const base: SalariePourEcheances = {
    id: "s1",
    prenom: "Léa",
    nom: "Martin",
    embaucheLe: d("2015-09-01"),
    sortieLe: null,
    typeContrat: "CDII",
    finContrat: null,
    finPeriodeEssai: null,
    titreSejourFin: null,
    casierVuLe: d("2026-09-10"),
    dateNaissance: d("1985-04-02"),
    nationalite: "Française",
    sexe: "F",
    poste: "Professeur de violon",
    entretiens: [{ type: "BILAN", date: d("2023-06-01") }],
    depart: null,
    aUnCompte: true,
  };
  const auj = d("2026-12-09");
  it("fiche complète et à jour : seulement les prochains entretiens", () => {
    const e = echeancesSalarie(base, auj);
    expect(e.map((x) => x.cle)).toEqual(["entretien:s1", "bilan:s1"]);
    expect(e.filter((x) => echeanceVisible(x, auj))).toHaveLength(0);
  });
  it("casier non vu, registre incomplet", () => {
    const e = echeancesSalarie({ ...base, casierVuLe: null, nationalite: null }, auj);
    const casier = e.find((x) => x.cle === "casier:s1")!;
    expect(echeanceVisible(casier, auj)).toBe(true); // 1er novembre passé
    expect(e.find((x) => x.cle === "registre:s1")?.texte).toContain("nationalité");
  });
  it("après le départ, seul le reste à faire du départ compte", () => {
    const e = echeancesSalarie({ ...base, depart: { motif: "DEMISSION", dernierJour: d("2026-11-30"), etapesFaites: [], cabinetPrevenuLe: null, compteFermeLe: null } }, auj);
    expect(e.map((x) => x.cle)).toEqual(["depart:s1"]);
  });
});

describe("rappels", () => {
  const e = { date: d("2026-12-31"), avance: 30, apres: true };
  it("au début de la prévenance, 7 jours avant, la veille, puis chaque semaine", () => {
    expect(doitRappelerRH(e, d("2026-11-30"), null)).toBe(false);
    expect(doitRappelerRH(e, d("2026-12-01"), null)).toBe(true);
    expect(doitRappelerRH(e, d("2026-12-10"), { date: e.date, rappelLe: d("2026-12-01") })).toBe(false);
    expect(doitRappelerRH(e, d("2026-12-24"), { date: e.date, rappelLe: d("2026-12-01") })).toBe(true);
    expect(doitRappelerRH(e, d("2026-12-26"), { date: e.date, rappelLe: d("2026-12-24") })).toBe(false);
    expect(doitRappelerRH(e, d("2026-12-30"), { date: e.date, rappelLe: d("2026-12-24") })).toBe(true);
    expect(doitRappelerRH(e, d("2027-01-01"), { date: e.date, rappelLe: d("2026-12-30") })).toBe(true);
    expect(doitRappelerRH(e, d("2027-01-04"), { date: e.date, rappelLe: d("2027-01-01") })).toBe(false);
    expect(doitRappelerRH(e, d("2027-01-08"), { date: e.date, rappelLe: d("2027-01-01") })).toBe(true);
  });
  it("jamais deux fois le même jour ; repart de zéro si la date change", () => {
    expect(doitRappelerRH(e, d("2026-12-24"), { date: e.date, rappelLe: d("2026-12-24") })).toBe(false);
    expect(doitRappelerRH(e, d("2026-12-24"), { date: d("2026-12-20"), rappelLe: d("2026-12-24") })).toBe(true);
  });
  it("une fin de période d'essai ne se rappelle plus une fois passée", () => {
    expect(doitRappelerRH({ ...e, apres: false }, d("2027-01-02"), { date: e.date, rappelLe: d("2026-12-30") })).toBe(false);
  });
});
