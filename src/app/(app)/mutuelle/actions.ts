"use server";

import { revalidatePath } from "next/cache";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { lireSignature } from "@/lib/bulletinsCham";
import { MAIL_DIRECTION } from "@/lib/clesServeur";
import { mettreALaCorbeilleDrive } from "@/lib/drive";
import { estMotif, estTypePiece, PIECES_NOMMEES, VERSION_BULLETIN, VERSION_DISPENSE } from "@/lib/mutuelle";
import { archiverDocument, enregistrerPiece } from "@/lib/mutuelleServeur";
import { envoyerPush } from "@/lib/push";
import { scanEnPdf } from "@/lib/scanEnPdf";
import { manquesVolet2, normaliserVolet2 } from "@/lib/volet2";
import { colonnesDonnees, lireDonnees, rangerVolet2 } from "@/lib/volet2Serveur";

export type EtatAction = { succes: boolean; message?: string };

async function monDossier() {
  const session = await auth();
  if (!session?.user) return { erreur: "Non connecté." } as const;
  const dossier = await db.dossierMutuelle.findUnique({ where: { userId: session.user.id } });
  if (!dossier || dossier.categorie !== "SALARIE") return { erreur: "Vous n'avez pas de dossier mutuelle." } as const;
  return { session, dossier } as const;
}

function rafraichir() {
  revalidatePath("/mutuelle");
  revalidatePath("/admin/mutuelle");
  revalidatePath("/accueil");
}

// Affiliation ou dispense (avec son motif) : modifiable tant que rien n'est signé.
export async function choisirMutuelle(_e: EtatAction, fd: FormData): Promise<EtatAction> {
  const r = await monDossier();
  if ("erreur" in r) return { succes: false, message: r.erreur };
  const choix = fd.get("choix");
  const motif = fd.get("motif");
  if (choix !== "AFFILIATION" && choix !== "DISPENSE") return { succes: false, message: "Choisissez l'affiliation ou la dispense." };
  if (choix === "DISPENSE" && !estMotif(motif)) return { succes: false, message: "Choisissez le motif de la dispense." };
  if (r.dossier.salarieSigneLe) return { succes: false, message: "Vous avez déjà signé : pour changer, prévenez la direction." };
  await db.dossierMutuelle.update({
    where: { id: r.dossier.id },
    data: { choix, motifDispense: choix === "DISPENSE" ? (motif as never) : null },
  });
  rafraichir();
  return { succes: true, message: choix === "DISPENSE" ? "Dispense choisie. Relisez la demande, puis signez." : "Affiliation choisie. Relisez votre bulletin, puis signez." };
}

// Signature au doigt du bulletin d'affiliation (page 4, cadre « Salarié(e) ») ou de la
// demande de dispense.
export async function signerMutuelle(_e: EtatAction, fd: FormData): Promise<EtatAction> {
  const r = await monDossier();
  if ("erreur" in r) return { succes: false, message: r.erreur };
  const { session, dossier } = r;
  if (session.user.impersonation) return { succes: false, message: "Signature impossible en mode « connecté en tant que » : seul le salarié peut signer." };
  if (session.user.email === MAIL_DIRECTION) return { succes: false, message: "Le compte partagé de la direction ne signe pas." };
  if (dossier.salarieSigneLe) return { succes: true, message: "Vous avez déjà signé." };
  if (dossier.choix === "A_DECIDER") return { succes: false, message: "Choisissez d'abord l'affiliation ou la dispense." };
  if (dossier.choix === "DISPENSE" && !dossier.motifDispense) return { succes: false, message: "Choisissez d'abord le motif de la dispense." };
  if (dossier.choix === "AFFILIATION" && !dossier.bulletinPdf) return { succes: false, message: "Votre bulletin n'est pas encore prêt : la direction va le déposer." };
  if (fd.get("lu") !== "on") return { succes: false, message: "Cochez « Lu et approuvé »." };
  const signature = lireSignature(String(fd.get("signature") ?? ""));
  if (!signature) return { succes: false, message: "Signez dans le cadre, avec le doigt ou la souris." };

  const { count } = await db.dossierMutuelle.updateMany({
    where: { id: dossier.id, salarieSigneLe: null, choix: dossier.choix },
    data: {
      salarieSignature: Uint8Array.from(signature),
      salarieSigneLe: new Date(),
      salarieVersion: dossier.choix === "DISPENSE" ? VERSION_DISPENSE : VERSION_BULLETIN,
    },
  });
  if (count === 0) return { succes: false, message: "Votre dossier a changé entre-temps : rechargez la page." };
  const range = await archiverDocument(dossier.id);
  const direction = await db.user.findMany({ where: { role: "ADMIN", actif: true }, select: { id: true } });
  await envoyerPush(
    direction.map((u) => u.id),
    {
      titre: "Mutuelle",
      corps: `${dossier.prenom} ${dossier.nom} a signé ${dossier.choix === "DISPENSE" ? "sa demande de dispense" : "son bulletin d'affiliation"}.`,
      url: "/admin/mutuelle",
    }
  );
  rafraichir();
  return { succes: true, message: `Merci, c'est signé.${range ? "" : " (La copie sera rangée dans le Drive un peu plus tard.)"}` };
}

