"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { scanEnPdf } from "@/lib/scanEnPdf";
import { mettreALaCorbeilleDrive } from "@/lib/drive";
import { lireCoordonnees } from "@/lib/coordonneesServeur";
import { genererAttestationTravail } from "@/lib/rhPdf";
import { envoyerMailAttestationTravail, envoyerMailCabinet } from "@/lib/mail";
import { synchroniserAbsencesProf } from "@/lib/sheets";
import {
  CATEGORIES_PREAVIS,
  dernierJourPropose,
  ETAPES_DEPART,
  MOTIFS_DEPART,
  preavisPropose,
  TYPES_ABSENCE,
  TYPES_CONTRAT,
  type CategoriePreavis,
  type MotifDepart,
  type TypeAbsence,
  type TypeContrat,
} from "@/lib/rh";
import { archiverAbsence, archiverAttestation, archiverEntretien, archiverLettreDepart, aujourdHuiUTC, marquerSeances, prevoirVisiteReprise } from "@/lib/rhServeur";

export type EtatAction = { succes: boolean; message?: string };

async function exigerDirection() {
  const session = await auth();
  if (session?.user.role !== "ADMIN") throw new Error("Accès réservé à la direction.");
  return session.user.id;
}

const champ = (fd: FormData, nom: string, max = 200) => String(fd.get(nom) ?? "").trim().slice(0, max);
const ou = (t: string) => t || null;

function lireDate(fd: FormData, nom: string): Date | null | "invalide" {
  const t = champ(fd, nom, 10);
  if (!t) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(t)) return "invalide";
  const d = new Date(`${t}T00:00:00.000Z`);
  return Number.isNaN(d.getTime()) ? "invalide" : d;
}

function lireDates<N extends string>(fd: FormData, noms: readonly N[]): Record<N, Date | null> | null {
  const r = {} as Record<N, Date | null>;
  for (const n of noms) {
    const d = lireDate(fd, n);
    if (d === "invalide") return null;
    r[n] = d;
  }
  return r;
}

function revalider(salarieId?: string) {
  revalidatePath("/admin/rh", "layout");
  if (salarieId) revalidatePath(`/admin/rh/${salarieId}`);
  revalidatePath("/admin/sante", "layout");
  revalidatePath("/absences");
  revalidatePath("/accueil");
}

async function suiteDrive(archiver: () => Promise<boolean>): Promise<string> {
  try {
    return (await archiver()) ? " Rangé dans le Drive (Dossiers du personnel)." : "";
  } catch (erreur) {
    console.error("Document RH non rangé dans le Drive :", erreur);
    return " Le Drive n'a pas répondu : le document est gardé dans l'appli.";
  }
}

async function corbeille(fileId: string | null) {
  if (!fileId) return;
  try {
    await mettreALaCorbeilleDrive(fileId);
  } catch (erreur) {
    console.error("Mise à la corbeille Drive impossible :", erreur);
  }
}

// --- Cabinet de paie ---

export async function enregistrerCabinet(_etat: EtatAction, fd: FormData): Promise<EtatAction> {
  await exigerDirection();
  const email = champ(fd, "cabinetEmail", 200);
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { succes: false, message: "Adresse mail invalide." };
  const donnees = { cabinetNom: ou(champ(fd, "cabinetNom", 120)), cabinetEmail: ou(email) };
  await db.parametresRH.upsert({ where: { id: "singleton" }, create: { id: "singleton", ...donnees }, update: donnees });
  revalider();
  return { succes: true, message: "Enregistré." };
}

// --- Fiche (registre du personnel et suivi) ---

