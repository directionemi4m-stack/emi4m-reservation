import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFImage, type PDFPage } from "pdf-lib";
import { copieIndependante, nettoyer } from "@/lib/bulletinPdf";
import { decouperLignes } from "@/lib/bulletinsCham";
import { DATE_EFFET, MOTIFS_DISPENSE, VERSION_DISPENSE, type Motif } from "@/lib/mutuelle";

const LARGEUR = 595.28;
const HAUTEUR = 841.89;
const MARGE = 46;
const ARDOISE = rgb(0.17, 0.24, 0.31); // #2C3E50
const ACCENT = rgb(0.16, 0.5, 0.73); // #2980B9
const TEXTE = rgb(0.13, 0.13, 0.13);
const GRIS = rgb(0.45, 0.47, 0.5);
const ENCRE = rgb(0.1, 0.16, 0.36);

const jourParis = (d: Date) => d.toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Europe/Paris" });
const quandParis = (d: Date) =>
  `${d.toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Paris" })} à ${d
    .toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" })
    .replace(":", " h ")}`;

export interface SignaturePosee {
  image: Uint8Array; // PNG transparent
  signeLe: Date;
}

function poser(page: PDFPage, image: PDFImage, x: number, y: number, l: number, h: number) {
  const e = Math.min(l / image.width, h / image.height);
  page.drawImage(image, { x, y: y + (h - image.height * e) / 2, width: image.width * e, height: image.height * e });
}

// --- Demande de dispense ---

export interface DonneesDispense {
  nom: string;
  prenom: string;
  motif: Motif | null;
  signature?: SignaturePosee | null;
}

// La demande de dispense d'affiliation, dans les termes du modèle remis aux salariés, avec le
// motif coché ; une fois signée dans l'appli, la signature, la date et l'heure, et la version
// du texte. Document gardé par l'employeur, jamais envoyé à APICIL.
export async function genererDispense(d: DonneesDispense): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(`Demande de dispense d'affiliation, ${d.prenom} ${d.nom}`);
  pdf.setAuthor("EMI4M");
  const page = pdf.addPage([LARGEUR, HAUTEUR]);
  const normale = await pdf.embedFont(StandardFonts.Helvetica);
  const grasse = await pdf.embedFont(StandardFonts.HelveticaBold);
  const italique = await pdf.embedFont(StandardFonts.HelveticaOblique);
  const largeurTexte = LARGEUR - 2 * MARGE;
  let y = HAUTEUR - 40;

  const ecrire = (t: string, x: number, yy: number, taille: number, police: PDFFont, couleur = TEXTE) =>
    page.drawText(nettoyer(t, police), { x, y: yy, size: taille, font: police, color: couleur });
  const paragraphe = (t: string, opts: { taille?: number; police?: PDFFont; retrait?: number; couleur?: typeof TEXTE; interligne?: number } = {}) => {
    const taille = opts.taille ?? 9.5;
    const police = opts.police ?? normale;
    const retrait = opts.retrait ?? 0;
    for (const ligne of decouperLignes(t, largeurTexte - retrait, (s) => police.widthOfTextAtSize(nettoyer(s, police), taille))) {
      ecrire(ligne, MARGE + retrait, y, taille, police, opts.couleur);
      y -= opts.interligne ?? taille * 1.42;
    }
  };
  const titre = (t: string) => {
    y -= 8;
    ecrire(t, MARGE, y, 10, grasse, ACCENT);
    y -= 15;
  };

  // Bandeau
  page.drawRectangle({ x: MARGE - 8, y: y - 34, width: largeurTexte + 16, height: 52, color: ARDOISE });
  ecrire("Demande de dispense d'affiliation", MARGE + 6, y, 13, grasse, rgb(1, 1, 1));
  ecrire("Régime collectif obligatoire de frais de santé", MARGE + 6, y - 18, 13, grasse, rgb(1, 1, 1));
  y -= 62;

  titre("EMPLOYEUR");
  paragraphe("École Musicale Itinérante des 4 Montagnes (EMI4M), association loi 1901");
  paragraphe("133 rue du Lycée Polonais, 38250 Villard-de-Lans, SIRET 332 035 054 00029");
  paragraphe("Convention collective ÉCLAT (IDCC 1518), contrat frais de santé APICIL Prévoyance");

  titre("SALARIÉ(E)");
  paragraphe(`Nom : ${d.nom.toUpperCase()}, prénom : ${d.prenom}`);

  titre("DEMANDE");
  paragraphe(
    `Je soussigné(e) ${d.prenom} ${d.nom.toUpperCase()} demande à être dispensé(e) d'adhérer au régime collectif et obligatoire de frais de santé mis en place par l'EMI4M à compter du ${DATE_EFFET}, pour le motif suivant (cocher la case correspondante) :`
  );
  y -= 3;
  for (const m of MOTIFS_DISPENSE) {
    const coche = m.motif === d.motif;
    const cote = 8;
    page.drawRectangle({ x: MARGE + 1, y: y - 1, width: cote, height: cote, borderColor: TEXTE, borderWidth: 0.8 });
    if (coche) {
      page.drawLine({ start: { x: MARGE + 2.5, y: y + 0.5 }, end: { x: MARGE + cote - 0.5, y: y + cote - 2.5 }, thickness: 1.2, color: TEXTE });
      page.drawLine({ start: { x: MARGE + 2.5, y: y + cote - 2.5 }, end: { x: MARGE + cote - 0.5, y: y + 0.5 }, thickness: 1.2, color: TEXTE });
    }
    paragraphe(m.texte, { retrait: 16, police: coche ? grasse : normale });
    y -= 3;
  }

  titre("PIÈCE JUSTIFICATIVE À JOINDRE");
  paragraphe(
    "Attestation de l'organisme (ou de l'autre employeur) précisant la nature de la couverture et, le cas échéant, sa date d'échéance. Pour un agent public : attestation de la mutuelle et de la participation de l'employeur public."
  );

  titre("ENGAGEMENTS");
  paragraphe(
    "Je reconnais avoir été informé(e) par mon employeur des conséquences de mon choix : je ne bénéficierai pas du contrat frais de santé mis en place à l'EMI4M, ni de la participation de l'employeur à son financement, ni de la portabilité des garanties frais de santé de ce contrat en cas de cessation de mon contrat de travail. Je m'engage à informer l'employeur de tout changement de situation et à fournir chaque année un justificatif à jour. Si je ne remplis plus les conditions de la dispense, je serai affilié(e) d'office au régime."
  );

  y -= 14;
  if (d.signature) {
    paragraphe(`Signé dans l'appli EMI4M le ${quandParis(d.signature.signeLe)}, par ${d.prenom} ${d.nom.toUpperCase()} connecté(e) à son compte.`);
    y -= 4;
    paragraphe("Lu et approuvé, je demande à être dispensé(e) d'adhésion.", { police: italique, couleur: ENCRE });
    const image = await pdf.embedPng(copieIndependante(d.signature.image));
    poser(page, image, MARGE, y - 62, 200, 66);
    y -= 72;
  } else {
    paragraphe("Fait à ...................................................., le ....... / ....... / ...............");
    y -= 6;
    paragraphe("Signature du salarié, précédée de la mention « Lu et approuvé, je demande à être dispensé(e) d'adhésion » :");
  }

  // Pied de page
  const pied = [
    "Demande à remettre à l'employeur dans les 30 jours suivant la prise d'effet du régime ou l'embauche. Document conservé par l'employeur",
    "(avenant n° 187 du 30/09/2021 à la CCN ÉCLAT ; articles L.911-7, D.911-2 et D.911-3 du Code de la sécurité sociale). Il n'est pas à envoyer à APICIL.",
    VERSION_DISPENSE,
  ];
  pied.forEach((t, i) => ecrire(t, MARGE, 52 - i * 9, 6.5, normale, GRIS));
  return pdf.save();
}