// Volet 2 (ayants droit, options) : la saisie s'enregistre même incomplète, tant que rien
// n'est signé.
export async function enregistrerVolet2(_e: EtatAction, fd: FormData): Promise<EtatAction> {
  const r = await monDossier();
  if ("erreur" in r) return { succes: false, message: r.erreur };
  let brut: unknown;
  try {
    brut = JSON.parse(String(fd.get("donnees") ?? ""));
  } catch {
    return { succes: false, message: "Saisie illisible : rechargez la page." };
  }
  const { count } = await db.volet2Mutuelle.updateMany({ where: { dossierId: r.dossier.id, signeLe: null }, data: colonnesDonnees(normaliserVolet2(brut)) });
  if (count === 0) return { succes: false, message: "Le volet 2 est déjà signé, ou n'est plus demandé : rechargez la page." };
  rafraichir();
  return { succes: true, message: "Enregistré." };
}

// Signature du volet 2 : bulletin (page 5) et, en cas de prélèvement, mandat SEPA (page 7).
export async function signerVolet2(_e: EtatAction, fd: FormData): Promise<EtatAction> {
  const r = await monDossier();
  if ("erreur" in r) return { succes: false, message: r.erreur };
  const { session, dossier } = r;
  if (session.user.impersonation) return { succes: false, message: "Signature impossible en mode « connecté en tant que » : seul le salarié peut signer." };
  if (session.user.email === MAIL_DIRECTION) return { succes: false, message: "Le compte partagé de la direction ne signe pas." };
  const v = await db.volet2Mutuelle.findUnique({ where: { dossierId: dossier.id } });
  if (!v) return { succes: false, message: "Pas de volet 2 à signer." };
  if (v.signeLe) return { succes: true, message: "Vous avez déjà signé." };
  // On signe ce qu'on a relu : une saisie modifiée entre-temps (autre appareil) est refusée.
  if (fd.get("version") !== v.majLe.toISOString()) return { succes: false, message: "Votre saisie a changé entre-temps : rechargez la page et relisez le formulaire." };
  const donnees = lireDonnees(v.donnees);
  if (manquesVolet2(donnees).length > 0) return { succes: false, message: "Le formulaire n'est pas complet." };
  if (fd.get("lu") !== "on") return { succes: false, message: "Cochez « Lu et approuvé »." };
  if (donnees.paiement === "PRELEVEMENT" && fd.get("mandat") !== "on") return { succes: false, message: "Cochez l'autorisation de prélèvement." };
  const signature = lireSignature(String(fd.get("signature") ?? ""));
  if (!signature) return { succes: false, message: "Signez dans le cadre, avec le doigt ou la souris." };
  const { count } = await db.volet2Mutuelle.updateMany({
    where: { id: v.id, signeLe: null, majLe: v.majLe },
    data: { signature: Uint8Array.from(signature), signeLe: new Date() },
  });
  if (count === 0) return { succes: false, message: "Votre saisie a changé entre-temps : rechargez la page." };
  await rangerVolet2(dossier.id, session.user.id);
  const direction = await db.user.findMany({ where: { role: "ADMIN", actif: true }, select: { id: true } });
  await envoyerPush(
    direction.map((u) => u.id),
    { titre: "Mutuelle", corps: `${dossier.prenom} ${dossier.nom} a signé son volet 2 (ayants droit, options).`, url: "/admin/mutuelle" }
  );
  rafraichir();
  return { succes: true, message: "Merci, c'est signé." };
}

