"use server";

import { revalidatePath } from "next/cache";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { lireSignature } from "@/lib/bulletinsCham";
import { deposerFichierMutuelle, mettreALaCorbeilleDrive, renommerFichierDrive } from "@/lib/drive";
import { estChoix, estMotif, estTypePiece, nomFichierPiece, PIECES_NOMMEES } from "@/lib/mutuelle";
import { archiverDocument, enregistrerPiece, relancerSalarie } from "@/lib/mutuelleServeur";
import { decouperParPage } from "@/lib/pdfPages";
import { scanEnPdf } from "@/lib/scanEnPdf";
import { urlBase } from "@/lib/url";
import { demanderVolet2, rouvrirVolet2 } from "@/lib/volet2Serveur";

export type EtatAction = { succes: boolean; message?: string };

async function direction() {
  const session = await auth();
  return session?.user?.role === "ADMIN" ? session : null;
}

function rafraichir() {
  revalidatePath("/admin/mutuelle");
  revalidatePath("/mutuelle");
  revalidatePath("/accueil");
}

const texte = (fd: FormData, nom: string, max: number) => String(fd.get(nom) ?? "").trim().slice(0, max) || null;
const date = (fd: FormData, nom: string) => {
  const v = String(fd.get(nom) ?? "");
  return /^\d{4}-\d{2}-\d{2}$/.test(v) ? new Date(`${v}T00:00:00Z`) : null;
};

// Choix, motif, note de suivi, date d'envoi à APICIL (et, pour un retraité, les dates loi Évin).
export async function modifierDossier(_e: EtatAction, fd: FormData): Promise<EtatAction> {
  if (!(await direction())) return { succes: false, message: "Réservé à la direction." };
  const d = await db.dossierMutuelle.findUnique({ where: { id: String(fd.get("id") ?? "") } });
  if (!d) return { succes: false, message: "Dossier introuvable." };
  if (d.categorie === "RETRAITE") {
    await db.dossierMutuelle.update({
      where: { id: d.id },
      data: { situation: texte(fd, "situation", 2000), departRetraiteLe: date(fd, "departRetraiteLe"), informeLe: date(fd, "informeLe") },
    });
    rafraichir();
    return { succes: true, message: "Enregistré." };
  }
  const choix = fd.get("choix");
  const motif = fd.get("motif");
  if (!estChoix(choix)) return { succes: false, message: "Choix inconnu." };
  if (choix !== d.choix && d.salarieSigneLe) return { succes: false, message: "Déjà signé : annulez d'abord la signature pour changer de choix." };
  await db.dossierMutuelle.update({
    where: { id: d.id },
    data: {
      choix,
      motifDispense: choix === "DISPENSE" && estMotif(motif) ? motif : choix === "DISPENSE" ? d.motifDispense : null,
      situation: texte(fd, "situation", 2000),
      envoyeApicilLe: date(fd, "envoyeApicilLe"),
    },
  });
  rafraichir();
  return { succes: true, message: "Enregistré." };
}

// Annule les signatures (erreur sur le bulletin, changement de choix) : le salarié signera à nouveau.
export async function annulerSignatures(fd: FormData) {
  if (!(await direction())) return;
  await db.dossierMutuelle.update({
    where: { id: String(fd.get("id") ?? "") },
    data: { salarieSignature: null, salarieSigneLe: null, salarieVersion: null, employeurSignature: null, employeurNom: null, employeurSigneLe: null },
  });
  rafraichir();
}

