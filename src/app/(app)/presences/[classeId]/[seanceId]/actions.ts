"use server";

import { revalidatePath } from "next/cache";
import { noterEchecMail } from "@/lib/echecsMail";
import { redirect } from "next/navigation";
import type { Session } from "next-auth";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { SEUIL_ALERTE_ABSENCES } from "@/lib/presences";
import { envoyerMailAlerteAbsences } from "@/lib/mail";
import { synchroniserFeuillePresence, synchroniserAbsencesProf, synchroniserStatistiquesPresences } from "@/lib/sheets";
import { after } from "next/server";
import type { StatutPresence, TypeAbsenceProf } from "@/generated/prisma/client";

export type EtatAction = { succes: boolean; message?: string };

const STATUTS_VALIDES: StatutPresence[] = ["PRESENT", "ABSENT", "EXCUSE"];

export async function enregistrerPointage(
  _etatPrecedent: EtatAction,
  formData: FormData
): Promise<EtatAction> {
  const session = await auth();
  if (!session?.user) return { succes: false, message: "Non connecté." };

  const classeId = String(formData.get("classeId"));
  const seanceId = String(formData.get("seanceId"));

  const [classe, prof] = await Promise.all([
    db.classe.findUnique({ where: { id: classeId }, include: { eleves: { where: { actif: true } } } }),
    db.user.findUnique({ where: { id: session.user.id } }),
  ]);
  if (!classe || !prof) return { succes: false, message: "Cours introuvable." };
  if (classe.profId !== session.user.id && session.user.role !== "ADMIN") {
    return { succes: false, message: "Action non autorisée." };
  }
  // La séance doit appartenir à ce cours (sinon on toucherait à l'appel d'un autre cours).
  if (!(await db.seance.findFirst({ where: { id: seanceId, classeId }, select: { id: true } }))) {
    return { succes: false, message: "Séance introuvable." };
  }

  const marques = classe.eleves.map((eleve) => {
    const brut = String(formData.get(`statut-${eleve.id}`) ?? "PRESENT");
    const statut = STATUTS_VALIDES.includes(brut as StatutPresence)
      ? (brut as StatutPresence)
      : "PRESENT";
    return { eleveId: eleve.id, statut };
  });

  // Un pointage déjà existant pour cette séance est remplacé. Prendre l'appel
  // signifie que la séance a bien eu lieu : toute absence prof déclarée par erreur
  // pour cette date n'a plus lieu d'être.
  const [, absenceRetiree] = await Promise.all([
    db.pointage.deleteMany({ where: { seanceId } }),
    db.absenceProf.deleteMany({ where: { seanceId } }),
  ]);
  await db.pointage.create({
    data: {
      seanceId,
      classeId,
      profId: session.user.id,
      marques: { create: marques },
    },
  });

  revalidatePath(`/presences/${classeId}`);
  revalidatePath("/presences/historique");

  try {
    await synchroniserFeuillePresence(classeId);
    if (absenceRetiree.count > 0) await synchroniserAbsencesProf();
  } catch (erreur) {
    console.error("Échec de synchronisation Google Sheets :", erreur);
  }
  // Statistiques (élèves à suivre…) : recalculées après la réponse, sans faire attendre le prof.
  after(() => synchroniserStatistiquesPresences().catch((e) => console.error("Statistiques de présence non mises à jour :", e)));

  // Seuil d'absences injustifiées, cumulées par élève sur ce cours.
  const alertes: Array<{ nom: string; total: number }> = [];
  for (const eleve of classe.eleves) {
    if (marques.find((m) => m.eleveId === eleve.id)?.statut !== "ABSENT") continue;
    const total = await db.presenceMarque.count({ where: { eleveId: eleve.id, statut: "ABSENT" } });
    if (total >= SEUIL_ALERTE_ABSENCES) alertes.push({ nom: eleve.nom, total });
  }

  if (alertes.length > 0) {
    try {
      await envoyerMailAlerteAbsences({ prof, classe: classe.nom, alertes });
    } catch (erreur) {
      await noterEchecMail(
        {
          destinataire: "Direction",
          objet: "Alerte absences répétées",
          detail: `${classe.nom} (${prof.prenom} ${prof.nom}) : ${alertes.map((a) => `${a.nom}, ${a.total} absences`).join(" ; ")}`,
        },
        erreur
      );
    }
  }

  redirect(`/presences/${classeId}`);
}

