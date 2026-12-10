import { describe, expect, it } from "vitest";
import { dateEvenement, oeuvresPubliques } from "./pagePublique";

describe("page publique d'un événement", () => {
  it("liste les œuvres dans l'ordre, sans doublon ni nom d'élève", () => {
    const o = oeuvresPubliques([
      { morceaux: [{ titre: "Le Parrain", compositeur: "Nino Rota", arrangeur: null }] },
      { morceaux: [{ titre: "le parrain ", compositeur: "Nino  Rota", arrangeur: null }, { titre: "Havana", compositeur: "Camila Cabello", arrangeur: null }] },
    ]);
    expect(o.map((x) => x.titre)).toEqual(["Le Parrain", "Havana"]);
  });
  it("écrit la date et l'heure à la française", () => {
    expect(dateEvenement(new Date("2026-12-16T00:00:00Z"), 1050)).toBe("Mercredi 16 décembre 2026 à 17h30");
    expect(dateEvenement(new Date("2026-12-16T00:00:00Z"), 1080)).toBe("Mercredi 16 décembre 2026 à 18h");
    expect(dateEvenement(new Date("2026-12-16T00:00:00Z"), null)).toBe("Mercredi 16 décembre 2026");
  });
});

describe("inscription sans détail des œuvres", () => {
  it("reprend le résumé saisi", () => {
    expect(oeuvresPubliques([{ morceaux: [], programme: "Menuet (Bach)" }])).toEqual([{ titre: "Menuet (Bach)", compositeur: "", arrangeur: null }]);
  });
});