export async function enregistrerFiche(_etat: EtatAction, fd: FormData): Promise<EtatAction> {
  await exigerDirection();
  const id = champ(fd, "id", 40);
  const s = await db.salarieSante.findUnique({ where: { id }, select: { id: true, userId: true } });
  if (!s) return { succes: false, message: "Cette fiche n'existe plus." };
  const dates = lireDates(fd, ["dateNaissance", "embaucheLe", "finPeriodeEssai", "finContrat", "titreSejourFin", "casierVuLe"] as const);
  if (!dates) return { succes: false, message: "Une date est invalide." };
  const sexe = champ(fd, "sexe", 1);
  const typeContrat = champ(fd, "typeContrat", 20);
  const categoriePreavis = champ(fd, "categoriePreavis", 20) as CategoriePreavis;
  if (!CATEGORIES_PREAVIS.includes(categoriePreavis)) return { succes: false, message: "Choisissez la catégorie (préavis)." };
  const tempsPartiel = champ(fd, "tempsPartiel", 5);
  const nom = champ(fd, "nom", 80);
  const prenom = champ(fd, "prenom", 80);
  if (!s.userId && (!nom || !prenom)) return { succes: false, message: "Indiquez le nom et le prénom." };
  await db.salarieSante.update({
    where: { id },
    data: {
      ...(s.userId ? {} : { nom, prenom }),
      sexe: sexe === "F" || sexe === "M" ? sexe : null,
      nationalite: ou(champ(fd, "nationalite", 60)),
      poste: ou(champ(fd, "poste", 120)),
      qualification: ou(champ(fd, "qualification", 120)),
      typeContrat: TYPES_CONTRAT.includes(typeContrat as TypeContrat) ? (typeContrat as TypeContrat) : null,
      tempsPartiel: tempsPartiel === "oui" ? true : tempsPartiel === "non" ? false : null,
      categoriePreavis,
      titreSejourType: ou(champ(fd, "titreSejourType", 80)),
      titreSejourNumero: ou(champ(fd, "titreSejourNumero", 40)),
      ...dates,
      ...(dates.dateNaissance ? { anneeNaissance: dates.dateNaissance.getUTCFullYear() } : {}),
    },
  });
  revalider(id);
  return { succes: true, message: "Fiche enregistrée." };
}

// Extrait de casier judiciaire (B3) consulté aujourd'hui (le document n'est jamais gardé).
export async function casierVu(fd: FormData) {
  await exigerDirection();
  const id = champ(fd, "id", 40);
  await db.salarieSante.updateMany({ where: { id }, data: { casierVuLe: aujourdHuiUTC() } });
  revalider(id);
}

// Anciens salariés trouvés dans les bulletins de paie, pour le registre (5 ans après leur départ).
export async function ajouterAnciensDepuisPaie(): Promise<EtatAction> {
  await exigerDirection();
  const anciens = await db.bulletinPaie.groupBy({
    by: ["nom", "prenom"],
    where: { salarieId: null, nom: { not: null }, mois: { not: null } },
    _min: { mois: true },
    _max: { mois: true },
  });
  const fiches = await db.salarieSante.findMany({ select: { nom: true, prenom: true } });
  const cle = (n: string | null, p: string | null) => `${(n ?? "").toLowerCase()}|${(p ?? "").toLowerCase()}`;
  const connus = new Set(fiches.map((f) => cle(f.nom, f.prenom)));
  let n = 0;
  for (const a of anciens) {
    if (!a.nom || connus.has(cle(a.nom, a.prenom))) continue;
    const dernier = a._max.mois!;
    await db.salarieSante.create({
      data: {
        nom: a.nom.charAt(0) + a.nom.slice(1).toLowerCase(),
        prenom: a.prenom ?? "",
        sortieLe: new Date(Date.UTC(dernier.getUTCFullYear(), dernier.getUTCMonth() + 1, 0)),
        notes: `Fiche créée d'après les bulletins de paie (de ${a._min.mois!.toISOString().slice(0, 7)} à ${dernier.toISOString().slice(0, 7)}) : dates d'entrée et de sortie à vérifier.`,
      },
    });
    n++;
  }
  revalider();
  return { succes: true, message: n ? `${n} ancien${n > 1 ? "s" : ""} salarié${n > 1 ? "s" : ""} ajouté${n > 1 ? "s" : ""} : complétez leurs dates d'entrée et de sortie.` : "Tous les anciens salariés des bulletins ont déjà leur fiche." };
}

// --- Arrêts et absences ---