const TYPES_ABSENCE_VALIDES: TypeAbsenceProf[] = ["RATTRAPAGE", "ARRET_MALADIE", "CONGE"];

export type EtatAbsence = { succes: boolean; message?: string };

async function autoriserSeance(classeId: string, seanceId: string, session: Session) {
  const classe = await db.classe.findUnique({ where: { id: classeId } });
  if (!classe) return null;
  if (classe.profId !== session.user.id && session.user.role !== "ADMIN") return null;
  // La séance doit appartenir à ce cours.
  if (!(await db.seance.findFirst({ where: { id: seanceId, classeId }, select: { id: true } }))) return null;
  return classe;
}

export async function signalerAbsenceProf(
  _etatPrecedent: EtatAbsence,
  formData: FormData
): Promise<EtatAbsence> {
  const session = await auth();
  if (!session?.user) return { succes: false, message: "Non connecté." };

  const classeId = String(formData.get("classeId"));
  const seanceId = String(formData.get("seanceId"));
  const typeBrut = String(formData.get("type"));
  const type = TYPES_ABSENCE_VALIDES.includes(typeBrut as TypeAbsenceProf)
    ? (typeBrut as TypeAbsenceProf)
    : null;
  const dateRattrapageBrute = String(formData.get("dateRattrapage") ?? "").trim();
  const commentaire = String(formData.get("commentaire") ?? "").trim() || null;

  if (!type) return { succes: false, message: "Type d'absence invalide." };

  const classe = await autoriserSeance(classeId, seanceId, session);
  if (!classe) return { succes: false, message: "Action non autorisée." };

  const dateRattrapage =
    type === "RATTRAPAGE" && /^\d{4}-\d{2}-\d{2}$/.test(dateRattrapageBrute) ? new Date(`${dateRattrapageBrute}T00:00:00.000Z`) : null;

  await db.pointage.deleteMany({ where: { seanceId } });
  await db.absenceProf.upsert({
    where: { seanceId },
    update: { type, dateRattrapage, commentaire },
    create: { seanceId, classeId, profId: session.user.id, type, dateRattrapage, commentaire },
  });

  revalidatePath(`/presences/${classeId}`);
  revalidatePath(`/presences/${classeId}/${seanceId}`);

  try {
    await synchroniserAbsencesProf();
  } catch (erreur) {
    console.error("Échec de synchronisation Google Sheets (absences) :", erreur);
  }

  redirect(`/presences/${classeId}`);
}

export async function retirerAbsenceProf(formData: FormData) {
  const session = await auth();
  if (!session?.user) return;

  const classeId = String(formData.get("classeId"));
  const seanceId = String(formData.get("seanceId"));

  const classe = await autoriserSeance(classeId, seanceId, session);
  if (!classe) return;

  await db.absenceProf.deleteMany({ where: { seanceId } });
  revalidatePath(`/presences/${classeId}`);
  revalidatePath(`/presences/${classeId}/${seanceId}`);

  try {
    await synchroniserAbsencesProf();
  } catch (erreur) {
    console.error("Échec de synchronisation Google Sheets (absences) :", erreur);
  }
}

// Jour férié : déclaré depuis n'importe quelle séance de ce jour-là, il vaut pour tous les
// cours (aucune séance de ce jour n'est plus réclamée comme appel à faire).
export async function basculerJourFerie(formData: FormData) {
  const session = await auth();
  if (!session?.user) return;

  const classeId = String(formData.get("classeId"));
  const seanceId = String(formData.get("seanceId"));
  const classe = await autoriserSeance(classeId, seanceId, session);
  if (!classe) return;
  const seance = await db.seance.findUnique({ where: { id: seanceId }, select: { date: true } });
  if (!seance) return;

  if (formData.get("ferie") === "true") {
    const moi = await db.user.findUnique({ where: { id: session.user.id }, select: { prenom: true, nom: true } });
    await db.jourFerie.upsert({
      where: { date: seance.date },
      create: { date: seance.date, declarePar: moi ? `${moi.prenom} ${moi.nom}` : "" },
      update: {},
    });
  } else {
    await db.jourFerie.deleteMany({ where: { date: seance.date } });
  }

  revalidatePath("/presences", "layout");
  revalidatePath("/accueil");
  redirect(`/presences/${classeId}`);
}
