import { db } from "@/lib/db";
import { deposerFichierMutuelle } from "@/lib/drive";
import { envoyerMailRelanceMutuelle } from "@/lib/mail";
import {
  accepteLibelle,
  delaiRetour,
  ETAPES_EMPLOYEUR,
  LIBELLE_PIECE,
  nomDossierSalarie,
  nomFichierDocument,
  nomFichierPiece,
  resteAFaireSalarie,
  etatDossier,
  type TypePiece,
} from "@/lib/mutuelle";
import { genererDispense, signerBulletin } from "@/lib/mutuellePdf";
import { nbPages } from "@/lib/pdfPages";
import { creerZip, type FichierZip } from "@/lib/zip";

export function chargerDossier(id: string) {
  return db.dossierMutuelle.findUnique({
    where: { id },
    include: {
      user: { select: { id: true, prenom: true, email: true, actif: true } },
      pieces: { select: { id: true, type: true, libelle: true, nomFichier: true, deposeLe: true, driveUrl: true }, orderBy: { deposeLe: "asc" } },
      volet2: { select: { signeLe: true, nbACouvrir: true, nbCertificats: true, piecesVerifiees: true } },
    },
  });
}
export type DossierComplet = NonNullable<Awaited<ReturnType<typeof chargerDossier>>>;

export { etatDossier };

// Le document du dossier dans son état du moment : la demande de dispense (cochée, signée
// ou non), ou le bulletin pré-rempli avec les signatures déjà posées. null sans bulletin.
export async function documentDossier(id: string, version?: "DISPENSE" | "AFFILIATION"): Promise<{ pdf: Uint8Array; nomFichier: string } | null> {
  const trouve = await db.dossierMutuelle.findUnique({ where: { id } });
  if (!trouve || trouve.categorie === "RETRAITE") return null;
  // Version à imprimer demandée (bulletin ou dispense), quel que soit le choix enregistré.
  const d = version && version !== (trouve.choix === "DISPENSE" ? "DISPENSE" : "AFFILIATION") ? { ...trouve, choix: version, salarieSigneLe: null, employeurSigneLe: null } : trouve;
  const signe = !!d.salarieSigneLe;
  if (d.choix === "DISPENSE") {
    const pdf = await genererDispense({
      nom: d.nom,
      prenom: d.prenom,
      motif: d.motifDispense,
      signature: d.salarieSigneLe && d.salarieSignature ? { image: d.salarieSignature, signeLe: d.salarieSigneLe } : null,
    });
    return { pdf, nomFichier: nomFichierDocument(d, "DISPENSE", signe) };
  }
  // Signé à la main et redéposé : la signature de l'employeur se pose sur ce document-là. Un
  // bulletin rempli à la main après la signature dans l'appli fait foi (le pré-rempli signé
  // pouvait être incomplet : n° de sécu, naissance, adresse).
  const papier = version
    ? null
    : await db.pieceMutuelle.findFirst({ where: { dossierId: id, type: "DOCUMENT_SIGNE" }, orderBy: { deposeLe: "desc" }, select: { contenu: true, deposeLe: true } });
  const papierFaitFoi = !!papier && (!d.salarieSigneLe || papier.deposeLe > d.salarieSigneLe);
  const base = papierFaitFoi ? papier.contenu : d.bulletinPdf;
  if (!base) return null;
  const pdf = await signerBulletin({
    original: base,
    salarie: !papierFaitFoi && d.salarieSigneLe && d.salarieSignature ? { image: d.salarieSignature, signeLe: d.salarieSigneLe } : null,
    employeur:
      d.employeurSigneLe && d.employeurSignature
        ? { image: d.employeurSignature, signeLe: d.employeurSigneLe, nom: d.employeurNom ?? "Pour l'employeur" }
        : null,
  });
  return { pdf, nomFichier: nomFichierDocument(d, "AFFILIATION", signe || !!papier || !!d.employeurSigneLe) };
}

const dossiersDrive = (d: { nom: string; prenom: string; choix: string }) =>
  d.choix === "DISPENSE" ? ["03_Dispenses", nomDossierSalarie(d)] : ["02_Salaries", nomDossierSalarie(d)];

