import { writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { PDFDocument } from "pdf-lib";
import { attendus, delaiRetour, statut, type EtatDossier } from "./mutuelle";
import {
  ageALEffet,
  beneficiaireVide,
  certificatRequis,
  conditionEnfant,
  cotisationAyantsDroit,
  cotisationFacultative,
  cotisationOption,
  ibanValide,
  manquesVolet2,
  nirValide,
  normaliserVolet2,
  volet2Vide,
  type Volet2,
} from "./volet2";
import { genererVolet2 } from "./volet2Pdf";

// Données inventées : clé du n° de sécu calculée, IBAN et BIC d'exemple.
const nir = (treize: string) => treize + String(97 - Number(BigInt(treize.replace("2A", "19")) % BigInt(97))).padStart(2, "0");
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
const enfant = (prenom: string, dateNaissance: string) => ({
  ...beneficiaireVide("Martin"),
  prenom,
  dateNaissance,
  lieuNaissance: "38000 Grenoble, France",
  nir: nir("2100138185001"),
});
const complet: Volet2 = {
  ...volet2Vide(),
  civilite: "MME",
  nir: nir("2750699999999"),
  nomUsage: "Martin",
  prenom: "Élodie",
  nomNaissance: "Durand",
  dateNaissance: "1975-06-01",
  lieuNaissance: "31000 Toulouse, France",
  adresse: "12 chemin des Essais",
  codePostal: "38250",
  ville: "Villard-de-Lans",
  tel: "06 00 00 00 00",
  email: "elodie@exemple.fr",
  beneficiaires: [enfant("Léa", "2012-03-04")],
  titulaire: "Élodie Martin",
  titulaireAdresse: "12 chemin des Essais",
  titulaireCodePostal: "38250",
  titulaireVille: "Villard-de-Lans",
  iban: "FR1420041010050500013M02606",
  bic: "PSSTFRPPXXX",
  lieuSignature: "Villard-de-Lans",
};

describe("volet 2 de la mutuelle", () => {
  it("contrôle le n° de sécurité sociale et l'IBAN", () => {
    expect(nirValide(complet.nir)).toBe(true);
    expect(nirValide(nir("185022A123456"))).toBe(true);
    expect(nirValide(`${complet.nir.slice(0, 14)}x`)).toBe(false);
    expect(nirValide(`${complet.nir.slice(0, 13)}00`)).toBe(false);
    expect(ibanValide("FR14 2004 1010 0505 0001 3M02 606")).toBe(true);
    expect(ibanValide("FR1420041010050500013M02607")).toBe(false);
  });

  it("dit ce qui manque, puis laisse signer", () => {
    expect(manquesVolet2(complet)).toEqual([]);
    expect(manquesVolet2({ ...complet, beneficiaires: [] })).toEqual(["Au moins une personne à couvrir, ou une option"]);
    expect(manquesVolet2({ ...complet, beneficiaires: [{ ...complet.beneficiaires[0], nir: "", lieuNaissance: "" }] })).toEqual([
      "Léa : lieu de naissance, n° de sécurité sociale",
    ]);
    expect(manquesVolet2({ ...complet, paiement: "CHEQUE", iban: "", bic: "", titulaire: "" })).toEqual([]);
  });

  it("applique les conditions d'âge au 1er janvier 2027 et le tarif (gratuit au 3e enfant)", () => {
    expect(ageALEffet("2001-01-01")).toBe(26);
    expect(ageALEffet("2001-01-02")).toBe(25);
    expect(conditionEnfant(enfant("A", "2001-01-01"))).toMatch(/CDAPH/);
    expect(conditionEnfant(enfant("A", "2012-01-01"))).toBeNull();
    expect(certificatRequis(complet)).toBe(false);
    expect(certificatRequis({ ...complet, beneficiaires: [enfant("A", "2010-12-31")] })).toBe(true);
    expect(cotisationAyantsDroit({ ...complet, beneficiaires: ["A", "B", "C", "D"].map((p) => enfant(p, "2012-01-01")) })).toBe(60.32);
  });

  it("chiffre l'option, qui s'impose aussi aux personnes couvertes", () => {
    expect(cotisationOption(complet)).toBe(0);
    expect(cotisationOption({ ...complet, option: "1", beneficiaires: [] })).toBe(28.12);
    expect(cotisationOption({ ...complet, option: "1" })).toBe(39.53); // salarié + 1 enfant
    const quatre = { ...complet, option: "2" as const, beneficiaires: ["A", "B", "C", "D"].map((p) => enfant(p, "2012-01-01")) };
    expect(cotisationOption(quatre)).toBe(83.14); // 43,20 + 2 x 19,97, les 3e et 4e gratuits
    expect(cotisationFacultative(quatre)).toBe(143.46);
  });

  it("ignore les champs et valeurs inconnus", () => {
    const n = normaliserVolet2({ civilite: "X", nir: "2 75 06 99 999 999 11", beneficiaires: Array.from({ length: 20 }, () => ({ lien: "VOISIN" })), intrus: 1 });
    expect(n.civilite).toBe("");
    expect(n.nir).toBe("275069999999911");
    expect(n.beneficiaires).toHaveLength(8);
    expect(n.beneficiaires[0].lien).toBe("ENFANT");
    expect("intrus" in n).toBe(false);
    expect(normaliserVolet2(null)).toEqual(volet2Vide());
  });

  it("demandé, il entre dans ce que le dossier doit contenir", () => {
    const le = new Date("2026-12-10T10:00:00Z");
    const d: EtatDossier = {
      categorie: "SALARIE",
      choix: "AFFILIATION",
      aBulletin: true,
      salarieSigneLe: le,
      employeurSigneLe: le,
      envoyeApicilLe: null,
      pieces: ["RIB", "ATTESTATION_AMELI"],
    };
    expect(statut(d)).toBe("COMPLET");
    const avec: EtatDossier = { ...d, volet2: { signeLe: null, nbACouvrir: 1, nbCertificats: 1, piecesVerifiees: false } };
    expect(statut(avec)).toBe("ATTENTE_PIECES");
    expect(
      attendus(avec)
        .filter((a) => !a.fait)
        .map((a) => a.cle)
    ).toEqual(["volet2", "PIECE_IDENTITE", "ATTESTATION_AYANT_DROIT", "CERTIFICAT_SCOLARITE"]);
    expect(statut({ ...avec, volet2: { signeLe: le, nbACouvrir: 1, nbCertificats: 0, piecesVerifiees: false }, pieces: [...d.pieces, "PIECE_IDENTITE", "ATTESTATION_AYANT_DROIT"] })).toBe("COMPLET");
    // Option facultative seule : la pièce d'identité suffit, rien à justifier pour des ayants droit.
    const option: EtatDossier = { ...d, volet2: { signeLe: le, nbACouvrir: 0, nbCertificats: 0, piecesVerifiees: false }, pieces: [...d.pieces, "VOLET_2", "PIECE_IDENTITE"] };
    expect(
      attendus(option)
        .filter((a) => !a.fait)
        .map((a) => a.cle)
    ).toEqual([]);
    expect(statut(option)).toBe("COMPLET");
    expect(delaiRetour(le)).toMatch(/11 décembre/);
    expect(delaiRetour(new Date("2026-12-13T10:00:00Z"))).toBe("dès que possible");
  });

  it("réclame une pièce par personne, sauf si la direction a vérifié les dépôts", () => {
    const le = new Date("2026-12-15T10:00:00Z");
    // 4 personnes à couvrir dont 3 enfants de 16 ans et plus : 4 attestations, 3 certificats.
    const base: EtatDossier = {
      categorie: "SALARIE",
      choix: "AFFILIATION",
      aBulletin: true,
      salarieSigneLe: le,
      employeurSigneLe: le,
      envoyeApicilLe: null,
      pieces: ["RIB", "ATTESTATION_AMELI", "VOLET_2", "PIECE_IDENTITE", "ATTESTATION_AYANT_DROIT", "ATTESTATION_AYANT_DROIT", "CERTIFICAT_SCOLARITE"],
      volet2: { signeLe: le, nbACouvrir: 4, nbCertificats: 3, piecesVerifiees: false },
    };
    const manque = (d: EtatDossier) =>
      attendus(d)
        .filter((a) => !a.fait)
        .map((a) => a.cle);
    expect(manque(base)).toEqual(["ATTESTATION_AYANT_DROIT", "CERTIFICAT_SCOLARITE"]);
    expect(statut(base)).toBe("ATTENTE_PIECES");
    expect(attendus(base).find((a) => a.cle === "CERTIFICAT_SCOLARITE")?.libelle).toContain("3 attendues, 1 déposée");
    // Un seul fichier peut couvrir plusieurs personnes : la direction le confirme.
    const verifie = { ...base, volet2: { ...base.volet2!, piecesVerifiees: true } };
    expect(manque(verifie)).toEqual([]);
    expect(statut(verifie)).toBe("COMPLET");
    // Sans aucun dépôt, la confirmation ne suffit pas.
    expect(manque({ ...verifie, pieces: ["RIB", "ATTESTATION_AMELI", "VOLET_2", "PIECE_IDENTITE"] })).toEqual([
      "ATTESTATION_AYANT_DROIT",
      "CERTIFICAT_SCOLARITE",
    ]);
  });

  it("remplit le formulaire APICIL, avec une feuille en plus au-delà de 3 enfants", async () => {
    expect((await PDFDocument.load(await genererVolet2(complet))).getPageCount()).toBe(8);
    const quatre = { ...complet, beneficiaires: ["Léa", "Tom", "Zoé", "Lou"].map((p) => enfant(p, "2012-01-01")) };
    const pdf = await genererVolet2(quatre, { image: PNG, signeLe: new Date("2026-12-14T09:00:00Z") });
    expect((await PDFDocument.load(pdf)).getPageCount()).toBe(9);
    if (process.env.APERCU_VOLET2) writeFileSync(process.env.APERCU_VOLET2, pdf);
  });
});
