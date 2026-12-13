import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { copieIndependante, nettoyer } from "@/lib/bulletinPdf";
import { LOGO_EMI4M } from "@/lib/bulletinLogos";
import { decouperLignes } from "@/lib/bulletinsCham";
import { minutesVersHeure } from "@/lib/agenda";
import { formaterMinutage, libelleLieu, libelleTypeEvenement } from "@/lib/saison";
import type { Coordonnees } from "@/lib/programmes";
import type { InfosDeclaration } from "@/lib/declarationSacem";
import { formaterEuros } from "@/lib/inventaire";

export interface EvenementReleve {
  titre: string;
  type: string;
  date: Date;
  heureDebutMinutes: number | null;
  commune: string | null;
  lieuPrecis: string | null;
  passages: {
    interpretes: string; // « Léa MARTIN (violon) »
    morceaux: { titre: string; compositeur: string; arrangeur: string | null; dureeSecondes: number }[];
    programmeLibre: string; // ancien programme sans détail des œuvres
  }[];
}

const LARGEUR = 595.28;
const HAUTEUR = 841.89;
const MARGE = 40;
const ARDOISE = rgb(0.17, 0.24, 0.31);
const GRIS = rgb(0.45, 0.49, 0.53);
const BORD = rgb(0.8, 0.82, 0.86);
const FOND = rgb(0.93, 0.95, 0.97);
const BLANC = rgb(1, 1, 1);
// Titre de l'œuvre, compositeur, arrangeur, interprètes, durée (515 pt au total).
const COLONNES = [160, 112, 82, 116, 45];
const TITRES_COLONNES = ["Titre de l'œuvre", "Compositeur", "Arrangeur", "Interprète(s)", "Durée"];
const TAILLE = 8.5;
const INTERLIGNE = 10.5;

const dateLongue = (d: Date) =>
  d.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const dateCourte = (d: Date) => d.toLocaleDateString("fr-FR", { timeZone: "UTC" });