// Range (ou remplace) le document signé dans le Drive. false si le Drive est indisponible.
export async function archiverDocument(id: string): Promise<boolean> {
  try {
    const d = await db.dossierMutuelle.findUnique({ where: { id }, select: { nom: true, prenom: true, choix: true, documentDriveId: true } });
    const doc = await documentDossier(id);
    if (!d || !doc) return false;
    const depot = await deposerFichierMutuelle({
      dossiers: dossiersDrive(d),
      nomFichier: doc.nomFichier,
      contenu: doc.pdf,
      mimeType: "application/pdf",
      fichierExistantId: d.documentDriveId,
    });
    if (!depot) return false;
    await db.dossierMutuelle.update({ where: { id }, data: { documentDriveId: depot.id, documentUrl: depot.url } });
    return true;
  } catch (erreur) {
    console.error("Document mutuelle non rangé dans le Drive :", erreur);
    return false;
  }
}

// Une pièce déposée (par le salarié ou la direction) : gardée dans l'appli, copiée dans le
// Drive. Renvoie false si la copie Drive n'a pas pu se faire (la pièce est quand même là).
export async function enregistrerPiece(params: {
  dossierId: string;
  type: TypePiece;
  libelle?: string | null;
  pdf: Uint8Array;
  deposeParId: string | null;
}): Promise<boolean> {
  const d = await db.dossierMutuelle.findUnique({ where: { id: params.dossierId }, select: { nom: true, prenom: true, choix: true } });
  if (!d) return false;
  const nomFichier = nomFichierPiece(d, params.type, "pdf", params.libelle);
  const piece = await db.pieceMutuelle.create({
    data: {
      dossierId: params.dossierId,
      type: params.type,
      libelle: accepteLibelle(params.type) ? params.libelle?.trim() || null : null,
      contenu: Uint8Array.from(params.pdf),
      pages: await nbPages(params.pdf).catch(() => 1),
      mimeType: "application/pdf",
      nomFichier,
      deposeParId: params.deposeParId,
    },
    select: { id: true },
  });
  try {
    const depot = await deposerFichierMutuelle({
      dossiers: params.type === "JUSTIFICATIF_DISPENSE" ? ["03_Dispenses", nomDossierSalarie(d)] : dossiersDrive(d),
      nomFichier,
      contenu: params.pdf,
      mimeType: "application/pdf",
    });
    if (!depot) return false;
    await db.pieceMutuelle.update({ where: { id: piece.id }, data: { driveFileId: depot.id, driveUrl: depot.url } });
    return true;
  } catch (erreur) {
    console.error("Pièce mutuelle non copiée dans le Drive :", erreur);
    return false;
  }
}

// Mail de rappel au salarié : ce qui lui reste à faire. Renvoie un message d'erreur, ou null.
export async function relancerSalarie(id: string, urlBase: string): Promise<string | null> {
  const d = await chargerDossier(id);
  if (!d || d.categorie === "RETRAITE") return "Dossier introuvable.";
  if (!d.user?.email || !d.user.actif) return "Ce dossier n'est relié à aucun compte actif dans l'appli.";
  const reste = resteAFaireSalarie(etatDossier(d));
  if (reste.length === 0) return `${d.prenom} n'a plus rien à fournir.`;
  try {
    await envoyerMailRelanceMutuelle({ prof: { prenom: d.user.prenom, email: d.user.email }, reste, delai: delaiRetour(new Date()), url: `${urlBase}/mutuelle` });
  } catch (erreur) {
    console.error("Relance mutuelle non envoyée :", erreur);
    return "Le mail n'a pas pu partir. Réessayez.";
  }
  await db.dossierMutuelle.update({ where: { id }, data: { relanceLe: new Date() } });
  return null;
}

// Les étapes employeur existent dès la première ouverture de la page.
export async function etapesEmployeur() {
  const existantes = await db.etapeMutuelle.findMany({ orderBy: { ordre: "asc" }, omit: { contenu: true } });
  const manquantes = ETAPES_EMPLOYEUR.map((e, ordre) => ({ ...e, ordre })).filter((e) => !existantes.some((x) => x.cle === e.cle));
  if (manquantes.length === 0) return existantes;
  await db.etapeMutuelle.createMany({ data: manquantes, skipDuplicates: true });
  return db.etapeMutuelle.findMany({ orderBy: { ordre: "asc" }, omit: { contenu: true } });
}