function lireAbsence(fd: FormData): { erreur: string } | { type: TypeAbsence; debut: Date; fin: Date; prolongation: boolean; commentaire: string | null } {
  const type = champ(fd, "type", 30) as TypeAbsence;
  if (!TYPES_ABSENCE.includes(type)) return { erreur: "Choisissez le type d'absence." };
  const dates = lireDates(fd, ["debut", "fin"] as const);
  if (!dates?.debut || !dates.fin) return { erreur: "Indiquez le premier et le dernier jour." };
  if (dates.fin < dates.debut) return { erreur: "Le dernier jour est avant le premier." };
  return { type, debut: dates.debut, fin: dates.fin, prolongation: fd.get("prolongation") === "on", commentaire: ou(champ(fd, "commentaire", 500)) };
}

async function apresValidation(absenceId: string, salarieId: string): Promise<string> {
  const n = await marquerSeances(absenceId);
  const reprise = await prevoirVisiteReprise(salarieId);
  return [n ? ` ${n} séance${n > 1 ? "s" : ""} marquée${n > 1 ? "s" : ""} « absent » dans les présences.` : "", reprise ? ` ${reprise}` : ""].join("");
}

export async function enregistrerAbsence(_etat: EtatAction, fd: FormData): Promise<EtatAction> {
  await exigerDirection();
  const salarieId = champ(fd, "salarieId", 40);
  const id = champ(fd, "id", 40);
  if (!(await db.salarieSante.findUnique({ where: { id: salarieId }, select: { id: true } }))) return { succes: false, message: "Cette fiche n'existe plus." };
  const a = lireAbsence(fd);
  if ("erreur" in a) return { succes: false, message: a.erreur };
  const pdf = await scanEnPdf(fd, "fichiers");
  if (pdf && "erreur" in pdf) return { succes: false, message: pdf.erreur };
  const existante = id ? await db.absenceSalarie.findFirst({ where: { id, salarieId }, select: { id: true } }) : null;
  if (id && !existante) return { succes: false, message: "Cette absence n'existe plus." };
  const donnees = { ...a, ...(pdf ? { pdf: Uint8Array.from(pdf) } : {}) };
  const absence = existante
    ? await db.absenceSalarie.update({ where: { id: existante.id }, data: donnees })
    : await db.absenceSalarie.create({ data: { ...donnees, salarieId, statut: "VALIDEE" } });
  const drive = pdf ? await suiteDrive(() => archiverAbsence(absence.id)) : "";
  const suite = absence.statut === "VALIDEE" ? await apresValidation(absence.id, salarieId) : "";
  revalider(salarieId);
  return { succes: true, message: `${existante ? "Absence modifiée." : "Absence enregistrée."}${drive}${suite}` };
}

export async function validerAbsence(_etat: EtatAction, fd: FormData): Promise<EtatAction> {
  await exigerDirection();
  const a = await db.absenceSalarie.findUnique({ where: { id: champ(fd, "id", 40) }, select: { id: true, salarieId: true } });
  if (!a) return { succes: false, message: "Cet arrêt n'existe plus." };
  await db.absenceSalarie.update({ where: { id: a.id }, data: { statut: "VALIDEE" } });
  const suite = await apresValidation(a.id, a.salarieId);
  revalider(a.salarieId);
  return { succes: true, message: `Arrêt validé.${suite}` };
}

export async function supprimerAbsence(fd: FormData) {
  await exigerDirection();
  const a = await db.absenceSalarie.findUnique({ where: { id: champ(fd, "id", 40) }, select: { id: true, salarieId: true, driveFileId: true } });
  if (!a) return;
  await db.absenceSalarie.delete({ where: { id: a.id } }); // les séances marquées par cet arrêt aussi
  await corbeille(a.driveFileId);
  try {
    await synchroniserAbsencesProf();
  } catch (erreur) {
    console.error("Synchronisation Google Sheets (absences) en échec :", erreur);
  }
  revalider(a.salarieId);
}

// --- Mail au cabinet de paie ---

