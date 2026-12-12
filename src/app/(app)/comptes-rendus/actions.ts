"use server";

import { revalidatePath } from "next/cache";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { deposerCompteRendu, mettreALaCorbeilleDrive, renommerFichierDrive } from "@/lib/drive";
import { fichiersDuFormulaire } from "@/lib/envoiServeur";
import { libelleAnneeScolaire } from "@/lib/fraisRecap";
import { scanEnPdf } from "@/lib/scanEnPdf";
import {
  estTypeCompteRendu,
  extensionBureau,
  mimeCompteRendu,
  nomFichierCompteRendu,
  TITRE_MAX,
  TYPES_COMPTE_RENDU,
  type TypeCompteRendu,
} from "@/lib/comptesRendus";

export type EtatAction = { succes: boolean; message?: string };

const TAILLE_MAX = 10 * 1024 * 1024;
const DATE_ISO = /^\d{4}-\d{2}-\d{2}$/;
const champ = (fd: FormData, nom: string) => String(fd.get(nom) ?? "").trim();

async function estDirection() {
  const session = await auth();
  return session?.user.role === "ADMIN";
}

const REFUS: EtatAction = { succes: false, message: "Réservé à la direction." };

interface Fiche {
  type: TypeCompteRendu;
  titre: string;
  date: Date;
  annee: number;
}

function lireFiche(fd: FormData): Fiche | { erreur: string } {
  const type = champ(fd, "type");
  if (!estTypeCompteRendu(type)) return { erreur: "Choisissez bilan de projet ou compte rendu de réunion." };
  const titre = champ(fd, "titre").replace(/\s+/g, " ").slice(0, TITRE_MAX);
  if (!titre) return { erreur: "Donnez un titre au document." };
  const texteDate = champ(fd, "date");
  const date = new Date(`${texteDate}T00:00:00.000Z`);
  if (!DATE_ISO.test(texteDate) || Number.isNaN(date.getTime())) return { erreur: "Indiquez la date." };
  const annee = Number(champ(fd, "annee"));
  if (!Number.isInteger(annee) || annee < 1980 || annee > new Date().getUTCFullYear() + 1) return { erreur: "Choisissez l'année scolaire." };
  return { type, titre, date, annee };
}

const dossiersDrive = (f: { type: string; annee: number }) => [
  libelleAnneeScolaire(f.annee),
  TYPES_COMPTE_RENDU.find((t) => t.valeur === f.type)!.pluriel,
];

// Le fichier déposé : un PDF ou des photos (réunies en PDF), ou un document Word, Excel…
async function lireFichier(fd: FormData): Promise<{ contenu: Uint8Array<ArrayBuffer>; extension: string } | { erreur: string }> {
  const fichiers = await fichiersDuFormulaire(fd, "fichiers");
  if (fichiers.length === 1) {
    const octets = new Uint8Array(await fichiers[0].arrayBuffer());
    const extension = extensionBureau(fichiers[0].name, octets);
    if (extension) return octets.length > TAILLE_MAX ? { erreur: "Fichier trop lourd (10 Mo au plus)." } : { contenu: octets, extension };
  }
  const pdf = await scanEnPdf(fd, "fichiers");
  if (!pdf) return { erreur: "Choisissez le document (PDF, photos, Word…)." };
  if ("erreur" in pdf) return { erreur: fichiers.length === 1 ? "Ce fichier n'est pas lisible : déposez un PDF, des photos, ou un document Word, Excel ou LibreOffice." : pdf.erreur };
  return { contenu: Uint8Array.from(pdf), extension: "pdf" };
}