// L'archive pour le courtier : pièces employeur déposées, puis pour chaque salarié affilié
// son bulletin signé, son RIB, son attestation ameli et ses autres pièces. Les dispenses
// restent chez l'employeur (pas d'envoi à APICIL). Un récapitulatif en tête.
export async function archiveCourtier(): Promise<{ zip: Uint8Array; nomFichier: string }> {
  const fichiers: FichierZip[] = [];
  const recap: string[] = ["Dossier mutuelle APICIL, EMI4M, effet au 1er janvier 2027", `Archive préparée le ${new Date().toLocaleDateString("fr-FR", { timeZone: "Europe/Paris" })}`, ""];

  const etapes = await db.etapeMutuelle.findMany({ orderBy: { ordre: "asc" } });
  recap.push("Pièces employeur :");
  for (const e of etapes) {
    // Pièce sans fichier mais faite (ex. cabinet comptable) : la note dit où la trouver.
    recap.push(`  - ${e.libelle} : ${e.contenu ? "jointe" : e.faitLe ? (e.commentaire ?? "fait") : "à suivre"}`);
    if (e.contenu && e.nomFichier) fichiers.push({ chemin: `01_Contrat_et_adhesion/${e.nomFichier}`, contenu: e.contenu });
  }

  recap.push("", "Salariés affiliés :");
  const dossiers = await db.dossierMutuelle.findMany({
    where: { categorie: "SALARIE", choix: { not: "DISPENSE" } },
    orderBy: [{ nom: "asc" }, { prenom: "asc" }],
    select: { id: true, nom: true, prenom: true, salarieSigneLe: true, employeurSigneLe: true, pieces: { where: { type: { not: "JUSTIFICATIF_DISPENSE" } } }, volet2: { select: { signeLe: true, nbACouvrir: true, nbCertificats: true, piecesVerifiees: true } } },
  });
  for (const d of dossiers) {
    const dossier = `02_Salaries/${nomDossierSalarie(d)}`;
    const manque: string[] = [];
    if (d.salarieSigneLe || d.pieces.some((p) => p.type === "DOCUMENT_SIGNE")) {
      const doc = await documentDossier(d.id);
      if (doc) fichiers.push({ chemin: `${dossier}/${doc.nomFichier}`, contenu: doc.pdf });
    } else manque.push("bulletin non signé par le salarié");
    if (!d.employeurSigneLe) manque.push("signature employeur");
    for (const type of ["RIB", "ATTESTATION_AMELI"] as const) if (!d.pieces.some((p) => p.type === type)) manque.push(LIBELLE_PIECE[type]);
    if (d.volet2) {
      if (!d.pieces.some((p) => p.type === "VOLET_2")) manque.push("volet 2 (ayants droit) non signé");
      const avecVolet2: TypePiece[] = [
        "PIECE_IDENTITE",
        ...(d.volet2.nbACouvrir > 0 ? (["ATTESTATION_AYANT_DROIT"] as const) : []),
        ...(d.volet2.nbCertificats > 0 ? (["CERTIFICAT_SCOLARITE"] as const) : []),
      ];
      for (const type of avecVolet2) if (!d.pieces.some((p) => p.type === type)) manque.push(LIBELLE_PIECE[type]);
    }
    for (const p of d.pieces.filter((x) => x.type !== "DOCUMENT_SIGNE")) fichiers.push({ chemin: `${dossier}/${p.nomFichier}`, contenu: p.contenu });
    recap.push(`  ${d.nom.toUpperCase()} ${d.prenom} : ${manque.length ? `incomplet (${manque.join(", ")})` : "complet"}`);
  }
  const nbDispenses = await db.dossierMutuelle.count({ where: { categorie: "SALARIE", choix: "DISPENSE" } });
  recap.push("", `Dispenses : ${nbDispenses}, conservées par l'employeur (non envoyées à APICIL).`);

  fichiers.unshift({ chemin: "LISEZMOI.txt", contenu: new TextEncoder().encode(recap.join("\r\n")) });
  const jour = new Date().toLocaleDateString("fr-CA", { timeZone: "Europe/Paris" });
  return { zip: creerZip(fichiers), nomFichier: `Mutuelle_APICIL_EMI4M_${jour}.zip` };
}
