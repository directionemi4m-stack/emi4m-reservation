"use server";

import { revalidatePath } from "next/cache";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { deposerDocumentPersonnel, deposerFormation, mettreALaCorbeilleDrive } from "@/lib/drive";
import { fichiersDuFormulaire } from "@/lib/envoiServeur";
import { envoyerMailCabinet } from "@/lib/mail";
import { estNominatif, estTypeDocumentFormation, salarieDuFichier, TYPES_DOCUMENT_FORMATION } from "@/lib/formations";

export type EtatAction = { succes: boolean; message?: string };

const TAILLE_MAX = 10 * 1024 * 1024;
const REFUS: EtatAction = { succes: false, message: "Réservé à la direction." };
const champ = (fd: FormData, nom: string) => String(fd.get(nom) ?? "").trim();
const estDirection = async () => (await auth())?.user.role === "ADMIN";
const iso = (d: Date) => d.toISOString().slice(0, 10);
const dossierSession = (f: { date: Date; titre: string }) => `${iso(f.date)} ${f.titre.replace(/[\\/]+/g, "-")}`;

export async function creerFormation(_etat: EtatAction, fd: FormData): Promise<EtatAction> {
  if (!(await estDirection())) return REFUS;
  const titre = champ(fd, "titre").replace(/\s+/g, " ").slice(0, 120);
  const texteDate = champ(fd, "date");
  const date = new Date(`${texteDate}T00:00:00.000Z`);
  if (!titre || !/^\d{4}-\d{2}-\d{2}$/.test(texteDate) || Number.isNaN(date.getTime())) return { succes: false, message: "Indiquez le titre et la date." };
  const libre = (nom: string) => champ(fd, nom).slice(0, 200) || null;
  await db.formation.create({ data: { titre, date, horaires: libre("horaires"), lieu: libre("lieu"), organisme: libre("organisme") } });
  revalidatePath("/formations");
  revalidatePath("/admin/formations");
  return { succes: true, message: "Formation créée : ajoutez maintenant ses documents." };
}

// Plusieurs PDF d'un coup : pour les convocations et attestations, le salarié est reconnu au
// nom du fichier.
export async function ajouterDocuments(_etat: EtatAction, fd: FormData): Promise<EtatAction> {
  if (!(await estDirection())) return REFUS;
  const type = champ(fd, "type");
  if (!estTypeDocumentFormation(type)) return { succes: false, message: "Choisissez le type de document." };
  const formation = await db.formation.findUnique({ where: { id: champ(fd, "formationId") }, select: { id: true, titre: true, date: true } });
  if (!formation) return { succes: false, message: "Cette formation n'existe plus." };
  const fichiers = await fichiersDuFormulaire(fd, "fichiers");
  if (fichiers.length === 0) return { succes: false, message: "Choisissez au moins un PDF." };

  const salaries = await db.user.findMany({ where: { actif: true }, select: { id: true, nom: true, prenom: true } });
  const choisi = salaries.find((s) => s.id === champ(fd, "userId"));
  const refus: string[] = [];
  let ajoutes = 0;
  let sansCopie = 0;
  for (const fichier of fichiers) {
    const contenu = Uint8Array.from(Buffer.from(await fichier.arrayBuffer()));
    if (contenu.length > TAILLE_MAX || Buffer.from(contenu.subarray(0, 5)).toString() !== "%PDF-") {
      refus.push(`${fichier.name} (PDF de 10 Mo au plus attendu)`);
      continue;
    }
    const salarie = estNominatif(type) ? (choisi ?? salarieDuFichier(fichier.name, salaries)) : null;
    if (estNominatif(type) && !salarie) {
      refus.push(`${fichier.name} (salarié non reconnu : choisissez-le dans la liste)`);
      continue;
    }
    const label = TYPES_DOCUMENT_FORMATION.find((t) => t.valeur === type)!.label;
    const libelle = salarie ? label : fichier.name.replace(/\.pdf$/i, "").slice(0, 120);
    const nomFichier = salarie ? `${label} - ${salarie.prenom} ${salarie.nom.toUpperCase()}.pdf` : fichier.name;
    const { id } = await db.documentFormation.create({ data: { formationId: formation.id, userId: salarie?.id ?? null, type, libelle, contenu, nomFichier }, select: { id: true } });
    ajoutes++;
    try {
      const copie = await deposerFormation({ dossiers: [dossierSession(formation)], nomFichier, contenu, mimeType: "application/pdf" });
      if (copie) await db.documentFormation.update({ where: { id }, data: { driveFileId: copie.id } });
      else sansCopie++;
      if (salarie) {
        await deposerDocumentPersonnel({
          dossierSalarie: `${salarie.nom.toUpperCase()} ${salarie.prenom}`,
          rubrique: "Formations",
          nomFichier: `${iso(formation.date)} ${label} ${formation.titre.replace(/[\\/]+/g, "-")}.pdf`,
          contenu: Buffer.from(contenu),
        });
      }
    } catch (erreur) {
      console.error("Copie du document de formation dans le Drive impossible :", erreur);
      sansCopie++;
    }
  }
  revalidatePath("/formations");
  revalidatePath("/admin/formations");
  const message = [
    `${ajoutes} document(s) ajouté(s).`,
    refus.length ? `Non ajouté(s) : ${refus.join(", ")}.` : "",
    sansCopie ? `${sansCopie} sans copie dans le Drive.` : "",
  ].filter(Boolean).join(" ");
  return { succes: refus.length === 0, message };
}