// Le relevé des programmes à transmettre à la SACEM : en-tête avec les coordonnées de
// l'école, puis chaque représentation (date, lieu) et ses œuvres (titre, compositeur,
// arrangeur, interprètes, durée), et l'attestation finale. Avec `declaration`, c'est la
// déclaration d'une seule représentation : on y ajoute l'entrée, la fréquentation et l'état
// des recettes et dépenses.
export async function genererReleveSacem(params: {
  coordonnees: Coordonnees;
  debut: Date;
  finIncluse: Date;
  evenements: EvenementReleve[];
  declaration?: InfosDeclaration;
  signature?: Uint8Array | null; // signature de la direction (PNG), posée d'office sur une déclaration
}): Promise<Uint8Array> {
  const { coordonnees: c, debut, finIncluse, evenements, declaration } = params;
  // Signé par la direction, jamais par la présidence (le représentant légal n'y figure pas).
  const directeur = c.directionNom?.trim() || null;
  const unique = declaration ? evenements[0] : undefined;
  const periode = unique ? `du ${dateCourte(unique.date)}` : `du ${dateCourte(debut)} au ${dateCourte(finIncluse)}`;
  const nomDocument = unique ? `Déclaration SACEM — ${unique.titre} ${periode}` : `Relevé des programmes ${periode}`;
  const pdf = await PDFDocument.create();
  pdf.setTitle(`${nomDocument} — ${c.sigle}`);
  pdf.setAuthor(c.sigle);
  const normale = await pdf.embedFont(StandardFonts.Helvetica);
  const grasse = await pdf.embedFont(StandardFonts.HelveticaBold);
  const italique = await pdf.embedFont(StandardFonts.HelveticaOblique);
  const logo = await pdf.embedJpg(copieIndependante(Buffer.from(LOGO_EMI4M, "base64")));

  const texte = (page: PDFPage, t: string, x: number, y: number, taille: number, police: PDFFont, couleur = ARDOISE) =>
    page.drawText(nettoyer(t, police), { x, y, size: taille, font: police, color: couleur });
  const lignesDe = (t: string, largeur: number, police: PDFFont, taille = TAILLE) =>
    decouperLignes(nettoyer(t, police), largeur, (s) => police.widthOfTextAtSize(s, taille));

  let page = pdf.addPage([LARGEUR, HAUTEUR]);
  let y = HAUTEUR - MARGE;
  const nouvellePage = () => {
    page = pdf.addPage([LARGEUR, HAUTEUR]);
    y = HAUTEUR - MARGE;
  };
  const place = (hauteur: number) => {
    if (y - hauteur < MARGE + 24) {
      nouvellePage();
      return true;
    }
    return false;
  };

  // En-tête : logo, titre, coordonnées de l'école.
  page.drawImage(logo, { x: MARGE, y: y - 54, width: (logo.width * 54) / logo.height, height: 54 });
  texte(page, `${c.sigle} · ${c.nom}`, MARGE + 66, y - 14, 9, grasse, GRIS);
  texte(page, unique ? "Déclaration SACEM" : "Relevé des programmes", MARGE + 66, y - 34, 18, grasse);
  texte(page, unique ? `${unique.titre} · ${dateLongue(unique.date)}` : `Œuvres interprétées ${periode}`, MARGE + 66, y - 50, 10.5, normale, GRIS);
  y -= 72;

  const infos = [
    ...c.adresse.split(/\r?\n/).map((l) => l.trim()).filter(Boolean),
    [c.telephone && `Tél. ${c.telephone}`, c.email].filter(Boolean).join(" · "),
    c.siteWeb ?? "",
  ].filter(Boolean);
  const officiel = [
    c.siret && `SIRET : ${c.siret}`,
    c.numeroSacem && `N° client SACEM : ${c.numeroSacem}`,
    directeur && `Déclarant : ${directeur}, direction`,
  ].filter(Boolean) as string[];
  const hauteurBloc = Math.max(infos.length, officiel.length + 1) * 12 + 14;
  page.drawRectangle({ x: MARGE, y: y - hauteurBloc, width: LARGEUR - 2 * MARGE, height: hauteurBloc, color: FOND });
  infos.forEach((l, i) => texte(page, l, MARGE + 10, y - 16 - i * 12, 9, i === 0 ? grasse : normale));
  const nbOeuvres = evenements.reduce((n, e) => n + e.passages.reduce((m, p) => m + Math.max(p.morceaux.length, 1), 0), 0);
  [...officiel, `${evenements.length} représentation${evenements.length > 1 ? "s" : ""} · ${nbOeuvres} œuvre${nbOeuvres > 1 ? "s" : ""}`].forEach(
    (l, i) => texte(page, l, MARGE + 290, y - 16 - i * 12, 9, normale)
  );
  y -= hauteurBloc + 18;

  // Déclaration d'une représentation : la manifestation, l'entrée et la fréquentation,
  // l'état des recettes et des dépenses (« à compléter » quand ce n'est pas encore saisi).
  if (unique && declaration) {
    const d = declaration;
    const vide = "à compléter";
    const euros = (v: number | null) => (v == null ? vide : formaterEuros(v));
    const blocs: { titre: string; lignes: [string, string][] }[] = [
      {
        titre: "Manifestation",
        lignes: [
          ["Intitulé", unique.titre],
          ["Nature", libelleTypeEvenement(unique.type)],
          ["Date", `${dateLongue(unique.date)}${unique.heureDebutMinutes !== null ? ` à ${minutesVersHeure(unique.heureDebutMinutes)}` : ""}`],
          ["Lieu", libelleLieu(unique.commune ?? undefined, unique.lieuPrecis) || vide],
        ],
      },
      {
        titre: "Entrée et fréquentation",
        lignes: [
          ["Entrée", d.entreePayante ? "payante" : "gratuite"],
          ...(d.entreePayante ? ([["Prix des places", d.tarifs || vide]] as [string, string][]) : []),
          ["Spectateurs", d.entrees == null ? vide : String(d.entrees)],
          ["Jauge de la salle", d.jauge == null ? vide : `${d.jauge} places`],
        ],
      },
      {
        titre: "État des recettes et dépenses",
        lignes: [
          ["Recettes de billetterie (TTC)", d.entreePayante ? euros(d.recettesCentimes) : "aucune (entrée gratuite)"],
          ["Recettes annexes (buvette…)", d.recettesAnnexesCentimes == null ? "aucune" : formaterEuros(d.recettesAnnexesCentimes)],
          ["Budget des dépenses", euros(d.depensesCentimes)],
        ],
      },
    ];
    const largeurBloc = (LARGEUR - 2 * MARGE - 2 * 10) / 3;
    const hauteur = 20 + Math.max(...blocs.map((b) => b.lignes.reduce((n, [, v]) => n + 12 + lignesDe(v, largeurBloc - 16, normale, 8.5).length * 10.5, 0))) + 8;
    blocs.forEach((b, i) => {
      const x = MARGE + i * (largeurBloc + 10);
      page.drawRectangle({ x, y: y - hauteur, width: largeurBloc, height: hauteur, borderColor: BORD, borderWidth: 0.7 });
      texte(page, b.titre, x + 8, y - 14, 9, grasse);
      let yy = y - 30;
      for (const [libelle, valeur] of b.lignes) {
        texte(page, libelle, x + 8, yy, 7.5, normale, GRIS);
        yy -= 11;
        for (const l of lignesDe(valeur, largeurBloc - 16, normale, 8.5)) {
          texte(page, l, x + 8, yy, 8.5, valeur === vide ? italique : normale, valeur === vide ? GRIS : ARDOISE);
          yy -= 10.5;
        }
        yy -= 1;
      }
    });
    y -= hauteur + 18;
    texte(page, "Programme des œuvres interprétées", MARGE, y, 11, grasse);
    y -= 8;
  }

  const enteteTableau = () => {
    page.drawRectangle({ x: MARGE, y: y - 16, width: LARGEUR - 2 * MARGE, height: 16, color: ARDOISE });
    let x = MARGE;
    TITRES_COLONNES.forEach((t, i) => {
      texte(page, t, x + 4, y - 11.5, 8, grasse, BLANC);
      x += COLONNES[i];
    });
    y -= 16;
  };

  if (evenements.length === 0) {
    texte(page, "Aucune représentation sur cette période.", MARGE, y, 10, italique, GRIS);
  }

  for (const e of evenements) {
    // Bandeau de la représentation (gardé avec au moins une ligne du tableau).
    const lieu = libelleLieu(e.commune ?? undefined, e.lieuPrecis) || "Lieu non précisé";
    place(34 + 16 + 24);
    texte(page, `${dateLongue(e.date)}${e.heureDebutMinutes !== null ? ` à ${minutesVersHeure(e.heureDebutMinutes)}` : ""}`.replace(/^./, (l) => l.toUpperCase()), MARGE, y - 11, 10.5, grasse);
    texte(page, `${e.titre} (${libelleTypeEvenement(e.type).toLowerCase()}) · ${lieu}`, MARGE, y - 24, 9, normale, GRIS);
    y -= 32;
    enteteTableau();

    const lignes = e.passages.flatMap((p) =>
      p.morceaux.length > 0
        ? p.morceaux.map((m) => [m.titre, m.compositeur, m.arrangeur ?? "", p.interpretes, formaterMinutage(m.dureeSecondes)])
        : [[p.programmeLibre || "Programme non détaillé", "", "", p.interpretes, ""]]
    );
    if (lignes.length === 0) {
      place(20);
      texte(page, "Programme non renseigné.", MARGE + 4, y - 12, TAILLE, italique, GRIS);
      y -= 20;
    }
    let total = 0;
    e.passages.forEach((p) => p.morceaux.forEach((m) => (total += m.dureeSecondes)));
    for (const ligne of lignes) {
      const cellules = ligne.map((t, i) => lignesDe(t, COLONNES[i] - 8, i === 0 ? italique : normale));
      const hauteur = Math.max(...cellules.map((l) => l.length)) * INTERLIGNE + 6;
      if (place(hauteur)) enteteTableau();
      let x = MARGE;
      cellules.forEach((l, i) => {
        page.drawRectangle({ x, y: y - hauteur, width: COLONNES[i], height: hauteur, borderColor: BORD, borderWidth: 0.5 });
        l.forEach((t, k) => texte(page, t, x + 4, y - 10 - k * INTERLIGNE, TAILLE, i === 0 ? italique : normale));
        x += COLONNES[i];
      });
      y -= hauteur;
    }
    if (total > 0) {
      const t = `Durée totale des œuvres : ${formaterMinutage(total)}`;
      texte(page, t, LARGEUR - MARGE - normale.widthOfTextAtSize(t, 8), y - 11, 8, normale, GRIS);
      y -= 14;
    }
    y -= 14;
  }

  // Attestation.
  const signature = params.signature ? await pdf.embedPng(copieIndependante(params.signature)) : null;
  place(signature ? 84 : 60);
  y -= 6;
  texte(page, `${unique ? "Déclaration établie" : "Relevé établi"} d'après les programmes saisis par les professeurs dans l'appli ${c.sigle}.`, MARGE, y, 9, normale, GRIS);
  texte(page, `Certifié exact, le ${new Date().toLocaleDateString("fr-FR", { timeZone: "Europe/Paris" })}${directeur ? `, par ${directeur}, pour la direction` : ", par la direction"}.`, MARGE, y - 14, 9, normale);
  texte(page, "Signature de la direction :", MARGE + 330, y - 14, 9, normale);
  if (signature) {
    const { width, height } = signature.scaleToFit(150, 52);
    page.drawImage(signature, { x: MARGE + 330, y: y - 20 - height, width, height });
  }

  const pages = pdf.getPages();
  pages.forEach((p, i) => {
    const pied = `${c.sigle} — ${nomDocument} · page ${i + 1}/${pages.length}`;
    const l = normale.widthOfTextAtSize(nettoyer(pied, normale), 7.5);
    p.drawText(nettoyer(pied, normale), { x: (LARGEUR - l) / 2, y: 20, size: 7.5, font: normale, color: GRIS });
  });
  return pdf.save();
}
