import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { copieIndependante, nettoyer } from "@/lib/bulletinPdf";
import { LOGO_EMI4M } from "@/lib/bulletinLogos";
import { decouperLignes } from "@/lib/bulletinsCham";
import type { Coordonnees } from "@/lib/programmes";

// Courriers RH (accusé de réception de démission, certificat de travail) et registre unique
// du personnel, en PDF à imprimer et signer.

const A4 = { l: 595.28, h: 841.89 };
const MARGE = 56;
const ARDOISE = rgb(0.17, 0.24, 0.31);
const TEXTE = rgb(0.13, 0.13, 0.13);
const GRIS = rgb(0.45, 0.47, 0.5);

// « 1er octobre 2021 », « 30 septembre 2025 » : en français, seul le premier du mois est ordinal.
const jourLong = (d: Date) => d.toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).replace(/^1 /, "1er ");
const jourCourt = (d: Date | null) => (d ? d.toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "UTC" }) : "");
const aujourdHui = () => new Date(`${new Date().toLocaleDateString("fr-CA", { timeZone: "Europe/Paris" })}T00:00:00.000Z`);

export const villeDe = (adresse: string) => adresse.match(/\d{5}\s+(.+)\s*$/m)?.[1]?.trim() ?? "";

export interface PersonneCourrier {
  prenom: string;
  nom: string;
  sexe: string | null; // « F » ou « M »
}
export const civilite = (p: PersonneCourrier) => (p.sexe === "F" ? "Madame" : p.sexe === "M" ? "Monsieur" : "Madame, Monsieur");
const accord = (p: PersonneCourrier, f: string, m: string, n: string) => (p.sexe === "F" ? f : p.sexe === "M" ? m : n);

function signataire(c: Coordonnees) {
  if (c.directionNom) return { nom: c.directionNom, qualite: c.directionFonction ?? "Direction" };
  if (c.presidenceNom) return { nom: c.presidenceNom, qualite: c.presidenceQualite ?? "Présidence" };
  return { nom: "", qualite: "La direction" };
}

async function courrier(c: Coordonnees, titre: string, dessiner: (outils: Outils) => void, signature?: Uint8Array | null) {
  const pdf = await PDFDocument.create();
  pdf.setTitle(titre);
  pdf.setAuthor(c.sigle);
  const page = pdf.addPage([A4.l, A4.h]);
  const normale = await pdf.embedFont(StandardFonts.Helvetica);
  const grasse = await pdf.embedFont(StandardFonts.HelveticaBold);
  const outils = new Outils(page, normale, grasse);
  // En-tête : le logo de l'école, puis ses coordonnées.
  const logo = await pdf.embedJpg(copieIndependante(Buffer.from(LOGO_EMI4M, "base64")));
  page.drawImage(logo, { x: MARGE, y: outils.y - 44, width: (logo.width * 52) / logo.height, height: 52 });
  const xEcole = MARGE + 64;
  outils.ligne(c.nom, { police: grasse, taille: 11, couleur: ARDOISE, x: xEcole });
  for (const l of c.adresse.trim().split(/\s*\r?\n\s*/)) outils.ligne(l, { taille: 9, couleur: GRIS, x: xEcole });
  if (c.siret) outils.ligne(`SIRET ${c.siret}`, { taille: 9, couleur: GRIS, x: xEcole });
  if (c.email || c.telephone) outils.ligne([c.telephone, c.email].filter(Boolean).join(" · "), { taille: 9, couleur: GRIS, x: xEcole });
  outils.y -= 18;
  dessiner(outils);
  // Signature enregistrée de la direction, posée à l'emplacement réservé par le courrier.
  const place = outils.emplacementSignature;
  if (signature && place) {
    const image = await pdf.embedPng(copieIndependante(signature));
    const echelle = Math.min(160 / image.width, 48 / image.height);
    page.drawImage(image, { x: place.x, y: place.y, width: image.width * echelle, height: image.height * echelle });
  }
  return pdf.save();
}

