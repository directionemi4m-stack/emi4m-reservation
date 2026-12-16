import { describe, expect, it } from "vitest";
import { extensionBureau, grouperParAnnee, lisibleParTous, nomFichierCompteRendu } from "./comptesRendus";

const j = (t: string) => new Date(`${t}T00:00:00.000Z`);
const ZIP = new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0]);
const OLE = new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0]);

describe("grouperParAnnee", () => {
  it("classe par année scolaire récente d'abord, puis par type, puis par date", () => {
    const r = grouperParAnnee([
      { id: "a", type: "REUNION" as const, annee: 2025, date: j("2025-10-01") },
      { id: "b", type: "REUNION" as const, annee: 2026, date: j("2026-09-05") },
      { id: "c", type: "REUNION" as const, annee: 2026, date: j("2026-12-01") },
      { id: "d", type: "BILAN_PROJET" as const, annee: 2025, date: j("2026-09-20") }, // écrit à la rentrée suivante
    ]);
    expect(r.map((x) => x.annee)).toEqual([2026, 2025]);
    expect(r[0].groupes.map((g) => g.documents.map((d) => d.id))).toEqual([["c", "b"]]);
    expect(r[1].groupes.map((g) => [g.type, g.documents[0].id])).toEqual([["BILAN_PROJET", "d"], ["REUNION", "a"]]);
  });
});

describe("qui peut lire", () => {
  it("ouvre les bilans et les réunions d'équipe à tous, garde les partenaires pour la direction", () => {
    expect(lisibleParTous("BILAN_PROJET")).toBe(true);
    expect(lisibleParTous("REUNION")).toBe(true);
    expect(lisibleParTous("REUNION_PARTENAIRE")).toBe(false);
  });
});

describe("fichiers", () => {
  it("n'accepte que les formats de bureautique, contenu vérifié", () => {
    expect(extensionBureau("Bilan.DOCX", ZIP)).toBe("docx");
    expect(extensionBureau("vieux.doc", OLE)).toBe("doc");
    expect(extensionBureau("faux.docx", OLE)).toBeNull();
    expect(extensionBureau("page.html", ZIP)).toBeNull();
    expect(extensionBureau("sans-extension", ZIP)).toBeNull();
  });

  it("nomme le fichier par date et titre, sans caractère interdit", () => {
    expect(nomFichierCompteRendu({ date: j("2026-06-20"), titre: "Projet CHAM : bilan 1/2", extension: "pdf" })).toBe("2026-06-20 Projet CHAM - bilan 1-2.pdf");
  });
});