// Signature de l'employeur (cadre « Employeur » de la page 4), sur un ou plusieurs bulletins
// à la fois.
export async function signerCoteEmployeur(_e: EtatAction, fd: FormData): Promise<EtatAction> {
  if (!(await direction())) return { succes: false, message: "Réservé à la direction." };
  const ids = fd.getAll("ids").map(String).filter(Boolean);
  if (ids.length === 0) return { succes: false, message: "Cochez au moins un bulletin." };
  const nom = texte(fd, "signataire", 120);
  if (!nom) return { succes: false, message: "Indiquez le nom et la qualité du signataire." };
  if (fd.get("lu") !== "on") return { succes: false, message: "Cochez « Lu et approuvé »." };
  const signature = lireSignature(String(fd.get("signature") ?? ""));
  if (!signature) return { succes: false, message: "Signez dans le cadre." };
  const { count } = await db.dossierMutuelle.updateMany({
    where: { id: { in: ids }, categorie: "SALARIE", choix: { not: "DISPENSE" }, bulletinPdf: { not: null }, employeurSigneLe: null },
    data: { employeurSignature: Uint8Array.from(signature), employeurNom: nom, employeurSigneLe: new Date() },
  });
  let ranges = 0;
  for (const id of ids) if (await archiverDocument(id)) ranges++;
  rafraichir();
  return {
    succes: true,
    message: `${count} bulletin${count > 1 ? "s" : ""} signé${count > 1 ? "s" : ""} côté employeur.${ranges < ids.length ? " (Copie Drive à refaire plus tard pour certains.)" : ""}`,
  };
}

export async function relancer(_e: EtatAction, fd: FormData): Promise<EtatAction> {
  if (!(await direction())) return { succes: false, message: "Réservé à la direction." };
  const erreur = await relancerSalarie(String(fd.get("id") ?? ""), await urlBase());
  rafraichir();
  return erreur ? { succes: false, message: erreur } : { succes: true, message: "Rappel envoyé." };
}

// Une pièce déposée par la direction pour un salarié (attestation reçue par mail, papier…).
export async function deposerPieceDirection(_e: EtatAction, fd: FormData): Promise<EtatAction> {
  const session = await direction();
  if (!session) return { succes: false, message: "Réservé à la direction." };
  const dossierId = String(fd.get("dossierId") ?? "");
  const type = fd.get("type");
  if (!estTypePiece(type)) return { succes: false, message: "Choisissez le type de document." };
  const libelle = texte(fd, "libelle", 60);
  if (type === "AUTRE" && !libelle) return { succes: false, message: "Précisez de quel document il s'agit." };
  if (PIECES_NOMMEES.includes(type) && !libelle) return { succes: false, message: "Indiquez pour qui est ce document." };
  const pdf = await scanEnPdf(fd, "fichiers");
  if (!pdf) return { succes: false, message: "Ajoutez un PDF ou des photos." };
  if ("erreur" in pdf) return { succes: false, message: pdf.erreur };
  if (!(await db.dossierMutuelle.findUnique({ where: { id: dossierId }, select: { id: true } }))) return { succes: false, message: "Dossier introuvable." };
  await enregistrerPiece({ dossierId, type, libelle, pdf, deposeParId: session.user.impersonation?.direction.id ?? session.user.id });
  rafraichir();
  return { succes: true, message: "Document ajouté au dossier." };
}

// Pour qui est cette pièce : le prénom suit dans le nom du fichier, ici et dans le Drive.
export async function nommerPiece(fd: FormData) {
  if (!(await direction())) return;
  const p = await db.pieceMutuelle.findUnique({
    where: { id: String(fd.get("id") ?? "") },
    select: { id: true, type: true, driveFileId: true, dossier: { select: { nom: true, prenom: true } } },
  });
  if (!p || !PIECES_NOMMEES.includes(p.type)) return;
  const libelle = texte(fd, "libelle", 60);
  const nomFichier = nomFichierPiece(p.dossier, p.type, "pdf", libelle);
  await db.pieceMutuelle.update({ where: { id: p.id }, data: { libelle: libelle || null, nomFichier } });
  if (p.driveFileId) await renommerFichierDrive(p.driveFileId, nomFichier).catch(() => {});
  rafraichir();
}