// Dépôt d'une pièce (RIB, attestation ameli, justificatif…) : un PDF, ou des photos passées
// au scanner, réunies en un PDF.
export async function deposerPieceMutuelle(_e: EtatAction, fd: FormData): Promise<EtatAction> {
  const r = await monDossier();
  if ("erreur" in r) return { succes: false, message: r.erreur };
  const type = fd.get("type");
  if (!estTypePiece(type)) return { succes: false, message: "Choisissez le type de document." };
  const libelle = String(fd.get("libelle") ?? "").trim().slice(0, 60);
  if (type === "AUTRE" && !libelle) return { succes: false, message: "Précisez de quel document il s'agit." };
  if (PIECES_NOMMEES.includes(type) && !libelle) return { succes: false, message: "Indiquez pour qui est ce document." };
  const pdf = await scanEnPdf(fd, "fichiers");
  if (!pdf) return { succes: false, message: "Ajoutez un PDF ou des photos." };
  if ("erreur" in pdf) return { succes: false, message: pdf.erreur };
  await enregistrerPiece({ dossierId: r.dossier.id, type, libelle, pdf, deposeParId: r.session.user.id });
  rafraichir();
  return { succes: true, message: "Document reçu, merci." };
}

// Le salarié peut retirer une pièce qu'il a lui-même déposée (erreur de fichier).
export async function retirerPieceMutuelle(fd: FormData) {
  const r = await monDossier();
  if ("erreur" in r) return;
  const p = await db.pieceMutuelle.findUnique({ where: { id: String(fd.get("id") ?? "") }, select: { id: true, dossierId: true, deposeParId: true, driveFileId: true } });
  if (!p || p.dossierId !== r.dossier.id || p.deposeParId !== r.session.user.id) return;
  // Le volet 2 signé dans l'appli ne se retire pas comme une photo : la direction le rouvre.
  if (await db.volet2Mutuelle.findFirst({ where: { pieceId: p.id }, select: { id: true } })) return;
  await db.pieceMutuelle.delete({ where: { id: p.id } });
  if (p.driveFileId) await mettreALaCorbeilleDrive(p.driveFileId).catch(() => {});
  rafraichir();
}

// Le salarié a rempli et signé à la main le document imprimé (bulletin ou dispense) : il le
// redépose (PDF ou photos de chaque page). Le dépôt vaut signature et enregistre son choix.
export async function deposerDocumentPapier(_e: EtatAction, fd: FormData): Promise<EtatAction> {
  const r = await monDossier();
  if ("erreur" in r) return { succes: false, message: r.erreur };
  const quoi = fd.get("quoi");
  if (quoi !== "AFFILIATION" && quoi !== "DISPENSE") return { succes: false, message: "Indiquez s'il s'agit du bulletin ou de la demande de dispense." };
  if (r.dossier.salarieSigneLe) return { succes: false, message: "Vous avez déjà signé dans l'appli : pour changer, prévenez la direction." };
  const pdf = await scanEnPdf(fd, "fichiers");
  if (!pdf) return { succes: false, message: "Ajoutez le PDF, ou photographiez chaque page." };
  if ("erreur" in pdf) return { succes: false, message: pdf.erreur };
  await db.dossierMutuelle.update({
    where: { id: r.dossier.id },
    data: { choix: quoi, motifDispense: quoi === "DISPENSE" ? r.dossier.motifDispense : null },
  });
  await enregistrerPiece({ dossierId: r.dossier.id, type: "DOCUMENT_SIGNE", pdf, deposeParId: r.session.user.id });
  const direction = await db.user.findMany({ where: { role: "ADMIN", actif: true }, select: { id: true } });
  await envoyerPush(
    direction.map((u) => u.id),
    { titre: "Mutuelle", corps: `${r.dossier.prenom} ${r.dossier.nom} a déposé ${quoi === "DISPENSE" ? "sa demande de dispense" : "son bulletin"} signé à la main.`, url: "/admin/mutuelle" }
  );
  rafraichir();
  return { succes: true, message: "Document reçu, merci. Il vaut signature." };
}
