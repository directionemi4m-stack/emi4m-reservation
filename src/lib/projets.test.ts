import { describe, expect, it } from "vitest";
import { alerteEcheance, alertesSubvention, bilanProjet, dateARappeler, doitRappeler, nomDossierProjet } from "./projets";

const jour = (iso: string) => new Date(`${iso}T00:00:00.000Z`);
const base = { financeur: "Département", accordeCentimes: null, bilanAvant: null, bilanRenduLe: null, verseCentimes: 0 };

describe("alertesSubvention", () => {
  const auj = jour("2026-12-08");

  it("signale un dossier à déposer dans les quinze jours, ou en retard", () => {
    expect(alertesSubvention({ ...base, statut: "A_DEPOSER", dateLimite: jour("2026-12-20") }, auj)).toEqual([
      { texte: "Dossier Département avant le 20 déc.", enRetard: false },
    ]);
    expect(alertesSubvention({ ...base, statut: "A_DEPOSER", dateLimite: jour("2026-12-01") }, auj)[0].enRetard).toBe(true);
    expect(alertesSubvention({ ...base, statut: "A_DEPOSER", dateLimite: jour("2027-02-01") }, auj)).toEqual([]);
  });

  it("ne signale plus le dépôt une fois le dossier déposé", () => {
    expect(alertesSubvention({ ...base, statut: "DEPOSEE", dateLimite: jour("2026-12-01") }, auj)).toEqual([]);
  });

  it("signale le bilan à rendre d'une subvention accordée, jusqu'à ce qu'il soit rendu", () => {
    const s = { ...base, statut: "ACCORDEE" as const, dateLimite: null, bilanAvant: jour("2026-12-10") };
    expect(alertesSubvention(s, auj)).toHaveLength(1);
    expect(alertesSubvention({ ...s, bilanRenduLe: jour("2026-12-05") }, auj)).toEqual([]);
  });
});

describe("bilanProjet", () => {
  it("additionne dépenses, recettes facturées et subventions accordées", () => {
    const b = bilanProjet({
      depensesPrevuesCentimes: 300000,
      recettesPrevuesCentimes: null,
      factures: [
        { montantCentimes: 10000, payee: true },
        { montantCentimes: 5000, payee: false },
        { montantCentimes: null, payee: false },
      ],
      devisSignesNonFactures: [{ montantCentimes: 20000 }],
      facturesEmises: [
        { totalCentimes: 40000, payee: true },
        { totalCentimes: 10000, payee: false },
      ],
      subventions: [
        { statut: "ACCORDEE", demandeCentimes: 200000, accordeCentimes: 150000, verseCentimes: 75000 },
        { statut: "ACCORDEE", demandeCentimes: 30000, accordeCentimes: null, verseCentimes: 0 },
        { statut: "DEPOSEE", demandeCentimes: 50000, accordeCentimes: null, verseCentimes: 0 },
        { statut: "REFUSEE", demandeCentimes: 80000, accordeCentimes: null, verseCentimes: 0 },
      ],
    });
    expect(b.depenses).toBe(15000);
    expect(b.depensesReglees).toBe(10000);
    expect(b.depensesEngagees).toBe(20000);
    expect(b.facture).toBe(50000);
    expect(b.encaisse).toBe(40000);
    expect(b.subventionsAccordees).toBe(180000); // sans montant accordé : le montant demandé
    expect(b.subventionsDemandees).toBe(50000);
    expect(b.subventionsVersees).toBe(75000);
    expect(b.recettes).toBe(230000);
    expect(b.solde).toBe(230000 - 15000 - 20000);
    expect(b.facturesSansMontant).toBe(1);
  });
});

describe("nomDossierProjet", () => {
  it("retire les caractères interdits dans le Drive", () => {
    expect(nomDossierProjet("Le Chantoir : chœur / orchestre")).toBe("Le Chantoir chœur orchestre");
    expect(nomDossierProjet("  ")).toBe("Projet");
  });
});

describe("alerteEcheance", () => {
  const auj = jour("2026-12-09");
  it("signale une échéance proche ou dépassée, sauf si elle est faite", () => {
    expect(alerteEcheance({ libelle: "Envoyer la convention", date: jour("2026-12-15"), faiteLe: null }, auj)).toEqual({ texte: "Envoyer la convention avant le 15 déc.", enRetard: false });
    expect(alerteEcheance({ libelle: "Réunion", date: jour("2026-12-01"), faiteLe: null }, auj)?.enRetard).toBe(true);
    expect(alerteEcheance({ libelle: "Réunion", date: jour("2026-12-01"), faiteLe: jour("2026-12-01") }, auj)).toBeNull();
    expect(alerteEcheance({ libelle: "Bilan", date: jour("2027-03-01"), faiteLe: null }, auj)).toBeNull();
  });
});

describe("doitRappeler", () => {
  const date = jour("2026-12-20");
  it("rappelle 7 jours avant, pas plus tôt", () => {
    expect(doitRappeler(date, jour("2026-12-12"), null)).toBe(false);
    expect(doitRappeler(date, jour("2026-12-13"), null)).toBe(true);
  });
  it("puis seulement la veille", () => {
    expect(doitRappeler(date, jour("2026-12-14"), jour("2026-12-13"))).toBe(false);
    expect(doitRappeler(date, jour("2026-12-19"), jour("2026-12-13"))).toBe(true);
    expect(doitRappeler(date, jour("2026-12-20"), jour("2026-12-19"))).toBe(false);
  });
  it("une fois en retard, tous les 3 jours", () => {
    expect(doitRappeler(date, jour("2026-12-21"), jour("2026-12-19"))).toBe(false);
    expect(doitRappeler(date, jour("2026-12-22"), jour("2026-12-19"))).toBe(true);
    expect(doitRappeler(date, jour("2026-12-24"), jour("2026-12-22"))).toBe(false);
    expect(doitRappeler(date, jour("2026-12-25"), jour("2026-12-22"))).toBe(true);
  });
  it("jamais deux fois le même jour", () => {
    expect(doitRappeler(date, jour("2026-12-13"), jour("2026-12-13"))).toBe(false);
  });
  it("repart de zéro si la date a été repoussée", () => {
    expect(doitRappeler(jour("2027-01-15"), jour("2027-01-09"), jour("2026-12-19"))).toBe(true);
  });
  it("une échéance découverte la veille est rappelée tout de suite", () => {
    expect(doitRappeler(date, jour("2026-12-19"), null)).toBe(true);
  });
});

describe("dateARappeler", () => {
  const s = { financeur: "DRAC", dateLimite: jour("2027-01-10"), bilanAvant: jour("2027-06-30"), bilanRenduLe: null };
  it("le dépôt tant que le dossier n'est pas déposé, puis le bilan une fois accordée", () => {
    expect(dateARappeler({ ...s, statut: "A_DEPOSER" })?.date).toEqual(jour("2027-01-10"));
    expect(dateARappeler({ ...s, statut: "DEPOSEE" })).toBeNull();
    expect(dateARappeler({ ...s, statut: "ACCORDEE" })?.date).toEqual(jour("2027-06-30"));
    expect(dateARappeler({ ...s, statut: "ACCORDEE", bilanRenduLe: jour("2027-06-01") })).toBeNull();
  });
});