// Un fichier qui réunit les attestations de plusieurs personnes : une pièce par page, pour
// que chacune porte son prénom et qu'on ne s'y perde plus.
export async function decouperPiece(fd: FormData) {
  const session = await direction();
  if (!session) return;
  const p = await db.pieceMutuelle.findUnique({
    where: { id: String(fd.get("id") ?? "") },
    select: { id: true, dossierId: true, type: true, contenu: true, driveFileId: true, deposeParId: true },
  });
  if (!p) return;
  const pages = await decouperParPage(p.contenu);
  if (pages.length < 2) return;
  for (const page of pages) await enregistrerPiece({ dossierId: p.dossierId, type: p.type, pdf: page, deposeParId: p.deposeParId });
  await db.pieceMutuelle.delete({ where: { id: p.id } });
  if (p.driveFileId) await mettreALaCorbeilleDrive(p.driveFileId).catch(() => {});
  rafraichir();
}

// Une attestation ou un certificat peut couvrir plusieurs personnes en un seul fichier : la
// direction le confirme ici, après avoir ouvert les pièces.
export async function marquerPiecesVerifiees(fd: FormData) {
  if (!(await direction())) return;
  const dossierId = String(fd.get("id") ?? "");
  const verifiees = fd.get("verifiees") === "1";
  await db.volet2Mutuelle.update({ where: { dossierId }, data: { piecesVerifiees: verifiees } }).catch(() => undefined);
  rafraichir();
}

export async function supprimerPiece(fd: FormData) {
  if (!(await direction())) return;
  const p = await db.pieceMutuelle.findUnique({ where: { id: String(fd.get("id") ?? "") }, select: { id: true, driveFileId: true } });
  if (!p) return;
  // Le volet 2 signé dans l'appli : retirer le PDF, c'est annuler la signature.
  const volet2 = await db.volet2Mutuelle.findFirst({ where: { pieceId: p.id }, select: { dossierId: true } });
  if (volet2) {
    await rouvrirVolet2(volet2.dossierId);
    rafraichir();
    return;
  }
  await db.pieceMutuelle.delete({ where: { id: p.id } });
  if (p.driveFileId) await mettreALaCorbeilleDrive(p.driveFileId).catch(() => {});
  rafraichir();
}

// Remplace le bulletin pré-rempli (nouvelle version du courtier, erreur corrigée) : les
// signatures déjà posées sont annulées.
export async function remplacerBulletin(_e: EtatAction, fd: FormData): Promise<EtatAction> {
  if (!(await direction())) return { succes: false, message: "Réservé à la direction." };
  const d = await db.dossierMutuelle.findUnique({ where: { id: String(fd.get("dossierId") ?? "") }, select: { id: true, nom: true, prenom: true } });
  if (!d) return { succes: false, message: "Dossier introuvable." };
  const pdf = await scanEnPdf(fd, "fichiers");
  if (!pdf) return { succes: false, message: "Ajoutez le PDF du bulletin." };
  if ("erreur" in pdf) return { succes: false, message: pdf.erreur };
  await db.dossierMutuelle.update({
    where: { id: d.id },
    data: {
      bulletinPdf: Uint8Array.from(pdf),
      bulletinNomFichier: `Bulletin_affiliation_${d.nom}_${d.prenom}.pdf`,
      salarieSignature: null,
      salarieSigneLe: null,
      salarieVersion: null,
      employeurSignature: null,
      employeurNom: null,
      employeurSigneLe: null,
    },
  });
  rafraichir();
  return { succes: true, message: "Bulletin enregistré." };
}

// --- Volet 2 (ayants droit, options) ---

// Ouvre le volet 2 dans le dossier du salarié et le prévient par mail et notification.
export async function demanderVolet2Salarie(_e: EtatAction, fd: FormData): Promise<EtatAction> {
  if (!(await direction())) return { succes: false, message: "Réservé à la direction." };
  const erreur = await demanderVolet2(String(fd.get("id") ?? ""), await urlBase());
  rafraichir();
  return erreur ? { succes: false, message: erreur } : { succes: true, message: "Demandé : le salarié est prévenu par mail." };
}

