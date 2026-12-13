import { PDFDocument, StandardFonts, rgb, type PDFPage } from "pdf-lib";
import { copieIndependante, nettoyer } from "@/lib/bulletinPdf";
import { MODELE_VOLET_2 } from "@/lib/modeleVolet2";
import { EFFET, LIBELLE_REGIME, nbEnfants, type Beneficiaire, type Volet2 } from "@/lib/volet2";

const ENCRE = rgb(0.1, 0.16, 0.36);
const GRIS = rgb(0.45, 0.47, 0.5);

const jma = (iso: string) => iso.split("-").reverse().join("/");
const jourParis = (d: Date) => d.toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Europe/Paris" });
const heureParis = (d: Date) => d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" }).replace(":", " h ");

const milieux = (bords: number[]) => bords.slice(1).map((b, i) => (b + bords[i]) / 2);

// Cases du formulaire APICIL (A4, origine en bas à gauche), relevées sur le modèle.
const P3 = {
  siret: [356.3, 370.5, 384.6, 398.8, 412.9, 427.1, 441.3, 455.5, 469.7, 491.6, 505.7, 519.9, 534, 548.2],
  nir: [129.8, 144, 158.2, 172.4, 186.5, 200.7, 214.8, 228.9, 243.1, 257.2, 271.4, 285.6, 299.8, 319.1, 333.2],
  naissance: [399.3, 413.5, 431.2, 445.3, 463, 477.2, 491.3, 505.5],
};
const P5 = {
  effet: [291.4, 305.6, 324.7, 338.8, 358.8, 375.6, 393.3, 410.9],
  date: [81.2, 95.4, 114.4, 128.6, 148.5, 165.3, 183, 200.7],
};
const P7 = {
  codePostal: milieux([143.6, 160.3, 176.6, 192.8, 209, 226.1]),
  bic: milieux([217.7, 233.7, 248.8, 264, 279.1, 294.3, 309.4, 324.6, 339.7, 354.9, 370.1, 386.1]),
  iban: [
    [51, 68.3, 84.7, 101, 117.8],
    [124.6, 142, 158.4, 174.7, 191.5],
    [198.3, 215.7, 232.1, 248.4, 265.2],
    [270.7, 288.1, 304.4, 320.8, 337.6],
    [345.4, 362.8, 379.1, 395.5, 412.3],
    [418.9, 436.3, 452.6, 468.9, 485.8],
    [492.9, 509.4, 525, 541],
  ].flatMap(milieux),
  date: [
    [109.4, 124.6, 139],
    [143.2, 158.3, 172.7],
    [176.2, 191.7, 206.3, 220.9, 236],
  ].flatMap(milieux),
};
// Colonnes du tableau des personnes à garantir (page 4) : bord gauche, cases NOÉMIE.
const COLONNES = [
  { x: 150, oui: 174.5, non: 206.5 },
  { x: 253, oui: 277.5, non: 309.5 },
  { x: 356, oui: 380.5, non: 412.5 },
  { x: 458, oui: 482.5, non: 514.5 },
];
const LARGEUR_COLONNE = 101;