// La convocation (ou l'attestation) et le programme, envoyés au salarié, direction en copie.
export async function envoyerDocument(fd: FormData) {
  if (!(await estDirection())) return;
  const doc = await db.documentFormation.findUnique({
    where: { id: champ(fd, "id") },
    select: {
      id: true, type: true, contenu: true, nomFichier: true,
      user: { select: { prenom: true, email: true } },
      formation: { select: { titre: true, date: true, horaires: true, lieu: true, documents: { where: { type: "PROGRAMME" }, select: { contenu: true, nomFichier: true } } } },
    },
  });
  if (!doc?.user) return;
  const f = doc.formation;
  const quand = f.date.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  const convocation = doc.type === "CONVOCATION";
  const quoi = convocation ? "convocation" : "attestation";
  const message = [
    `Bonjour ${doc.user.prenom},`,
    `Vous trouverez ci-joint votre ${quoi} pour la formation « ${f.titre} ».`,
    convocation ? [quand, f.horaires, f.lieu].filter(Boolean).join("\n") : "",
    "La direction de l'EMI4M",
  ].filter(Boolean).join("\n\n");
  const pieces = [doc, ...(convocation ? f.documents : [])].map((p) => ({ nomFichier: p.nomFichier, pdf: p.contenu }));
  await envoyerMailCabinet({ a: doc.user.email, sujet: `Votre ${quoi} : ${f.titre}`, message, pieces });
  await db.documentFormation.update({ where: { id: doc.id }, data: { envoyeLe: new Date() } });
  revalidatePath("/formations");
  revalidatePath("/admin/formations");
}

// Retiré de l'appli ; la copie rangée avec la formation part dans la corbeille du Drive.
export async function retirerDocument(fd: FormData) {
  if (!(await estDirection())) return;
  const doc = await db.documentFormation.findUnique({ where: { id: champ(fd, "id") }, select: { id: true, driveFileId: true } });
  if (!doc) return;
  await db.documentFormation.delete({ where: { id: doc.id } });
  if (doc.driveFileId) await mettreALaCorbeilleDrive(doc.driveFileId).catch((e) => console.error("Mise à la corbeille impossible :", e));
  revalidatePath("/formations");
  revalidatePath("/admin/formations");
}