export async function envoyerAuCabinet(_etat: EtatAction, fd: FormData): Promise<EtatAction> {
  await exigerDirection();
  const genre = champ(fd, "genre", 10);
  const id = champ(fd, "id", 40);
  const a = champ(fd, "a", 200);
  const sujet = champ(fd, "sujet", 300);
  const message = champ(fd, "message", 8000);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(a)) return { succes: false, message: "Indiquez l'adresse du cabinet." };
  if (!sujet || !message) return { succes: false, message: "L'objet et le message ne peuvent pas être vides." };
  const joindre = fd.get("joindre") === "on";
  let salarieId: string;
  let pieces: { nomFichier: string; pdf: Uint8Array }[] = [];
  if (genre === "absence") {
    const x = await db.absenceSalarie.findUnique({ where: { id }, select: { salarieId: true, pdf: true, nomFichier: true } });
    if (!x) return { succes: false, message: "Cet arrêt n'existe plus." };
    salarieId = x.salarieId;
    if (joindre && x.pdf) pieces = [{ nomFichier: x.nomFichier ?? "Arrêt de travail.pdf", pdf: x.pdf }];
  } else if (genre === "depart") {
    const x = await db.departSalarie.findUnique({ where: { id }, select: { salarieId: true, pdf: true, nomFichier: true } });
    if (!x) return { succes: false, message: "Ce départ n'existe plus." };
    salarieId = x.salarieId;
    if (joindre && x.pdf) pieces = [{ nomFichier: x.nomFichier ?? "Lettre.pdf", pdf: x.pdf }];
  } else return { succes: false, message: "Mail inconnu." };
  try {
    await envoyerMailCabinet({ a, sujet, message, pieces });
  } catch (erreur) {
    console.error("Mail au cabinet non envoyé :", erreur);
    return { succes: false, message: "Le mail n'est pas parti : vérifiez l'adresse puis réessayez." };
  }
  if (genre === "absence") await db.absenceSalarie.update({ where: { id }, data: { cabinetPrevenuLe: new Date() } });
  else await db.departSalarie.update({ where: { id }, data: { cabinetPrevenuLe: new Date() } });
  // Adresse retenue pour la prochaine fois.
  await db.parametresRH.upsert({ where: { id: "singleton" }, create: { id: "singleton", cabinetEmail: a }, update: { cabinetEmail: a } });
  revalider(salarieId);
  redirect(`/admin/rh/${salarieId}?envoye=1`);
}

// Cabinet prévenu autrement (téléphone, mail envoyé à la main).
export async function cabinetDejaPrevenu(fd: FormData) {
  await exigerDirection();
  const genre = champ(fd, "genre", 10);
  const id = champ(fd, "id", 40);
  const maintenant = new Date();
  const x =
    genre === "absence"
      ? await db.absenceSalarie.update({ where: { id }, data: { cabinetPrevenuLe: maintenant }, select: { salarieId: true } })
      : await db.departSalarie.update({ where: { id }, data: { cabinetPrevenuLe: maintenant }, select: { salarieId: true } });
  revalider(x.salarieId);
  redirect(`/admin/rh/${x.salarieId}`);
}

// --- Départ ---

export async function enregistrerDepart(_etat: EtatAction, fd: FormData): Promise<EtatAction> {
  await exigerDirection();
  const salarieId = champ(fd, "salarieId", 40);
  const s = await db.salarieSante.findUnique({ where: { id: salarieId }, select: { id: true, embaucheLe: true, categoriePreavis: true, depart: { select: { id: true } } } });
  if (!s) return { succes: false, message: "Cette fiche n'existe plus." };
  const motif = champ(fd, "motif", 30) as MotifDepart;
  if (!MOTIFS_DEPART.includes(motif)) return { succes: false, message: "Choisissez le motif du départ." };
  const dates = lireDates(fd, ["notifieLe", "dernierJour"] as const);
  if (!dates?.notifieLe) return { succes: false, message: "Indiquez la date (lettre reçue, convention signée…)." };
  const dispense = fd.get("preavisDispense") === "on";
  const preavisBrut = champ(fd, "preavisMois", 2);
  const preavisMois = dispense ? 0 : preavisBrut !== "" ? Number(preavisBrut) : preavisPropose(motif, s.categoriePreavis, s.embaucheLe, dates.notifieLe);
  if (preavisMois !== null && (!Number.isInteger(preavisMois) || preavisMois < 0 || preavisMois > 6)) return { succes: false, message: "Préavis invalide (en mois, de 0 à 6)." };
  const dernierJour = dates.dernierJour ?? (preavisMois !== null ? dernierJourPropose(dates.notifieLe, preavisMois) : null);
  if (!dernierJour) return { succes: false, message: "Indiquez le dernier jour (pas de préavis calculé pour ce motif)." };
  if (dernierJour < dates.notifieLe) return { succes: false, message: "Le dernier jour est avant la date de notification." };
  const pdf = await scanEnPdf(fd, "fichiers");
  if (pdf && "erreur" in pdf) return { succes: false, message: pdf.erreur };
  const donnees = { motif, notifieLe: dates.notifieLe, dernierJour, preavisMois, preavisDispense: dispense, notes: ou(champ(fd, "notes", 1000)), ...(pdf ? { pdf: Uint8Array.from(pdf) } : {}) };
  const depart = s.depart
    ? await db.departSalarie.update({ where: { id: s.depart.id }, data: donnees })
    : await db.departSalarie.create({ data: { ...donnees, salarieId } });
  await db.salarieSante.update({ where: { id: salarieId }, data: { sortieLe: dernierJour } });
  const drive = pdf ? await suiteDrive(() => archiverLettreDepart(depart.id)) : "";
  revalider(salarieId);
  return { succes: true, message: `Départ enregistré : dernier jour le ${dernierJour.toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })}.${drive}` };
}

