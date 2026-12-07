"use server";

import { revalidatePath } from "next/cache";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { urlBase } from "@/lib/url";
import { mettreALaCorbeilleDrive } from "@/lib/drive";
import { lireCleMois } from "@/lib/paie";
import { archiverBulletin, attribuer, envoyerAuSalarie, importerPdf } from "@/lib/paieServeur";

export type EtatAction = { succes: boolean; message?: string };

async function direction() {
  const session = await auth();
  return session?.user.role === "ADMIN";
}

const champ = (fd: FormData, nom: string, max = 200) => String(fd.get(nom) ?? "").trim().slice(0, max);
// Un fichier par envoi (le navigateur les envoie l'un après l'autre) : sous la limite de Vercel.
const TAILLE_MAX = 4 * 1024 * 1024;

function rafraichir() {
  revalidatePath("/admin/paie");
  revalidatePath("/paie");
  revalidatePath("/accueil");
}

// Import d'un PDF : un bulletin, ou tous ceux du mois à la suite.
export async function importerBulletins(_e: EtatAction, fd: FormData): Promise<EtatAction> {
  if (!(await direction())) return { succes: false, message: "Réservé à la direction." };
  const fichier = fd.get("fichier");
  if (!(fichier instanceof File) || fichier.size === 0) return { succes: false, message: "Choisissez un PDF." };
  if (fichier.size > TAILLE_MAX) return { succes: false, message: `${fichier.name} : trop lourd (4 Mo au plus par fichier).` };
  const octets = new Uint8Array(await fichier.arrayBuffer());
  if (Buffer.from(octets.subarray(0, 5)).toString() !== "%PDF-") return { succes: false, message: `${fichier.name} : ce n'est pas un PDF.` };
  try {
    const r = await importerPdf({ octets, nomFichier: fichier.name, moisParDefaut: lireCleMois(champ(fd, "mois", 7)) });
    rafraichir();
    const morceaux = [
      r.crees && `${r.crees} bulletin${r.crees > 1 ? "s" : ""} rangé${r.crees > 1 ? "s" : ""}`,
      r.anciens && `${r.anciens} d'ancien${r.anciens > 1 ? "s" : ""} salarié${r.anciens > 1 ? "s" : ""}, rangé${r.anciens > 1 ? "s" : ""} à leur nom`,
      r.remplaces && `${r.remplaces} remplacé${r.remplaces > 1 ? "s" : ""} par cette nouvelle version`,
      r.aAttribuer && `${r.aAttribuer} à attribuer`,
      r.doublons && `${r.doublons} déjà dans l'archive`,
    ].filter(Boolean);
    return { succes: true, message: `${fichier.name} : ${morceaux.join(", ") || "aucune page lue"}.` };
  } catch (erreur) {
    console.error("Import de bulletins de paie impossible :", erreur);
    return { succes: false, message: `${fichier.name} : PDF illisible ou protégé.` };
  }
}

// Rattache (ou corrige) le salarié et le mois d'un bulletin.
export async function attribuerBulletin(_e: EtatAction, fd: FormData): Promise<EtatAction> {
  if (!(await direction())) return { succes: false, message: "Réservé à la direction." };
  const mois = lireCleMois(champ(fd, "mois", 7));
  if (!mois) return { succes: false, message: "Choisissez le mois." };
  const salarieId = champ(fd, "salarieId", 40);
  if (!salarieId) return { succes: false, message: "Choisissez le salarié." };
  if (!(await attribuer(champ(fd, "id", 40), salarieId, mois))) return { succes: false, message: "Bulletin ou salarié introuvable." };
  rafraichir();
  return { succes: true, message: "Enregistré." };
}

export async function envoyerBulletin(_e: EtatAction, fd: FormData): Promise<EtatAction> {
  if (!(await direction())) return { succes: false, message: "Réservé à la direction." };
  const erreur = await envoyerAuSalarie(champ(fd, "id", 40), await urlBase());
  rafraichir();
  return erreur ? { succes: false, message: erreur } : { succes: true, message: "Envoyé." };
}

export async function rangerBulletinDansLeDrive(_e: EtatAction, fd: FormData): Promise<EtatAction> {
  if (!(await direction())) return { succes: false, message: "Réservé à la direction." };
  const ok = await archiverBulletin(champ(fd, "id", 40));
  rafraichir();
  return ok ? { succes: true, message: "Rangé dans le Drive." } : { succes: false, message: "Le Drive n'a pas répondu." };
}

// Retrait d'un bulletin importé par erreur : la copie du Drive part à la corbeille.
export async function supprimerBulletin(fd: FormData) {
  if (!(await direction())) return;
  const b = await db.bulletinPaie.findUnique({ where: { id: champ(fd, "id", 40) }, select: { id: true, driveFileId: true } });
  if (!b) return;
  await db.bulletinPaie.delete({ where: { id: b.id } });
  if (b.driveFileId) await mettreALaCorbeilleDrive(b.driveFileId).catch((e) => console.error("Corbeille Drive impossible :", e));
  rafraichir();
}
