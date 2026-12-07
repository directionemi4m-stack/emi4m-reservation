import { describe, expect, it } from "vitest";
import { cleMois, decouper, identiteDansTexte, libelleMois, lireCleMois, moisDepuisTexte, moisPrecedent, nomFichierBulletin, parAnnee, trouverSalarie } from "./paie";

const salaries = [
  { id: "j", nom: "Rival", prenom: "Jeanne" },
  { id: "m", nom: "Genay", prenom: "Marie-Bénédicte" },
  { id: "c", nom: "Replat", prenom: "Charlotte" },
  { id: "n", nom: "Bercovitz", prenom: "Nicolas" },
];
const nov = new Date(Date.UTC(2026, 10, 1));

describe("mois", () => {
  it("clé et libellé", () => {
    expect(cleMois(nov)).toBe("2026-11");
    expect(lireCleMois("2026-11")?.getTime()).toBe(nov.getTime());
    expect(lireCleMois("2026-13")).toBeNull();
    expect(libelleMois(nov)).toBe("novembre 2026");
    expect(cleMois(moisPrecedent(new Date(Date.UTC(2027, 0, 5))))).toBe("2026-12");
  });

  it("lu dans le bulletin : la période passe avant la date de paiement", () => {
    expect(cleMois(moisDepuisTexte("Paiement le 02/12/2026 Période du 01/11/2026 au 30/11/2026")!)).toBe("2026-11");
    expect(cleMois(moisDepuisTexte("du 01/11/26 au 30/11/26")!)).toBe("2026-11");
    expect(cleMois(moisDepuisTexte("BULLETIN DE PAIE   Période : Novembre 2026")!)).toBe("2026-11");
    expect(cleMois(moisDepuisTexte("Salaire de décembre 2026")!)).toBe("2026-12");
    expect(moisDepuisTexte("Aucune date ici")).toBeNull();
  });
});

describe("salarié", () => {
  it("nom puis prénom, ou l'inverse, sans tenir compte des accents ni des tirets", () => {
    expect(trouverSalarie("Mme RIVAL Jeanne\n56 rue des Remparts", salaries)?.id).toBe("j");
    expect(trouverSalarie("Salarié : Marie Benedicte GENAY", salaries)?.id).toBe("m");
    expect(trouverSalarie("RIVALE Jeannette", salaries)).toBeNull();
  });

  it("plusieurs noms : le premier sur la page (l'en-tête) l'emporte", () => {
    expect(trouverSalarie("Charlotte REPLAT ... Contact employeur : Nicolas BERCOVITZ", salaries)?.id).toBe("c");
  });
});

describe("découpage d'un PDF du mois", () => {
  it("un bulletin par salarié, les pages suivantes sans nom restent avec lui", () => {
    const m = decouper(
      ["RIVAL Jeanne Période du 01/11/2026 au 30/11/2026", "suite page 2", "REPLAT Charlotte Période du 01/11/2026 au 30/11/2026", "GENAY Marie-Bénédicte novembre 2026", "Page 2 GENAY Marie-Bénédicte"],
      salaries
    );
    expect(m.map((x) => [x.salarie?.id, x.pages])).toEqual([
      ["j", [0, 1]],
      ["c", [2]],
      ["m", [3, 4]],
    ]);
    expect(m.every((x) => x.mois && cleMois(x.mois) === "2026-11")).toBe(true);
  });

  it("même salarié, deux mois à la suite : deux bulletins", () => {
    const m = decouper(["RIVAL Jeanne Période du 01/10/2026 au 31/10/2026", "RIVAL Jeanne Période du 01/11/2026 au 30/11/2026"], salaries);
    expect(m.map((x) => cleMois(x.mois!))).toEqual(["2026-10", "2026-11"]);
  });

  it("une page de garde sans nom est rattachée au premier bulletin", () => {
    const m = decouper(["Récapitulatif", "RIVAL Jeanne novembre 2026"], salaries);
    expect(m).toHaveLength(1);
    expect(m[0].salarie?.id).toBe("j");
  });

  it("scan sans texte : un seul morceau, attribué d'après le nom du fichier s'il est fourni", () => {
    expect(decouper(["", ""], salaries)).toEqual([{ pages: [0, 1], salarie: null, mois: null, matricule: null, nom: null, prenom: null }]);
    expect(decouper([""], salaries, { salarie: salaries[0] })[0].salarie?.id).toBe("j");
  });

  const page = (matricule: string, qui: string, mois = "11") => `Période du 01/${mois}/26 au 30/${mois}/26\nMatricule ${matricule}Ancienneté 2 an(s)\nEmploi Professeur\n${qui}\n8 rue de l'école`;

  it("le bulletin d'une personne sans compte (ancien salarié) n'est jamais collé à celui d'un autre", () => {
    const m = decouper([page("0068", "M BERCOVITZ NICOLAS"), page("0065", "M BARADEL ROBIN"), page("0065", "M BARADEL ROBIN"), page("0006", "Mme RIVAL Jeanne")], salaries);
    expect(m.map((x) => [x.salarie?.id ?? null, x.nom, x.prenom, x.pages])).toEqual([
      ["n", "BERCOVITZ", "Nicolas", [0]],
      [null, "BARADEL", "Robin", [1, 2]],
      ["j", "RIVAL", "Jeanne", [3]],
    ]);
  });

  it("le matricule retrouve un salarié dont le nom a changé ou est mal écrit", () => {
    const appris = decouper([page("0063", "Mme RIVAL Jeanne", "10")], salaries).at(0)!;
    expect(appris.matricule).toBe("0063");
    const m = decouper([page("0063", "Mme RIVALLE Jeane")], salaries, { parMatricule: new Map([["0063", salaries[0]]]) });
    expect(m[0].salarie?.id).toBe("j");
    // Dans un même fichier, le matricule appris sur une page sert pour les autres.
    const m2 = decouper([page("0063", "Mme RIVALLE Jeane", "10"), page("0063", "Mme RIVAL Jeanne")], salaries);
    expect(m2.map((x) => x.salarie?.id)).toEqual(["j", "j"]);
  });

  it("nom de l'en-tête : majuscules = nom, le reste = prénom", () => {
    expect(identiteDansTexte("Mme BETHOUX Stéphanie\nRésidence des prés")).toEqual({ matricule: null, nom: "BETHOUX", prenom: "Stéphanie" });
    expect(identiteDansTexte("M CORDIER MARIE FRANCE")).toMatchObject({ nom: "CORDIER", prenom: "Marie France" });
    expect(identiteDansTexte("MAIRIE DE LANS EN VERCORS").nom).toBeNull();
  });
});

describe("affichage", () => {
  it("nom de fichier", () => {
    expect(nomFichierBulletin({ nom: "Genay", prenom: "Marie-Bénédicte" }, nov)).toBe("Bulletin_paie_2026-11_GENAY_Marie-Benedicte.pdf");
    expect(nomFichierBulletin(null, null)).toBe("Bulletin_paie_mois_inconnu_a_attribuer.pdf");
  });

  it("regroupement par année, du plus récent au plus ancien", () => {
    const l = [{ mois: new Date(Date.UTC(2025, 11, 1)) }, { mois: nov }, { mois: new Date(Date.UTC(2026, 0, 1)) }, { mois: null }];
    expect(parAnnee(l).map(([a, x]) => [a, x.map((b) => cleMois(b.mois!))])).toEqual([
      [2026, ["2026-11", "2026-01"]],
      [2025, ["2025-12"]],
    ]);
  });
});