export async function basculerEtape(fd: FormData) {
  await exigerDirection();
  const d = await db.departSalarie.findUnique({ where: { id: champ(fd, "id", 40) }, select: { id: true, salarieId: true, etapesFaites: true } });
  const cle = champ(fd, "cle", 20);
  // Toutes les étapes se cochent à la main, sauf la fermeture du compte (faite par l'appli).
  if (!d || !ETAPES_DEPART.some((e) => e.cle === cle && e.cle !== "COMPTE")) return;
  const faites = d.etapesFaites.includes(cle) ? d.etapesFaites.filter((x) => x !== cle) : [...d.etapesFaites, cle];
  await db.departSalarie.update({ where: { id: d.id }, data: { etapesFaites: faites } });
  revalider(d.salarieId);
}

// Départ annulé (démission retirée…) : la date de sortie est effacée, le compte rouvert s'il avait été fermé.
export async function annulerDepart(fd: FormData) {
  await exigerDirection();
  const d = await db.departSalarie.findUnique({ where: { id: champ(fd, "id", 40) }, select: { id: true, salarieId: true, driveFileId: true, compteFermeLe: true, salarie: { select: { userId: true } } } });
  if (!d) return;
  await db.departSalarie.delete({ where: { id: d.id } });
  await db.salarieSante.update({ where: { id: d.salarieId }, data: { sortieLe: null } });
  if (d.compteFermeLe && d.salarie.userId) await db.user.update({ where: { id: d.salarie.userId }, data: { actif: true } });
  await corbeille(d.driveFileId);
  revalider(d.salarieId);
}

// --- Attestations de travail ---

// L'attestation est écrite par l'appli, signée d'office avec la signature enregistrée de la
// direction (page des bulletins), puis rangée dans le Drive.
export async function creerAttestation(_etat: EtatAction, fd: FormData): Promise<EtatAction> {
  const directionId = await exigerDirection();
  const salarieId = champ(fd, "salarieId", 40);
  const s = await db.salarieSante.findUnique({ where: { id: salarieId }, select: { prenom: true, nom: true, sexe: true } });
  if (!s) return { succes: false, message: "Cette fiche n'existe plus." };
  const fonction = champ(fd, "fonction", 120);
  if (!fonction) return { succes: false, message: "Indiquez la fonction exercée (« professeure de violoncelle »)." };
  const dates = lireDates(fd, ["debut", "fin", "emiseLe"] as const);
  if (!dates) return { succes: false, message: "Une date est invalide." };
  const enPoste = champ(fd, "enPoste", 5) !== "non";
  if (!enPoste && !dates.fin) return { succes: false, message: "Pour un ancien salarié, indiquez le dernier jour travaillé." };
  if (dates.debut && dates.fin && dates.fin < dates.debut) return { succes: false, message: "Le dernier jour est avant le premier." };
  const emiseLe = dates.emiseLe ?? aujourdHuiUTC();
  const precisions = ou(champ(fd, "precisions", 600));
  const [c, sig] = await Promise.all([lireCoordonnees(), db.signatureBulletin.findUnique({ where: { userId: directionId }, select: { image: true } })]);
  const pdf = await genererAttestationTravail(c, { salarie: s, fonction, enPoste, debut: dates.debut, fin: dates.fin, precisions, emiseLe }, sig?.image);
  const a = await db.attestationTravail.create({
    data: {
      salarieId,
      emiseLe,
      fonction,
      enPoste,
      debut: dates.debut,
      fin: dates.fin,
      precisions,
      signee: !!sig,
      pdf: Uint8Array.from(pdf),
      nomFichier: `${emiseLe.toISOString().slice(0, 10)} Attestation de travail.pdf`,
    },
  });
  const drive = await suiteDrive(() => archiverAttestation(a.id));
  revalider(salarieId);
  return { succes: true, message: `Attestation créée${sig ? " et signée" : " (sans signature : enregistrez la vôtre sur un bulletin CHAM pour qu'elle soit apposée)"}.${drive}` };
}