class Outils {
  y = A4.h - MARGE;
  constructor(
    private page: PDFPage,
    private normale: PDFFont,
    private grasse: PDFFont
  ) {}
  ligne(t: string, o: { police?: PDFFont; taille?: number; couleur?: typeof TEXTE; x?: number; droite?: boolean } = {}) {
    const police = o.police ?? this.normale;
    const taille = o.taille ?? 10.5;
    const texte = nettoyer(t, police);
    const x = o.droite ? A4.l - MARGE - police.widthOfTextAtSize(texte, taille) : (o.x ?? MARGE);
    this.page.drawText(texte, { x, y: this.y, size: taille, font: police, color: o.couleur ?? TEXTE });
    this.y -= taille * 1.45;
  }
  paragraphe(t: string, o: { police?: PDFFont; taille?: number; x?: number } = {}) {
    const police = o.police ?? this.normale;
    const taille = o.taille ?? 10.5;
    const x = o.x ?? MARGE;
    for (const l of decouperLignes(t, A4.l - MARGE - x, (s) => police.widthOfTextAtSize(nettoyer(s, police), taille))) this.ligne(l, { police, taille, x });
    this.y -= 7;
  }
  gras(t: string, taille = 10.5) {
    this.paragraphe(t, { police: this.grasse, taille });
  }
  espace(n: number) {
    this.y -= n;
  }
  // Réserve la place de la signature manuscrite et la retient pour `courrier`.
  reserverSignature(x = 330, hauteur = 48) {
    this.emplacementSignature = { x, y: this.y - hauteur };
    this.y -= hauteur + 4;
  }
  emplacementSignature: { x: number; y: number } | null = null;
}

export interface DonneesDepartCourrier {
  salarie: PersonneCourrier & { poste: string | null; embaucheLe: Date | null; dateNaissance: Date | null };
  notifieLe: Date;
  dernierJour: Date;
  preavisMois: number | null;
  preavisDispense: boolean;
}

// Accusé de réception d'une lettre de démission.
export async function genererAccuseDemission(c: Coordonnees, d: DonneesDepartCourrier): Promise<Uint8Array> {
  const s = d.salarie;
  const sig = signataire(c);
  return courrier(c, `Accusé de réception de démission, ${s.prenom} ${s.nom}`, (o) => {
    o.ligne(`${civilite(s) === "Madame, Monsieur" ? "" : `${civilite(s)} `}${s.prenom} ${s.nom.toUpperCase()}`, { x: 330 });
    o.espace(18);
    o.ligne(`${villeDe(c.adresse) ? `À ${villeDe(c.adresse)}, l` : "L"}e ${jourLong(aujourdHui())}`, { droite: true });
    o.espace(16);
    o.gras("Objet : accusé de réception de votre démission");
    o.espace(6);
    o.paragraphe(`${civilite(s)},`);
    o.paragraphe(
      `Nous accusons réception de votre lettre de démission${s.poste ? ` de votre poste de ${s.poste.toLowerCase()}` : ""}, reçue le ${jourLong(d.notifieLe)}.`
    );
    if (d.preavisDispense) {
      o.paragraphe(`Comme convenu ensemble, vous êtes dispensé${accord(s, "e", "", "(e)")} d'effectuer votre préavis. Votre contrat de travail prendra fin le ${jourLong(d.dernierJour)}.`);
    } else if (d.preavisMois) {
      o.paragraphe(
        `Conformément à la convention collective ÉCLAT, votre préavis de ${d.preavisMois} mois court à compter de cette date. Votre dernier jour de travail dans l'école sera le ${jourLong(d.dernierJour)}.`
      );
    } else {
      o.paragraphe(`Votre contrat de travail prendra fin le ${jourLong(d.dernierJour)}.`);
    }
    o.paragraphe(
      "À cette date, nous vous remettrons votre certificat de travail, votre attestation destinée à France Travail et votre reçu pour solde de tout compte. Nous vous informerons aussi de vos droits au maintien de la mutuelle et de la prévoyance (portabilité)."
    );
    o.paragraphe(`Nous vous remercions pour le travail accompli au sein de l'école et vous prions d'agréer, ${civilite(s)}, l'expression de nos salutations distinguées.`);
    o.espace(18);
    o.ligne(`Pour l'${c.sigle},`, { x: 330 });
    o.ligne([sig.nom, sig.qualite].filter(Boolean).join(", "), { x: 330 });
  });
}

