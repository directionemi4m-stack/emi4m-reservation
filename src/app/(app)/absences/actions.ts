"use server";

import { revalidatePath } from "next/cache";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { scanEnPdf } from "@/lib/scanEnPdf";
import { mettreALaCorbeilleDrive } from "@/lib/drive";
import { urlBase } from "@/lib/url";
import { TYPES_ABSENCE_SALARIE, type TypeAbsence } from "@/lib/rh";
import { archiverAbsence, prevenirDirectionArret, salariePourUtilisateur } from "@/lib/rhServeur";

export type EtatDepot = { succes: boolean; message?: string };

const lireJour = (fd: FormData, nom: string) => {
  const t = String(fd.get(nom) ?? "").trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(t) ? new Date(`${t}T00:00:00.000Z`) : null;
};

function revalider() {
  revalidatePath("/absences");
  revalidatePath("/admin/rh", "layout");
  revalidatePath("/accueil");
}

// Le salarié dépose son arrêt de travail : la direction le vérifie avant qu'il compte
// (présences, cabinet de paie).
export async function deposerArret(_etat: EtatDepot, fd: FormData): Promise<EtatDepot> {
  const session = await auth();
  if (!session?.user) return { succes: false, message: "Session expirée : reconnectez-vous." };
  const type = String(fd.get("type") ?? "") as TypeAbsence;
  if (!TYPES_ABSENCE_SALARIE.includes(type)) return { succes: false, message: "Choisissez le type d'arrêt." };
  const debut = lireJour(fd, "debut");
  const fin = lireJour(fd, "fin");
  if (!debut || !fin) return { succes: false, message: "Indiquez le premier et le dernier jour de l'arrêt." };
  if (fin < debut) return { succes: false, message: "Le dernier jour est avant le premier." };
  const pdf = await scanEnPdf(fd, "fichiers");
  if (!pdf) return { succes: false, message: "Joignez votre arrêt de travail (PDF ou photo)." };
  if ("erreur" in pdf) return { succes: false, message: pdf.erreur };
  const salarie = await salariePourUtilisateur(session.user.id);
  if (!salarie) return { succes: false, message: "Ce compte est celui de la direction : déposez votre arrêt depuis votre compte personnel." };
  const a = await db.absenceSalarie.create({
    data: {
      salarieId: salarie.id,
      type,
      debut,
      fin,
      prolongation: fd.get("prolongation") === "on",
      commentaire: String(fd.get("commentaire") ?? "").trim().slice(0, 300) || null,
      pdf: Uint8Array.from(pdf),
      statut: "A_VALIDER",
      deposeParSalarie: true,
    },
  });
  try {
    await archiverAbsence(a.id);
  } catch (erreur) {
    console.error("Arrêt non rangé dans le Drive :", erreur);
  }
  try {
    await prevenirDirectionArret(a.id, await urlBase());
  } catch (erreur) {
    console.error("Direction non prévenue de l'arrêt :", erreur);
  }
  revalider();
  return { succes: true, message: "Arrêt envoyé à la direction. Pensez aussi à envoyer les volets 1 et 2 à votre CPAM dans les 48 heures (ou vérifiez que votre médecin l'a fait en ligne)." };
}

// Arrêt déposé par erreur : le salarié peut le retirer tant que la direction ne l'a pas validé.
export async function retirerArret(fd: FormData) {
  const session = await auth();
  if (!session?.user) return;
  const a = await db.absenceSalarie.findFirst({
    where: { id: String(fd.get("id") ?? ""), statut: "A_VALIDER", deposeParSalarie: true, salarie: { userId: session.user.id } },
    select: { id: true, driveFileId: true },
  });
  if (!a) return;
  await db.absenceSalarie.delete({ where: { id: a.id } });
  if (a.driveFileId) {
    try {
      await mettreALaCorbeilleDrive(a.driveFileId);
    } catch (erreur) {
      console.error("Mise à la corbeille Drive impossible :", erreur);
    }
  }
  revalider();
}
