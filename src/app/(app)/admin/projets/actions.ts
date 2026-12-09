"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { lireCentimes } from "@/lib/devis";
import { photosEnPdf } from "@/lib/photoEnPdf";
import { fichiersDuFormulaire } from "@/lib/envoiServeur";
import { deposerDocumentProjet, estJetonRevoqueOuExpire, lienDossierProjet, mettreALaCorbeilleDrive, renommerFichierDrive } from "@/lib/drive";
import { nomDossierProjet, STATUTS, STATUTS_SUBVENTION, TYPES, type StatutProjet, type StatutSubvention, type TypeProjet } from "@/lib/projets";

export type EtatAction = { succes: boolean; message?: string; id?: string };

async function exigerAdmin() {
  const session = await auth();
  if (session?.user.role !== "ADMIN") throw new Error("Accès réservé à la direction.");
}

const champ = (fd: FormData, nom: string) => String(fd.get(nom) ?? "").trim();
const texte = (fd: FormData, nom: string, max: number) => champ(fd, nom).slice(0, max) || null;
const DATE_ISO = /^\d{4}-\d{2}-\d{2}$/;

// Date facultative : null si vide ; undefined si invalide (erreur à signaler).
function lireDate(fd: FormData, nom: string): Date | null | undefined {
  const t = champ(fd, nom);
  if (!t) return null;
  if (!DATE_ISO.test(t)) return undefined;
  const d = new Date(`${t}T00:00:00.000Z`);
  return Number.isNaN(d.getTime()) ? undefined : d;
}

// Montant facultatif : null si vide ; undefined si invalide.
function lireMontant(fd: FormData, nom: string): number | null | undefined {
  const t = champ(fd, nom);
  if (!t) return null;
  const c = lireCentimes(t);
  return c === null || c < 0 ? undefined : c;
}

function revalider(projetId?: string) {
  revalidatePath("/admin/projets");
  if (projetId) revalidatePath(`/admin/projets/${projetId}`);
}

// --- Fiche du projet ---

function lireFiche(fd: FormData) {
  const titre = champ(fd, "titre").slice(0, 120);
  if (!titre) return { erreur: "Donnez un nom au projet." } as const;
  const type = champ(fd, "type") as TypeProjet;
  const statut = (champ(fd, "statut") || "PREPARATION") as StatutProjet;
  if (!TYPES.includes(type) || !STATUTS.includes(statut)) return { erreur: "Type ou statut inconnu." } as const;
  const debut = lireDate(fd, "debut");
  const fin = lireDate(fd, "fin");
  if (debut === undefined || fin === undefined) return { erreur: "Date invalide." } as const;
  if (debut && fin && fin < debut) return { erreur: "La fin est avant le début." } as const;
  const depenses = lireMontant(fd, "depensesPrevues");
  const recettes = lireMontant(fd, "recettesPrevues");
  if (depenses === undefined || recettes === undefined) return { erreur: "Montant invalide (ex. 1 500 ou 49,80)." } as const;
  return {
    donnees: {
      titre,
      type,
      statut,
      partenaires: texte(fd, "partenaires", 300),
      contact: texte(fd, "contact", 300),
      debut,
      fin,
      depensesPrevuesCentimes: depenses,
      recettesPrevuesCentimes: recettes,
      notes: texte(fd, "notes", 5000),
    },
  } as const;
}

export async function creerProjet(_etat: EtatAction, fd: FormData): Promise<EtatAction> {
  await exigerAdmin();
  const lu = lireFiche(fd);
  if ("erreur" in lu) return { succes: false, message: lu.erreur };
  const projet = await db.projet.create({ data: lu.donnees, select: { id: true } });
  revalider();
  return { succes: true, id: projet.id };
}

// Un nouveau titre renomme aussi le dossier du projet dans le Drive.
export async function modifierProjet(_etat: EtatAction, fd: FormData): Promise<EtatAction> {
  await exigerAdmin();
  const projet = await db.projet.findUnique({ where: { id: champ(fd, "id") }, select: { id: true, titre: true, dossierDriveId: true } });
  if (!projet) return { succes: false, message: "Ce projet n'existe plus." };
  const lu = lireFiche(fd);
  if ("erreur" in lu) return { succes: false, message: lu.erreur };
  if (projet.dossierDriveId && nomDossierProjet(lu.donnees.titre) !== nomDossierProjet(projet.titre)) {
    try {
      await renommerFichierDrive(projet.dossierDriveId, nomDossierProjet(lu.donnees.titre));
    } catch (erreur) {
      console.error("Renommage du dossier du projet impossible :", erreur);
    }
  }
  await db.projet.update({ where: { id: projet.id }, data: lu.donnees });
  revalider(projet.id);
  return { succes: true, message: "Enregistré." };
}