// Certificat de travail (art. D1234-6 du Code du travail), avec la mention de la portabilité.
export async function genererCertificatTravail(c: Coordonnees, d: DonneesDepartCourrier): Promise<Uint8Array> {
  const s = d.salarie;
  const sig = signataire(c);
  return courrier(c, `Certificat de travail, ${s.prenom} ${s.nom}`, (o) => {
    o.espace(10);
    o.gras("CERTIFICAT DE TRAVAIL", 14);
    o.espace(10);
    const qui = `${civilite(s) === "Madame, Monsieur" ? "" : `${civilite(s)} `}${s.prenom} ${s.nom.toUpperCase()}`;
    o.paragraphe(
      `Je soussigné${sig.nom ? `(e) ${sig.nom}` : "(e)"}, ${sig.qualite.toLowerCase()} de l'association ${c.nom} (${c.sigle}), ${c.adresse.trim().split(/\s*\r?\n\s*/).join(", ")}${c.siret ? `, SIRET ${c.siret}` : ""}, certifie que ${qui}${s.dateNaissance ? `, né${accord(s, "e", "", "(e)")} le ${jourLong(s.dateNaissance)},` : ""} a été employé${accord(s, "e", "", "(e)")} par l'association du ${s.embaucheLe ? jourLong(s.embaucheLe) : "…"} au ${jourLong(d.dernierJour)}, en qualité de ${s.poste ? s.poste.toLowerCase() : "…"}.`
    );
    o.paragraphe(
      `${qui} bénéficie, ${accord(s, "si elle", "s'il", "s'il ou elle")} remplit les conditions prévues par l'article L.911-8 du Code de la sécurité sociale, du maintien à titre gratuit des garanties de frais de santé et de prévoyance en vigueur dans l'association (portabilité), pendant une durée égale à celle de son dernier contrat de travail, dans la limite de 12 mois.`
    );
    o.paragraphe(`${qui} nous quitte libre de tout engagement.`);
    o.paragraphe("Certificat délivré pour servir et valoir ce que de droit.");
    o.espace(10);
    o.ligne(`${villeDe(c.adresse) ? `Fait à ${villeDe(c.adresse)}, l` : "L"}e ${jourLong(aujourdHui())}`, { x: 330 });
    o.espace(6);
    o.ligne([sig.nom, sig.qualite].filter(Boolean).join(", "), { x: 330 });
  });
}

// --- Attestation de travail ---

export interface DonneesAttestation {
  salarie: PersonneCourrier;
  fonction: string; // « professeure de violoncelle »
  enPoste: boolean; // exerce aujourd'hui, sinon a exercé
  debut: Date | null;
  fin: Date | null;
  precisions: string | null;
  emiseLe: Date;
}

// Phrase de la période : « depuis le 1er octobre 2021 », « du 1er octobre 2022 au 30 septembre 2025 ».
export function periodeAttestation(d: DonneesAttestation) {
  if (d.enPoste) return d.debut ? ` depuis le ${jourLong(d.debut)}` : "";
  if (d.debut && d.fin) return `, du ${jourLong(d.debut)} au ${jourLong(d.fin)}`;
  if (d.fin) return ` jusqu'au ${jourLong(d.fin)}`;
  return d.debut ? ` à compter du ${jourLong(d.debut)}` : "";
}

// Attestation de travail remise au salarié (ou à l'ancien salarié) à sa demande : elle dit
// qu'il exerce, ou qu'il a exercé, telle fonction dans l'école. La signature de la direction
// est apposée par l'appli quand elle est enregistrée.
export async function genererAttestationTravail(c: Coordonnees, d: DonneesAttestation, signature?: Uint8Array | null): Promise<Uint8Array> {
  const s = d.salarie;
  const sig = signataire(c);
  const qui = `${civilite(s) === "Madame, Monsieur" ? "" : `${civilite(s)} `}${s.nom.toUpperCase()} ${s.prenom}`;
  return courrier(
    c,
    `Attestation de travail, ${s.prenom} ${s.nom}`,
    (o) => {
      o.espace(10);
      o.gras("ATTESTATION DE TRAVAIL", 14);
      o.espace(10);
      o.paragraphe(
        `Je soussigné${sig.nom ? `(e) ${sig.nom}` : "(e)"}, ${sig.qualite.toLowerCase()} de l'association ${c.nom} (${c.sigle}), établie ${c.adresse.trim().split(/\s*\r?\n\s*/).join(", ")}${c.siret ? `, SIRET ${c.siret}` : ""}, atteste et certifie que ${qui} ${d.enPoste ? "exerce" : `a exercé`} en qualité de ${d.fonction} au sein de notre établissement${periodeAttestation(d)}.`
      );
      if (d.precisions) o.paragraphe(d.precisions);
      o.paragraphe(`Cette attestation est délivrée à la demande de l'intéressé${accord(s, "e", "", "(e)")} pour servir et valoir ce que de droit.`);
      o.espace(10);
      o.ligne(`${villeDe(c.adresse) ? `Fait à ${villeDe(c.adresse)}, l` : "L"}e ${jourLong(d.emiseLe)}`, { x: 330 });
      o.ligne([sig.nom, sig.qualite].filter(Boolean).join(", "), { x: 330 });
      o.reserverSignature();
    },
    signature
  );
}