export async function ajouterCompteRendu(_etat: EtatAction, fd: FormData): Promise<EtatAction> {
  if (!(await estDirection())) return REFUS;
  const fiche = lireFiche(fd);
  if ("erreur" in fiche) return { succes: false, message: fiche.erreur };
  const fichier = await lireFichier(fd);
  if ("erreur" in fichier) return { succes: false, message: fichier.erreur };

  const nomFichier = nomFichierCompteRendu({ ...fiche, extension: fichier.extension });
  const { id } = await db.compteRendu.create({ data: { ...fiche, ...fichier, nomFichier }, select: { id: true } });
  const copie = await copierDansDrive(id, { ...fiche, ...fichier, nomFichier });
  revalidatePath("/comptes-rendus");
  return { succes: true, message: `« ${fiche.titre} » est en ligne pour les profs (${libelleAnneeScolaire(fiche.annee)}).${copie ? "" : SANS_COPIE}` };
}

const SANS_COPIE = " La copie dans le Drive n'a pas pu être faite : rouvrez « Modifier » et enregistrez pour réessayer.";

async function copierDansDrive(id: string, d: { type: string; annee: number; nomFichier: string; contenu: Uint8Array; extension: string }): Promise<boolean> {
  try {
    const copie = await deposerCompteRendu({ dossiers: dossiersDrive(d), nomFichier: d.nomFichier, contenu: d.contenu, mimeType: mimeCompteRendu(d.extension) });
    if (!copie) return false;
    await db.compteRendu.update({ where: { id }, data: { driveFileId: copie.id, driveUrl: copie.url } });
    return true;
  } catch (erreur) {
    console.error("Copie du compte rendu dans le Drive impossible :", erreur);
    return false;
  }
}

// Titre, date, année ou type corrigés ; la copie du Drive suit (renommée, ou rangée dans le
// dossier de sa nouvelle année).
export async function modifierCompteRendu(_etat: EtatAction, fd: FormData): Promise<EtatAction> {
  if (!(await estDirection())) return REFUS;
  const fiche = lireFiche(fd);
  if ("erreur" in fiche) return { succes: false, message: fiche.erreur };
  const avant = await db.compteRendu.findUnique({ where: { id: champ(fd, "id") } });
  if (!avant) return { succes: false, message: "Ce document n'existe plus." };

  const nomFichier = nomFichierCompteRendu({ ...fiche, extension: avant.extension });
  await db.compteRendu.update({ where: { id: avant.id }, data: { ...fiche, nomFichier } });

  let copie = true;
  const memeDossier = avant.annee === fiche.annee && avant.type === fiche.type;
  if (avant.driveFileId && memeDossier) {
    if (avant.nomFichier !== nomFichier) {
      try {
        await renommerFichierDrive(avant.driveFileId, nomFichier);
      } catch (erreur) {
        console.error("Copie du compte rendu non renommée dans le Drive :", erreur);
      }
    }
  } else {
    copie = await copierDansDrive(avant.id, { ...avant, ...fiche, nomFichier });
    // Copie à refaire : la fiche l'indique, et un nouvel enregistrement réessaie.
    if (!copie) await db.compteRendu.update({ where: { id: avant.id }, data: { driveFileId: null, driveUrl: null } });
    else if (avant.driveFileId) await mettreALaCorbeilleDrive(avant.driveFileId).catch((e) => console.error("Ancienne copie non retirée du Drive :", e));
  }
  revalidatePath("/comptes-rendus");
  return { succes: true, message: `Modifications enregistrées.${copie ? "" : SANS_COPIE}` };
}

// Retiré de l'appli ; sa copie part dans la corbeille du Drive (récupérable 30 jours).
export async function retirerCompteRendu(fd: FormData) {
  if (!(await estDirection())) return;
  const doc = await db.compteRendu.findUnique({ where: { id: champ(fd, "id") }, select: { id: true, driveFileId: true } });
  if (!doc) return;
  await db.compteRendu.delete({ where: { id: doc.id } });
  if (doc.driveFileId) await mettreALaCorbeilleDrive(doc.driveFileId).catch((e) => console.error("Mise à la corbeille du compte rendu impossible :", e));
  revalidatePath("/comptes-rendus");
}