// Seul un projet vide (ni document ni subvention) se supprime ; les devis et factures qui
// lui étaient rattachés restent dans Achats et Facturation. Sinon : « Abandonné ».
export async function supprimerProjet(fd: FormData) {
  await exigerAdmin();
  const projet = await db.projet.findUnique({
    where: { id: champ(fd, "id") },
    select: { id: true, _count: { select: { documents: true, subventions: true } } },
  });
  if (!projet || projet._count.documents || projet._count.subventions) return;
  await db.projet.delete({ where: { id: projet.id } });
  revalider();
  redirect("/admin/projets");
}

export async function ouvrirDossierProjet(fd: FormData) {
  await exigerAdmin();
  const projet = await db.projet.findUnique({ where: { id: champ(fd, "id") }, select: { id: true, titre: true, dossierDriveId: true } });
  if (!projet) return;
  const lien = await lienDossierProjet({ id: projet.id, nomDossier: nomDossierProjet(projet.titre), dossierDriveId: projet.dossierDriveId });
  revalider(projet.id);
  if (lien) redirect(lien);
}

// --- Documents ---

const TAILLE_MAX = 10 * 1024 * 1024;
const estPdf = (o: Uint8Array) => Buffer.from(o.subarray(0, 5)).toString() === "%PDF-";
const estJpeg = (o: Uint8Array) => o[0] === 0xff && o[1] === 0xd8 && o[2] === 0xff;
const nettoyer = (t: string) => t.replace(/[\\/:*?"<>|]+/g, "-").replace(/\s+/g, " ").trim();

// Un PDF, des photos (assemblées en un PDF) ou un autre fichier (Word, Excel…) tel quel,
// nommé « 2026-12-08 Convention collège.pdf » dans le dossier Drive du projet.
export async function ajouterDocumentProjet(fd: FormData): Promise<EtatAction> {
  await exigerAdmin();
  const projet = await db.projet.findUnique({ where: { id: champ(fd, "projetId") }, select: { id: true, titre: true, dossierDriveId: true } });
  if (!projet) return { succes: false, message: "Ce projet n'existe plus." };
  const libelle = nettoyer(champ(fd, "libelle")).slice(0, 80) || "Document";

  const fichiers = await fichiersDuFormulaire(fd, "fichiers");
  if (fichiers.length === 0) return { succes: false, message: "Aucun fichier reçu." };
  if (fichiers.reduce((s, f) => s + f.size, 0) > TAILLE_MAX) return { succes: false, message: "Fichiers trop lourds (10 Mo au total)." };
  const octets = await Promise.all(fichiers.map(async (f) => new Uint8Array(await f.arrayBuffer())));

  let contenu: Uint8Array;
  let mimeType = "application/pdf";
  let extension = "pdf";
  if (octets.length === 1 && estPdf(octets[0])) contenu = octets[0];
  else if (octets.every(estJpeg)) contenu = await photosEnPdf(octets);
  else if (octets.length === 1) {
    contenu = octets[0];
    mimeType = fichiers[0].type || "application/octet-stream";
    extension = /\.([a-z0-9]{1,5})$/i.exec(fichiers[0].name)?.[1]?.toLowerCase() ?? "bin";
  } else return { succes: false, message: "Envoyez un seul fichier, ou des photos." };

  const jour = new Date().toLocaleDateString("fr-CA", { timeZone: "Europe/Paris" });
  const base = `${jour} ${libelle}`;
  const pris = new Set((await db.documentProjet.findMany({ where: { projetId: projet.id }, select: { nomFichier: true } })).map((d) => d.nomFichier));
  let nomFichier = `${base}.${extension}`;
  for (let n = 2; pris.has(nomFichier); n++) nomFichier = `${base} (${n}).${extension}`;

  try {
    const fichier = await deposerDocumentProjet({
      projet: { id: projet.id, nomDossier: nomDossierProjet(projet.titre), dossierDriveId: projet.dossierDriveId },
      nomFichier,
      contenu,
      mimeType,
    });
    if (!fichier) return { succes: false, message: "Envoi vers Google Drive indisponible." };
    await db.documentProjet.create({ data: { projetId: projet.id, libelle, nomFichier, driveFileId: fichier.id, url: fichier.url } });
  } catch (erreur) {
    console.error("Ajout du document au projet impossible :", erreur);
    return {
      succes: false,
      message: estJetonRevoqueOuExpire(erreur)
        ? "La connexion à Google Drive a expiré : reconnectez-la dans Paramètres."
        : "L'envoi a échoué. Réessayez dans quelques instants.",
    };
  }
  revalider(projet.id);
  return { succes: true, message: `Document ajouté : ${nomFichier}` };
}

// Retirer un document l'envoie dans la corbeille du Drive (récupérable 30 jours).
export async function retirerDocumentProjet(fd: FormData) {
  await exigerAdmin();
  const doc = await db.documentProjet.findUnique({ where: { id: champ(fd, "id") } });
  if (!doc) return;
  try {
    await mettreALaCorbeilleDrive(doc.driveFileId);
  } catch (erreur) {
    console.error("Mise à la corbeille du document impossible :", erreur);
  }
  await db.documentProjet.delete({ where: { id: doc.id } });
  revalider(doc.projetId);
}

// --- Subventions ---

export async function enregistrerSubvention(_etat: EtatAction, fd: FormData): Promise<EtatAction> {
  await exigerAdmin();
  const projetId = champ(fd, "projetId");
  const id = champ(fd, "id");
  const financeur = champ(fd, "financeur").slice(0, 120);
  if (!financeur) return { succes: false, message: "Indiquez le financeur (Département, DRAC, commune…)." };
  const statut = (champ(fd, "statut") || "A_DEPOSER") as StatutSubvention;
  if (!STATUTS_SUBVENTION.includes(statut)) return { succes: false, message: "Statut inconnu." };
  const dates = {
    dateLimite: lireDate(fd, "dateLimite"),
    deposeeLe: lireDate(fd, "deposeeLe"),
    decideeLe: lireDate(fd, "decideeLe"),
    bilanAvant: lireDate(fd, "bilanAvant"),
    bilanRenduLe: lireDate(fd, "bilanRenduLe"),
  };
  if (Object.values(dates).some((d) => d === undefined)) return { succes: false, message: "Date invalide." };
  const demandeCentimes = lireMontant(fd, "demande");
  const accordeCentimes = lireMontant(fd, "accorde");
  if (demandeCentimes === undefined || accordeCentimes === undefined) return { succes: false, message: "Montant invalide (ex. 1 500 ou 49,80)." };

  const donnees = {
    financeur,
    dispositif: texte(fd, "dispositif", 200),
    statut,
    ...(dates as Record<keyof typeof dates, Date | null>),
    demandeCentimes,
    accordeCentimes,
    notes: texte(fd, "notes", 2000),
  };
  if (id) {
    const existante = await db.subventionProjet.findUnique({ where: { id }, select: { projetId: true } });
    if (!existante) return { succes: false, message: "Cette subvention n'existe plus." };
    await db.subventionProjet.update({ where: { id }, data: donnees });
    revalider(existante.projetId);
  } else {
    if (!(await db.projet.findUnique({ where: { id: projetId }, select: { id: true } }))) return { succes: false, message: "Ce projet n'existe plus." };
    await db.subventionProjet.create({ data: { projetId, ...donnees } });
    revalider(projetId);
  }
  return { succes: true, message: "Subvention enregistrée." };
}

export async function supprimerSubvention(fd: FormData) {
  await exigerAdmin();
  const s = await db.subventionProjet.findUnique({ where: { id: champ(fd, "id") }, select: { id: true, projetId: true } });
  if (!s) return;
  await db.subventionProjet.delete({ where: { id: s.id } });
  revalider(s.projetId);
}

export async function ajouterVersement(_etat: EtatAction, fd: FormData): Promise<EtatAction> {
  await exigerAdmin();
  const s = await db.subventionProjet.findUnique({ where: { id: champ(fd, "subventionId") }, select: { id: true, projetId: true } });
  if (!s) return { succes: false, message: "Cette subvention n'existe plus." };
  const date = lireDate(fd, "date");
  if (!date) return { succes: false, message: "Indiquez la date du versement." };
  const montant = lireMontant(fd, "montant");
  if (!montant) return { succes: false, message: "Indiquez le montant reçu (ex. 1 500)." };
  await db.versementSubvention.create({ data: { subventionId: s.id, date, montantCentimes: montant, libelle: texte(fd, "libelle", 80) } });
  revalider(s.projetId);
  return { succes: true, message: "Versement enregistré." };
}

export async function retirerVersement(fd: FormData) {
  await exigerAdmin();
  const v = await db.versementSubvention.findUnique({ where: { id: champ(fd, "id") }, select: { id: true, subvention: { select: { projetId: true } } } });
  if (!v) return;
  await db.versementSubvention.delete({ where: { id: v.id } });
  revalider(v.subvention.projetId);
}

// --- Échéances libres ---

export async function ajouterEcheance(_etat: EtatAction, fd: FormData): Promise<EtatAction> {
  await exigerAdmin();
  const projetId = champ(fd, "projetId");
  if (!(await db.projet.findUnique({ where: { id: projetId }, select: { id: true } }))) return { succes: false, message: "Ce projet n'existe plus." };
  const libelle = champ(fd, "libelle").slice(0, 120);
  if (!libelle) return { succes: false, message: "Indiquez ce qu'il faut faire (ex. « Envoyer la convention signée »)." };
  const date = lireDate(fd, "date");
  if (!date) return { succes: false, message: "Indiquez la date." };
  await db.echeanceProjet.create({ data: { projetId, libelle, date } });
  revalider(projetId);
  revalidatePath("/accueil");
  return { succes: true, message: "Échéance ajoutée." };
}

// Cochée faite (ou décochée).
export async function basculerEcheance(fd: FormData) {
  await exigerAdmin();
  const e = await db.echeanceProjet.findUnique({ where: { id: champ(fd, "id") }, select: { id: true, projetId: true, faiteLe: true } });
  if (!e) return;
  await db.echeanceProjet.update({ where: { id: e.id }, data: { faiteLe: e.faiteLe ? null : new Date() } });
  revalider(e.projetId);
  revalidatePath("/accueil");
}

export async function supprimerEcheance(fd: FormData) {
  await exigerAdmin();
  const e = await db.echeanceProjet.findUnique({ where: { id: champ(fd, "id") }, select: { id: true, projetId: true } });
  if (!e) return;
  await db.echeanceProjet.delete({ where: { id: e.id } });
  revalider(e.projetId);
  revalidatePath("/accueil");
}

// --- Devis, factures et événements de l'appli rattachés au projet ---

const GENRES = ["facture", "devisRecu", "devisEmis", "factureEmise", "evenement"] as const;
type Genre = (typeof GENRES)[number];

// Rattache (ou détache, sans projetId) un devis, une facture ou un événement de la Saison.
export async function lierAuProjet(fd: FormData) {
  await exigerAdmin();
  // « facture:clx… » (liste de choix) ou genre et elementId séparés (bouton « Détacher »).
  const [genreChoisi, idChoisi] = champ(fd, "element").split(":");
  const genre = (genreChoisi || champ(fd, "genre")) as Genre;
  const id = idChoisi || champ(fd, "elementId");
  const projetId = champ(fd, "projetId") || null;
  const retour = champ(fd, "retour");
  if (!GENRES.includes(genre) || !id) return;
  const data = { projetId };
  if (genre === "facture") await db.facture.update({ where: { id }, data });
  else if (genre === "devisRecu") await db.devisRecu.update({ where: { id }, data });
  else if (genre === "devisEmis") await db.devisEmis.update({ where: { id }, data });
  else if (genre === "evenement") await db.evenementSaison.update({ where: { id }, data });
  else await db.factureEmise.update({ where: { id }, data });
  revalider(projetId ?? (retour || undefined));
  if (genre === "evenement") revalidatePath(`/saison/${id}`);
  revalidatePath("/admin/achats", "layout");
  revalidatePath("/admin/devis", "layout");
}