// --- Registre unique du personnel ---

export interface LigneRegistre {
  nom: string;
  prenom: string;
  sexe: string | null;
  dateNaissance: Date | null;
  nationalite: string | null;
  poste: string | null;
  qualification: string | null;
  contrat: string;
  embaucheLe: Date | null;
  sortieLe: Date | null;
  titreSejour: string | null;
}

const COLONNES: { titre: string; largeur: number; valeur: (l: LigneRegistre, i: number) => string }[] = [
  { titre: "N°", largeur: 24, valeur: (_l, i) => String(i + 1) },
  { titre: "Nom et prénoms", largeur: 110, valeur: (l) => `${l.nom.toUpperCase()} ${l.prenom}` },
  { titre: "Sexe", largeur: 30, valeur: (l) => l.sexe ?? "" },
  { titre: "Né(e) le", largeur: 56, valeur: (l) => jourCourt(l.dateNaissance) },
  { titre: "Nationalité", largeur: 62, valeur: (l) => l.nationalite ?? "" },
  { titre: "Emploi", largeur: 104, valeur: (l) => l.poste ?? "" },
  { titre: "Qualification", largeur: 92, valeur: (l) => l.qualification ?? "" },
  { titre: "Contrat", largeur: 84, valeur: (l) => l.contrat },
  { titre: "Entrée", largeur: 56, valeur: (l) => jourCourt(l.embaucheLe) },
  { titre: "Sortie", largeur: 56, valeur: (l) => jourCourt(l.sortieLe) },
  { titre: "Titre de séjour (type, n°)", largeur: 88, valeur: (l) => l.titreSejour ?? "" },
];

export async function genererRegistrePersonnel(c: Coordonnees, lignes: LigneRegistre[]): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(`Registre unique du personnel, ${c.sigle}`);
  pdf.setAuthor(c.sigle);
  const normale = await pdf.embedFont(StandardFonts.Helvetica);
  const grasse = await pdf.embedFont(StandardFonts.HelveticaBold);
  const L = A4.h; // paysage
  const H = A4.l;
  const marge = 30;
  const taille = 7.5;
  const interligne = 9.5;
  let page = pdf.addPage([L, H]);
  let y = H - marge;
  let numeroPage = 1;

  const ecrire = (p: PDFPage, t: string, x: number, yy: number, police: PDFFont, t2 = taille, couleur = TEXTE) =>
    p.drawText(nettoyer(t, police), { x, y: yy, size: t2, font: police, color: couleur });
  const entete = () => {
    ecrire(page, `Registre unique du personnel · ${c.nom} (${c.sigle})${c.siret ? ` · SIRET ${c.siret}` : ""}`, marge, y, grasse, 10, ARDOISE);
    ecrire(page, `Édité le ${jourLong(aujourdHui())} · page ${numeroPage}`, L - marge - 140, y, normale, 8, GRIS);
    y -= 18;
    let x = marge;
    page.drawRectangle({ x: marge, y: y - 4, width: L - 2 * marge, height: 14, color: rgb(0.93, 0.95, 0.97) });
    for (const col of COLONNES) {
      ecrire(page, col.titre, x + 2, y, grasse, 7);
      x += col.largeur;
    }
    y -= 16;
  };
  entete();
  lignes.forEach((l, i) => {
    const cellules = COLONNES.map((col) => decouperLignes(col.valeur(l, i), col.largeur - 4, (s) => normale.widthOfTextAtSize(nettoyer(s, normale), taille)));
    const hauteur = Math.max(1, ...cellules.map((x) => x.length)) * interligne + 4;
    if (y - hauteur < marge + 20) {
      page = pdf.addPage([L, H]);
      numeroPage++;
      y = H - marge;
      entete();
    }
    let x = marge;
    cellules.forEach((lignesCellule, k) => {
      lignesCellule.forEach((t, j) => ecrire(page, t, x + 2, y - j * interligne, normale));
      x += COLONNES[k].largeur;
    });
    y -= hauteur;
    page.drawLine({ start: { x: marge, y: y + interligne - 2 }, end: { x: L - marge, y: y + interligne - 2 }, thickness: 0.4, color: rgb(0.85, 0.87, 0.9) });
  });
  const pages = pdf.getPages();
  pages[pages.length - 1].drawText(
    nettoyer("Registre tenu dans l'ordre des embauches (art. L1221-13 et D1221-23 du Code du travail). À conserver 5 ans après le départ de chaque salarié.", normale),
    { x: marge, y: marge, size: 7, font: normale, color: GRIS }
  );
  return pdf.save();
}