// Annule la signature du volet 2 pour correction : le salarié garde sa saisie et resigne.
export async function rouvrirVolet2Salarie(fd: FormData) {
  if (!(await direction())) return;
  await rouvrirVolet2(String(fd.get("id") ?? ""));
  rafraichir();
}

// Le salarié ne veut finalement pas d'extension (rien n'est signé) : la demande disparaît.
export async function retirerVolet2(fd: FormData) {
  if (!(await direction())) return;
  await db.volet2Mutuelle.deleteMany({ where: { dossierId: String(fd.get("id") ?? ""), signeLe: null } });
  rafraichir();
}

// --- Pièces employeur ---

export async function basculerEtape(fd: FormData) {
  if (!(await direction())) return;
  const cle = String(fd.get("cle") ?? "");
  await db.etapeMutuelle.update({ where: { cle }, data: { faitLe: fd.get("fait") === "1" ? new Date() : null } });
  rafraichir();
}

export async function noterEtape(fd: FormData) {
  if (!(await direction())) return;
  await db.etapeMutuelle.update({ where: { cle: String(fd.get("cle") ?? "") }, data: { commentaire: texte(fd, "commentaire", 500) } });
  rafraichir();
}

export async function deposerFichierEtape(_e: EtatAction, fd: FormData): Promise<EtatAction> {
  if (!(await direction())) return { succes: false, message: "Réservé à la direction." };
  const cle = String(fd.get("dossierId") ?? "");
  const etape = await db.etapeMutuelle.findUnique({ where: { cle }, select: { cle: true, libelle: true, driveFileId: true } });
  if (!etape) return { succes: false, message: "Pièce inconnue." };
  const pdf = await scanEnPdf(fd, "fichiers");
  if (!pdf) return { succes: false, message: "Ajoutez un PDF ou des photos." };
  if ("erreur" in pdf) return { succes: false, message: pdf.erreur };
  const nomFichier = `${etape.libelle.replace(/[\\/:*?"<>|«»]+/g, "").replace(/\s+/g, "_")}.pdf`;
  await db.etapeMutuelle.update({ where: { cle }, data: { contenu: Uint8Array.from(pdf), mimeType: "application/pdf", nomFichier, faitLe: new Date() } });
  try {
    const depot = await deposerFichierMutuelle({ dossiers: ["01_Contrat_et_adhesion"], nomFichier, contenu: pdf, mimeType: "application/pdf", fichierExistantId: etape.driveFileId });
    if (depot) await db.etapeMutuelle.update({ where: { cle }, data: { driveFileId: depot.id, driveUrl: depot.url } });
  } catch (erreur) {
    console.error("Pièce employeur non copiée dans le Drive :", erreur);
  }
  rafraichir();
  return { succes: true, message: "Fichier enregistré, pièce cochée." };
}

// --- Ajouts ---

export async function ajouterDossier(_e: EtatAction, fd: FormData): Promise<EtatAction> {
  if (!(await direction())) return { succes: false, message: "Réservé à la direction." };
  const userId = texte(fd, "userId", 40);
  const max = await db.dossierMutuelle.aggregate({ _max: { ordre: true } });
  const ordre = (max._max.ordre ?? 0) + 1;
  if (userId) {
    const u = await db.user.findUnique({ where: { id: userId }, select: { id: true, nom: true, prenom: true, dossierMutuelle: { select: { id: true } } } });
    if (!u) return { succes: false, message: "Salarié introuvable." };
    if (u.dossierMutuelle) return { succes: false, message: "Ce salarié a déjà un dossier." };
    await db.dossierMutuelle.create({ data: { userId: u.id, nom: u.nom, prenom: u.prenom, ordre } });
  } else {
    const nom = texte(fd, "nom", 60);
    const prenom = texte(fd, "prenom", 60);
    if (!nom || !prenom) return { succes: false, message: "Nom et prénom du retraité." };
    await db.dossierMutuelle.create({ data: { nom, prenom, categorie: "RETRAITE", ordre } });
  }
  rafraichir();
  return { succes: true, message: "Dossier ajouté." };
}