// Le formulaire APICIL rempli avec les données saisies et, une fois signé, la date, la
// mention « Lu et approuvé » et la signature (bulletin page 5, mandat SEPA page 7). Au-delà
// de 4 personnes ou de 3 enfants, la feuille « papier libre » demandée est ajoutée à la fin.
export async function genererVolet2(d: Volet2, signature?: { image: Uint8Array; signeLe: Date } | null): Promise<Uint8Array> {
  const pdf = await PDFDocument.load(copieIndependante(Buffer.from(MODELE_VOLET_2, "base64")));
  pdf.setTitle(`Bulletin individuel d'affiliation APICIL, volet 2, ${d.prenom} ${d.nomUsage}`);
  const normale = await pdf.embedFont(StandardFonts.Helvetica);
  const grasse = await pdf.embedFont(StandardFonts.HelveticaBold);
  const italique = await pdf.embedFont(StandardFonts.HelveticaOblique);
  const image = signature ? await pdf.embedPng(copieIndependante(signature.image)) : null;
  const pages = pdf.getPages();
  const [p3, p4, p5, p7] = [pages[2], pages[3], pages[4], pages[6]];

  // Texte réduit au besoin pour tenir dans la place, centré si demandé.
  const ecrire = (page: PDFPage, texte: string, x: number, y: number, max: number, opts: { taille?: number; centre?: boolean } = {}) => {
    const t = nettoyer(texte, normale);
    if (!t) return;
    let taille = opts.taille ?? 9;
    while (taille > 5 && normale.widthOfTextAtSize(t, taille) > max) taille -= 0.25;
    const l = normale.widthOfTextAtSize(t, taille);
    page.drawText(t, { x: opts.centre ? x + (max - l) / 2 : x, y, size: taille, font: normale, color: ENCRE });
  };
  const cases = (page: PDFPage, texte: string, centres: number[], y: number) =>
    [...texte].slice(0, centres.length).forEach((c, i) => {
      page.drawText(c, { x: centres[i] - normale.widthOfTextAtSize(c, 10) / 2, y, size: 10, font: normale, color: ENCRE });
    });
  const cocher = (page: PDFPage, x: number, y: number, r = 2.8) => {
    page.drawLine({ start: { x: x - r, y: y - r }, end: { x: x + r, y: y + r }, thickness: 1.3, color: ENCRE });
    page.drawLine({ start: { x: x - r, y: y + r }, end: { x: x + r, y: y - r }, thickness: 1.3, color: ENCRE });
  };
  const signer = (page: PDFPage, x: number, y: number, hauteur: number) => {
    if (!image || !signature) return;
    const e = Math.min((hauteur * 3) / image.width, hauteur / image.height);
    page.drawImage(image, { x, y, width: image.width * e, height: image.height * e });
    page.drawText(nettoyer(`Signé dans l'appli EMI4M le ${jourParis(signature.signeLe)} à ${heureParis(signature.signeLe)}, par ${d.prenom} ${d.nomUsage.toUpperCase()} connecté(e) à son compte`, normale), {
      x,
      y: y - 6,
      size: 5,
      font: normale,
      color: GRIS,
    });
  };
  const chiffres = (iso: string) => jma(iso).replace(/\D/g, "");

  // Page 3 : conseiller, entreprise, salarié, extension ayants droit
  ecrire(p3, "CBT PRIVE NALY ASSURANCES", 434, 669.5, 128, { taille: 8 });
  ecrire(p3, "0031979", 431, 657.8, 128, { taille: 8 });
  ecrire(p3, "04 78 39 88 97", 427, 646.1, 128, { taille: 8 });
  cocher(p3, 50.5, 581.4, 4);
  ecrire(p3, "ÉCOLE MUSICALE ITINÉRANTE DES 4 MONTAGNES (EMI4M)", 88, 532.5, 208);
  cases(p3, "33203505400029", P3.siret, 531);
  if (d.civilite) cocher(p3, d.civilite === "MME" ? 39.3 : 82.3, 494.2);
  cases(p3, d.nir, P3.nir, 474.5);
  ecrire(p3, d.nomUsage.toUpperCase(), 99, 459.5, 200);
  ecrire(p3, d.prenom, 351, 459.5, 200);
  ecrire(p3, d.nomNaissance.toUpperCase(), 117, 445.4, 180);
  cases(p3, chiffres(d.dateNaissance), P3.naissance, 444);
  ecrire(p3, d.lieuNaissance, 215, 428.8, 338);
  ecrire(p3, d.adresse, 80, 414.7, 472);
  ecrire(p3, d.codePostal, 94, 400.5, 95);
  ecrire(p3, d.ville, 230, 400.5, 320);
  ecrire(p3, d.tel, 62, 386.3, 165);
  ecrire(p3, d.email, 391, 386.3, 163);
  cocher(p3, 183.4, 373);
  const extension = d.beneficiaires.length > 0;
  cocher(p3, extension ? 453.8 : 498.6, 123.2);
  if (d.beneficiaires.some((b) => b.lien === "CONJOINT")) cocher(p3, 317.6, 107.4);
  if (nbEnfants(d) > 0) {
    cocher(p3, 399.7, 107.4);
    ecrire(p3, String(nbEnfants(d)), 548, 105.2, 10);
  }

  // Page 4 : option, personnes à garantir, paiement
  cocher(p4, d.option === "NON" ? 382.2 : 345.4, 764);
  if (d.option !== "NON") cocher(p4, d.option === "1" ? 354 : 430.2, 711);
  d.beneficiaires.slice(0, COLONNES.length).forEach((b, i) => {
    const c = COLONNES[i];
    const ligne = (t: string, y: number) => ecrire(p4, t, c.x + 3, y, LARGEUR_COLONNE - 6, { taille: 8.5, centre: true });
    ligne(b.lien === "ENFANT" ? "Enfant" : "Conjoint(e)", 565);
    ligne(b.nomUsage.toUpperCase(), 541);
    ligne(b.nomNaissance.toUpperCase(), 517);
    ligne(b.prenom, 493);
    ligne(b.dateNaissance ? jma(b.dateNaissance) : "", 469);
    ligne(b.lieuNaissance, 445);
    ligne(b.regime, 421);
    ligne(b.nir, 397);
    cocher(p4, b.noemie ? c.oui : c.non, 375.3);
  });
  if (d.paiement === "CHEQUE") cocher(p4, 188, 174.7);
  else {
    cocher(p4, 188, 160.5);
    cocher(p4, { ANNUEL: 313.6, SEMESTRIEL: 356.6, TRIMESTRIEL: 414.6, MENSUEL: 473.6 }[d.periodicite], 160.5);
    cocher(p4, d.jour === "5" ? 188 : 261.6, 139.1);
  }

  // Page 5 : date d'effet, signature
  cases(p5, chiffres(EFFET), P5.effet, 634);
  if (signature) {
    cases(p5, jourParis(signature.signeLe).replace(/\D/g, ""), P5.date, 506);
    p5.drawText("Lu et approuvé", { x: 44, y: 455, size: 11, font: italique, color: ENCRE });
    signer(p5, 44, 402, 46);
  }

  // Page 7 : mandat de prélèvement SEPA
  if (d.paiement === "PRELEVEMENT") {
    ecrire(p7, d.titulaire, 155, 495.7, 395);
    ecrire(p7, d.titulaireAdresse, 127, 476.8, 420);
    cases(p7, d.titulaireCodePostal, P7.codePostal, 433.5);
    ecrire(p7, d.titulaireVille ? `${d.titulaireVille}, France` : "", 236, 435, 310);
    cases(p7, d.bic, P7.bic, 398);
    cases(p7, d.iban, P7.iban, 364);
    ecrire(p7, d.lieuSignature, 381, 322.6, 165);
    if (signature) {
      cases(p7, jourParis(signature.signeLe).replace(/\D/g, ""), P7.date, 325);
      signer(p7, 112, 281, 34);
    }
  }

  if (d.beneficiaires.length > COLONNES.length || nbEnfants(d) > 3) {
    const page = pdf.addPage([595.32, 841.92]);
    let y = 790;
    const titre = (t: string, taille: number) => {
      page.drawText(nettoyer(t, grasse), { x: 42, y, size: taille, font: grasse, color: ENCRE });
      y -= taille * 1.7;
    };
    const ligne = (t: string) => {
      ecrire(page, t, 42, y, 510, { taille: 9 });
      y -= 13;
    };
    titre("Papier libre joint au bulletin individuel d'affiliation, volet 2 (CCN ÉCLAT, IDCC 1518)", 11);
    ligne("École Musicale Itinérante des 4 Montagnes (EMI4M), SIRET 332 035 054 00029");
    ligne(`Salarié(e) : ${d.prenom} ${d.nomUsage.toUpperCase()}, n° de sécurité sociale ${d.nir}`);
    ligne(`Nombre total de personnes à garantir : ${d.beneficiaires.length}, dont ${nbEnfants(d)} enfants (gratuité des cotisations à partir du 3e enfant)`);
    y -= 8;
    d.beneficiaires.forEach((b: Beneficiaire, i) => {
      titre(`${i + 1}. ${b.prenom} ${b.nomUsage.toUpperCase()} (${b.lien === "ENFANT" ? "enfant" : "conjoint(e)"})`, 9.5);
      ligne(`Nom de naissance : ${b.nomNaissance.toUpperCase()}. Né(e) le ${b.dateNaissance ? jma(b.dateNaissance) : ""} à ${b.lieuNaissance}`);
      ligne(`${LIBELLE_REGIME[b.regime]}, n° de sécurité sociale ${b.nir}. Service NOÉMIE : ${b.noemie ? "oui" : "non"}`);
      y -= 5;
    });
    if (signature) {
      y -= 6;
      ligne(`Le ${jourParis(signature.signeLe)}, lu et approuvé`);
      signer(page, 42, y - 44, 46);
    }
  }
  return pdf.save();
}
