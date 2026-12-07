import { describe, expect, it } from "vitest";
import { DOCUMENTS, etatGroupe, lienActif, MON_DOSSIER, PARAMETRES, SECTIONS, sectionsPour } from "./navigation";

const tous = [...SECTIONS.flatMap((s) => s.liens), ...PARAMETRES];

describe("lienActif", () => {
  it("allume le lien le plus précis", () => {
    expect(lienActif("/frais", tous)).toBe("/frais");
    expect(lienActif("/presences/historique", tous)).toBe("/presences");
    expect(lienActif("/admin/parametres/salles", tous)).toBe("/admin/parametres/salles");
    expect(lienActif("/admin/parametres", tous)).toBe("/admin/parametres");
  });

  it("ne confond pas deux pages au début semblable", () => {
    expect(lienActif("/agenda", tous)).toBe("/agenda");
    expect(lienActif("/annuaire", tous)).toBe("/annuaire");
  });

  it("une page d'un regroupement allume le regroupement", () => {
    expect(lienActif("/frais/identite", tous)).toBe("/mon-dossier"); // et pas « Frais km »
    expect(lienActif("/mutuelle", tous)).toBe("/mon-dossier");
    expect(lienActif("/demandes", tous)).toBe("/mes-demandes");
    expect(lienActif("/documents-ecole/reglement-interieur", tous)).toBe("/documents-ecole");
    expect(lienActif("/securite", tous)).toBe("/documents-ecole");
    expect(lienActif("/mon-dossier", tous)).toBe("/mon-dossier");
  });
});

describe("sectionsPour", () => {
  it("ne montre les rubriques de la direction qu'à la direction", () => {
    expect(sectionsPour(false).some((s) => s.direction)).toBe(false);
    expect(sectionsPour(true).some((s) => s.direction)).toBe(true);
  });

  it("la direction n'a pas deux tuiles pour un même sujet", () => {
    const direction = sectionsPour(true).flatMap((s) => s.liens.map((l) => l.href));
    expect(direction).not.toContain("/mon-dossier");
    expect(direction).not.toContain("/mes-demandes");
    expect(direction).toContain("/admin/mutuelle");
    expect(direction).toContain("/frais"); // elle y choisit le prof dont elle gère les frais
    expect(sectionsPour(true).map((s) => s.titre)).toContain("Frais des profs");
    // Un prof garde tout.
    const prof = sectionsPour(false).flatMap((s) => s.liens.map((l) => l.href));
    expect(prof).toEqual(expect.arrayContaining(["/mon-dossier", "/mes-demandes"]));
    expect(sectionsPour(false).map((s) => s.titre)).toContain("Frais et dossier");
  });

  it("chaque page n'apparaît qu'une fois", () => {
    const hrefs = SECTIONS.flatMap((s) => s.liens.flatMap((l) => [l.href, ...(l.sousLiens ?? []).map((x) => x.href)]));
    expect(new Set(hrefs).size).toBe(hrefs.length);
  });
});

describe("etatGroupe", () => {
  it("additionne les pastilles et dit ce qui est à faire", () => {
    const e = etatGroupe(MON_DOSSIER, {
      "/contrats": { statut: "1 document à signer", pastille: 1 },
      "/mutuelle": { statut: "2 choses à faire", pastille: 2 },
      "/paie": { statut: "Dernier : novembre 2026" },
    });
    expect(e).toEqual({ pastille: 3, statut: "1 document à signer · 2 choses à faire" });
  });

  it("rien à faire : la description du regroupement", () => {
    expect(etatGroupe(DOCUMENTS, { "/securite": { statut: "Code alarme Lans" } })).toEqual({ pastille: undefined, statut: DOCUMENTS.description });
  });
});