export async function envoyerAttestation(_etat: EtatAction, fd: FormData): Promise<EtatAction> {
  await exigerDirection();
  const a = await db.attestationTravail.findUnique({
    where: { id: champ(fd, "id", 40) },
    select: { id: true, salarieId: true, pdf: true, nomFichier: true, salarie: { select: { prenom: true, nom: true } } },
  });
  if (!a) return { succes: false, message: "Cette attestation n'existe plus." };
  const email = champ(fd, "email", 200);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { succes: false, message: "Indiquez une adresse mail valide." };
  const message = champ(fd, "message", 3000) || "Vous trouverez ci-joint votre attestation de travail.";
  try {
    await envoyerMailAttestationTravail({ a: email, prenom: a.salarie.prenom, message, pdf: a.pdf, nomFichier: `Attestation de travail - ${a.salarie.nom.toUpperCase()} ${a.salarie.prenom}.pdf` });
  } catch (erreur) {
    console.error("Attestation de travail non envoyée :", erreur);
    return { succes: false, message: "Le mail n'est pas parti : vérifiez l'adresse puis réessayez." };
  }
  await db.attestationTravail.update({ where: { id: a.id }, data: { envoyeeLe: new Date(), envoyeeA: email } });
  revalider(a.salarieId);
  return { succes: true, message: `Envoyée à ${email} (copie à la direction).` };
}

export async function supprimerAttestation(fd: FormData) {
  await exigerDirection();
  const a = await db.attestationTravail.findUnique({ where: { id: champ(fd, "id", 40) }, select: { id: true, salarieId: true, driveFileId: true } });
  if (!a) return;
  await db.attestationTravail.delete({ where: { id: a.id } });
  await corbeille(a.driveFileId);
  revalider(a.salarieId);
}

// --- Entretiens ---

export async function ajouterEntretien(_etat: EtatAction, fd: FormData): Promise<EtatAction> {
  await exigerDirection();
  const salarieId = champ(fd, "salarieId", 40);
  if (!(await db.salarieSante.findUnique({ where: { id: salarieId }, select: { id: true } }))) return { succes: false, message: "Cette fiche n'existe plus." };
  const type = champ(fd, "type", 10) === "BILAN" ? "BILAN" : "PARCOURS";
  const date = lireDate(fd, "date");
  if (!date || date === "invalide") return { succes: false, message: "Indiquez la date de l'entretien." };
  const pdf = await scanEnPdf(fd, "fichiers");
  if (pdf && "erreur" in pdf) return { succes: false, message: pdf.erreur };
  const e = await db.entretienSalarie.create({ data: { salarieId, type, date, commentaire: ou(champ(fd, "commentaire", 500)), ...(pdf ? { pdf: Uint8Array.from(pdf) } : {}) } });
  const drive = pdf ? await suiteDrive(() => archiverEntretien(e.id)) : "";
  revalider(salarieId);
  return { succes: true, message: `Entretien enregistré.${drive}` };
}

export async function supprimerEntretien(fd: FormData) {
  await exigerDirection();
  const e = await db.entretienSalarie.findUnique({ where: { id: champ(fd, "id", 40) }, select: { id: true, salarieId: true, driveFileId: true } });
  if (!e) return;
  await db.entretienSalarie.delete({ where: { id: e.id } });
  await corbeille(e.driveFileId);
  revalider(e.salarieId);
}