// --- Bulletin d'affiliation APICIL ---

// Page 4 du bulletin APICIL (A4, origine en bas à gauche) : deux cadres « Date / Signature
// précédée de la mention Lu et approuvé », employeur à gauche, salarié(e) à droite. Les cases
// de la date (jj mm aaaa) sont relevées sur le modèle du courtier.
const CADRES = {
  employeur: { x: 36, cases: [73.4, 87.8, 105.6, 120, 137.2, 151.5, 165.8, 180.1] },
  salarie: { x: 336, cases: [371.3, 385.7, 403.4, 417.8, 435.1, 449.4, 463.7, 478] },
};
const Y_DATE = 329;
const Y_MENTION = 282;
const Y_SIGNATURE = 247; // bas de la zone de signature (le cadre s'arrête vers y = 233)
const HAUT_SIGNATURE = 32;

export interface SignatureEmployeur extends SignaturePosee {
  nom: string; // « Nicolas Bercovitz, directeur, par délégation de la présidente »
}

// Le bulletin pré-rempli, avec la date, la mention « Lu et approuvé » et la signature du
// salarié (cadre de droite) et, s'il a signé, de l'employeur (cadre de gauche), en page 4.
export async function signerBulletin(params: {
  original: Uint8Array;
  salarie?: SignaturePosee | null;
  employeur?: SignatureEmployeur | null;
}): Promise<Uint8Array> {
  const pdf = await PDFDocument.load(copieIndependante(params.original), { ignoreEncryption: true });
  if (!params.salarie && !params.employeur) return pdf.save();
  const pages = pdf.getPages();
  const page = pages[Math.min(3, pages.length - 1)];
  const normale = await pdf.embedFont(StandardFonts.Helvetica);
  const italique = await pdf.embedFont(StandardFonts.HelveticaOblique);

  const remplir = async (cadre: (typeof CADRES)["salarie"], s: SignaturePosee, legende?: string) => {
    const chiffres = jourParis(s.signeLe).replace(/\D/g, "");
    [...chiffres].forEach((c, i) => {
      const l = normale.widthOfTextAtSize(c, 10);
      page.drawText(c, { x: cadre.cases[i] - l / 2, y: Y_DATE, size: 10, font: normale, color: ENCRE });
    });
    page.drawText("Lu et approuvé", { x: cadre.x + 4, y: Y_MENTION, size: 10, font: italique, color: ENCRE });
    poser(page, await pdf.embedPng(copieIndependante(s.image)), cadre.x + 4, Y_SIGNATURE, HAUT_SIGNATURE * 3, HAUT_SIGNATURE);
    const mention = `Signé dans l'appli EMI4M le ${quandParis(s.signeLe)}`;
    const lignes = legende ? [legende, mention] : [mention];
    lignes.forEach((t, i) => page.drawText(nettoyer(t, normale), { x: cadre.x + 4, y: Y_SIGNATURE - 6 - i * 6, size: 5, font: normale, color: GRIS }));
  };

  if (params.employeur) await remplir(CADRES.employeur, params.employeur, params.employeur.nom);
  if (params.salarie) await remplir(CADRES.salarie, params.salarie);
  return pdf.save();
}
