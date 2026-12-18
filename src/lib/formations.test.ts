import { describe, expect, it } from "vitest";
import { documentLisible, salarieDuFichier } from "./formations";

const prof = { id: "a", estDirection: false, participe: true };

describe("documentLisible", () => {
  it("un salarié lit ses documents et le programme, jamais ceux des autres ni ceux de la direction", () => {
    expect(documentLisible({ type: "CONVOCATION", userId: "a" }, prof)).toBe(true);
    expect(documentLisible({ type: "CONVOCATION", userId: "b" }, prof)).toBe(false);
    expect(documentLisible({ type: "ATTESTATION", userId: "b" }, prof)).toBe(false);
    expect(documentLisible({ type: "PROGRAMME", userId: null }, prof)).toBe(true);
    expect(documentLisible({ type: "PROGRAMME", userId: null }, { ...prof, participe: false })).toBe(false);
    expect(documentLisible({ type: "ADMINISTRATIF", userId: null }, prof)).toBe(false);
  });
  it("la direction lit tout", () => {
    expect(documentLisible({ type: "ADMINISTRATIF", userId: null }, { id: "d", estDirection: true, participe: false })).toBe(true);
  });
});

describe("salarieDuFichier", () => {
  const equipe = [
    { nom: "Brouard", prenom: "Alice" },
    { nom: "Duran", prenom: "Jean-Paul" },
    { nom: "Martin", prenom: "Zoé" },
    { nom: "Martin", prenom: "Léa" },
  ];
  it("reconnaît le salarié au nom de famille, le prénom départageant les homonymes", () => {
    expect(salarieDuFichier("Convocation_EPI_12-02-2027_Alice_BROUARD.pdf", equipe)?.prenom).toBe("Alice");
    expect(salarieDuFichier("Attestation DURAN Jean-Paul.pdf", equipe)?.nom).toBe("Duran");
    expect(salarieDuFichier("Convocation Lea MARTIN.pdf", equipe)?.prenom).toBe("Léa");
    expect(salarieDuFichier("Convocation MARTIN.pdf", equipe)).toBeNull();
    expect(salarieDuFichier("Convocation collective.pdf", equipe)).toBeNull();
  });
});
