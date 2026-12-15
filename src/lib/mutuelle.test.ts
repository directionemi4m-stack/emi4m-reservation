import { describe, expect, it } from "vitest";
import { PDFDocument } from "pdf-lib";
import { attendus, nomDossierSalarie, nomFichierPiece, resteAFaireSalarie, statut, type EtatDossier } from "./mutuelle";
import { genererDispense, signerBulletin } from "./mutuellePdf";
import { crc32, creerZip } from "./zip";

const base: EtatDossier = {
  categorie: "SALARIE",
  choix: "A_DECIDER",
  motifDispense: null,
  aBulletin: true,
  salarieSigneLe: null,
  employeurSigneLe: null,
  envoyeApicilLe: null,
  pieces: [],
};
const signe = new Date("2026-12-03T10:00:00Z");

describe("statut d'un dossier mutuelle", () => {
  it("sans réponse : affiliation par défaut, choix à faire", () => {
    expect(statut(base)).toBe("SANS_REPONSE");
    expect(resteAFaireSalarie(base)[0]).toMatch(/Choisir/);
  });

  it("affiliation : en attente de pièces, puis complet avec la signature de l'employeur, puis envoyé", () => {
    const d: EtatDossier = { ...base, choix: "AFFILIATION" };
    expect(statut(d)).toBe("A_AFFILIER");
    const avance = { ...d, salarieSigneLe: signe, pieces: ["RIB" as const] };
    expect(statut(avance)).toBe("ATTENTE_PIECES");
    expect(resteAFaireSalarie(avance)).toEqual(["Attestation de droits ameli"]);
    const complet = { ...avance, pieces: ["RIB" as const, "ATTESTATION_AMELI" as const], employeurSigneLe: signe };
    expect(statut(complet)).toBe("COMPLET");
    expect(statut({ ...complet, envoyeApicilLe: signe })).toBe("ENVOYE");
  });

  it("la signature de l'employeur n'est pas demandée au salarié", () => {
    const d: EtatDossier = { ...base, choix: "AFFILIATION", salarieSigneLe: signe, pieces: ["RIB", "ATTESTATION_AMELI"] };
    expect(resteAFaireSalarie(d)).toEqual([]);
    expect(statut(d)).toBe("ATTENTE_PIECES");
  });

  it("dispense : motif, signature et justificatif", () => {
    const d: EtatDossier = { ...base, choix: "DISPENSE", motifDispense: "AGENT_PUBLIC", salarieSigneLe: signe };
    expect(statut(d)).toBe("DISPENSE_ATTENTE");
    expect(attendus(d).find((a) => !a.fait)?.type).toBe("JUSTIFICATIF_DISPENSE");
    expect(statut({ ...d, pieces: ["JUSTIFICATIF_DISPENSE"] })).toBe("DISPENSE_COMPLETE");
  });

  it("un document signé à la main et redéposé vaut signature du salarié", () => {
    const d: EtatDossier = { ...base, choix: "AFFILIATION", pieces: ["DOCUMENT_SIGNE", "RIB", "ATTESTATION_AMELI"] };
    expect(resteAFaireSalarie(d)).toEqual([]);
    expect(statut({ ...d, employeurSigneLe: signe })).toBe("COMPLET");
    expect(statut({ ...base, choix: "DISPENSE", motifDispense: "C2S", pieces: ["DOCUMENT_SIGNE", "JUSTIFICATIF_DISPENSE"] })).toBe("DISPENSE_COMPLETE");
  });

  it("retraité : suivi loi Évin, rien à fournir", () => {
    expect(statut({ ...base, categorie: "RETRAITE" })).toBe("RETRAITE");
    expect(attendus({ ...base, categorie: "RETRAITE" })).toEqual([]);
  });
});

describe("noms de fichiers", () => {
  it("NOM_Prénom, sans caractère interdit", () => {
    expect(nomDossierSalarie({ nom: "Genay", prenom: "Marie-Bénédicte" })).toBe("GENAY_Marie-Bénédicte");
    expect(nomFichierPiece({ nom: "Rival", prenom: "Jeanne" }, "ATTESTATION_AMELI", "pdf")).toBe("Attestation_ameli_RIVAL_Jeanne.pdf");
    expect(nomFichierPiece({ nom: "Rival", prenom: "Jeanne" }, "AUTRE", "jpg", "Carte / mutuelle")).toBe("Carte_mutuelle_RIVAL_Jeanne.jpg");
    // Les pièces d'un ayant droit portent son prénom : une attestation par personne.
    expect(nomFichierPiece({ nom: "Genay", prenom: "Marie-Bénédicte" }, "ATTESTATION_AYANT_DROIT", "pdf", "Pierre")).toBe("Attestation_ameli_Pierre_GENAY_Marie-Bénédicte.pdf");
    expect(nomFichierPiece({ nom: "Genay", prenom: "Marie-Bénédicte" }, "CERTIFICAT_SCOLARITE", "pdf", "Étienne")).toBe("Certificat_scolarite_Étienne_GENAY_Marie-Bénédicte.pdf");
    expect(nomFichierPiece({ nom: "Genay", prenom: "Marie-Bénédicte" }, "ATTESTATION_AYANT_DROIT", "pdf")).toBe("Attestation_ameli_ayant_droit_GENAY_Marie-Bénédicte.pdf");
  });
});

// Une signature : PNG transparent minimal (1 x 1).
const PNG = Uint8Array.from(
  Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", "base64")
);

describe("PDF", () => {
  it("dispense d'une page, signée ou non", async () => {
    const vierge = await PDFDocument.load(await genererDispense({ nom: "Test", prenom: "Camille", motif: null }));
    expect(vierge.getPageCount()).toBe(1);
    const signee = await genererDispense({ nom: "Test", prenom: "Camille", motif: "C2S", signature: { image: PNG, signeLe: signe } });
    expect((await PDFDocument.load(signee)).getPageCount()).toBe(1);
  });

  it("bulletin : la signature est posée sans changer le nombre de pages", async () => {
    const original = await PDFDocument.create();
    for (let i = 0; i < 4; i++) original.addPage([595.28, 841.89]);
    const octets = await original.save();
    const signeBulletin = await signerBulletin({ original: octets, salarie: { image: PNG, signeLe: signe } });
    expect((await PDFDocument.load(signeBulletin)).getPageCount()).toBe(4);
    expect(signeBulletin.length).toBeGreaterThan(octets.length);
  });
});

describe("zip", () => {
  it("crc32 de référence", () => {
    expect(crc32(new TextEncoder().encode("123456789"))).toBe(0xcbf43926);
  });

  it("archive lisible : signatures, nombre de fichiers, doublons renommés", () => {
    const zip = creerZip([
      { chemin: "a/RIB.pdf", contenu: new Uint8Array([1, 2, 3]) },
      { chemin: "a/RIB.pdf", contenu: new Uint8Array([4]) },
    ]);
    const vue = new DataView(zip.buffer);
    expect(vue.getUint32(0, true)).toBe(0x04034b50);
    const fin = zip.length - 22;
    expect(vue.getUint32(fin, true)).toBe(0x06054b50);
    expect(vue.getUint16(fin + 10, true)).toBe(2);
    expect(new TextDecoder().decode(zip)).toContain("a/RIB (2).pdf");
  });
});
