"use server";

import { revalidatePath } from "next/cache";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { salariePourUtilisateur } from "@/lib/rhServeur";

export type EtatNaissance = { succes: boolean; message?: string };

// Date de naissance saisie par le salarié lui-même (registre unique du personnel).
export async function enregistrerNaissance(_etat: EtatNaissance, fd: FormData): Promise<EtatNaissance> {
  const session = await auth();
  if (!session?.user) return { succes: false, message: "Session expirée : reconnectez-vous." };
  const t = String(fd.get("dateNaissance") ?? "").trim();
  const d = /^\d{4}-\d{2}-\d{2}$/.test(t) ? new Date(`${t}T00:00:00.000Z`) : null;
  const annee = d?.getUTCFullYear() ?? 0;
  if (!d || Number.isNaN(d.getTime()) || annee < 1930 || annee > new Date().getUTCFullYear() - 14) return { succes: false, message: "Date de naissance invalide." };
  const s = await salariePourUtilisateur(session.user.id);
  if (!s) return { succes: false, message: "Ce compte est celui de la direction : indiquez la date depuis votre compte personnel." };
  await db.salarieSante.update({ where: { id: s.id }, data: { dateNaissance: d, anneeNaissance: annee } });
  revalidatePath("/frais/identite");
  revalidatePath("/admin/rh", "layout");
  return { succes: true, message: "Date de naissance enregistrée." };
}
