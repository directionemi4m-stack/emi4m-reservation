import { chiffrerCode, dechiffrerCode } from "@/lib/codesAlarme";
import { db } from "@/lib/db";
import { mettreALaCorbeilleDrive } from "@/lib/drive";
import { envoyerMailVolet2 } from "@/lib/mail";
import { nomFichierPiece } from "@/lib/mutuelle";
import { enregistrerPiece } from "@/lib/mutuelleServeur";
import { envoyerPush } from "@/lib/push";
import { certificatRequis, normaliserVolet2, volet2Vide, type Volet2 } from "@/lib/volet2";
import { genererVolet2 } from "@/lib/volet2Pdf";

// Volet 2 de la mutuelle côté serveur. Les données (n° de sécu des enfants, IBAN) ne sont
// jamais en clair dans la base.
export const lireDonnees = (donnees: string | null): Volet2 => (donnees ? normaliserVolet2(JSON.parse(dechiffrerCode(donnees))) : volet2Vide());

export const colonnesDonnees = (d: Volet2) => ({ donnees: chiffrerCode(JSON.stringify(d)), certificatScolarite: certificatRequis(d), ayantsDroit: d.beneficiaires.length > 0 });

// Le volet 2 d'un dossier dans son état du moment, signé ou non.
export async function documentVolet2(dossierId: string): Promise<{ pdf: Uint8Array; nomFichier: string } | null> {
  const v = await db.volet2Mutuelle.findUnique({ where: { dossierId }, include: { dossier: { select: { nom: true, prenom: true } } } });
  if (!v) return null;
  const pdf = await genererVolet2(lireDonnees(v.donnees), v.signeLe && v.signature ? { image: v.signature, signeLe: v.signeLe } : null);
  return { pdf, nomFichier: nomFichierPiece(v.dossier, "VOLET_2", "pdf") };
}

// Une fois signé : le PDF rejoint les pièces du dossier (et le Drive, et l'archive du courtier).
export async function rangerVolet2(dossierId: string, deposeParId: string): Promise<boolean> {
  const doc = await documentVolet2(dossierId);
  if (!doc) return false;
  const dansLeDrive = await enregistrerPiece({ dossierId, type: "VOLET_2", pdf: doc.pdf, deposeParId });
  const piece = await db.pieceMutuelle.findFirst({ where: { dossierId, type: "VOLET_2" }, orderBy: { deposeLe: "desc" }, select: { id: true } });
  await db.volet2Mutuelle.update({ where: { dossierId }, data: { pieceId: piece?.id ?? null } });
  return dansLeDrive;
}

// Annule la signature (erreur à corriger) : la saisie reste, le PDF signé est retiré.
export async function rouvrirVolet2(dossierId: string) {
  const v = await db.volet2Mutuelle.findUnique({ where: { dossierId }, select: { pieceId: true } });
  if (!v) return;
  if (v.pieceId) {
    const p = await db.pieceMutuelle.findUnique({ where: { id: v.pieceId }, select: { id: true, driveFileId: true } });
    if (p) {
      await db.pieceMutuelle.delete({ where: { id: p.id } });
      if (p.driveFileId) await mettreALaCorbeilleDrive(p.driveFileId).catch(() => {});
    }
  }
  await db.volet2Mutuelle.update({ where: { dossierId }, data: { signature: null, signeLe: null, pieceId: null } });
}

// Demande le volet 2 à un salarié affilié et le prévient (mail et notification). Renvoie un
// message d'erreur, ou null.
export async function demanderVolet2(dossierId: string, urlBase: string, prerempli?: Partial<Volet2>): Promise<string | null> {
  const d = await db.dossierMutuelle.findUnique({
    where: { id: dossierId },
    select: {
      nom: true,
      prenom: true,
      categorie: true,
      choix: true,
      volet2: { select: { id: true } },
      user: { select: { id: true, prenom: true, email: true, actif: true } },
    },
  });
  if (!d || d.categorie !== "SALARIE" || d.choix === "DISPENSE") return "Le volet 2 ne concerne que les salariés affiliés.";
  if (!d.user?.actif) return "Ce dossier n'est relié à aucun compte actif dans l'appli.";
  if (!d.volet2) {
    const donnees = normaliserVolet2({
      ...volet2Vide(),
      nomUsage: d.nom,
      prenom: d.prenom,
      email: d.user.email,
      titulaire: `${d.prenom} ${d.nom}`,
      ...prerempli,
    });
    await db.volet2Mutuelle.create({ data: { dossierId, ...colonnesDonnees(donnees) } });
  }
  await envoyerPush([d.user.id], {
    titre: "Mutuelle : volet 2 à compléter",
    corps: "Le formulaire pour couvrir vos enfants ou votre conjoint est prêt. Complétez-le et signez-le dans l'appli.",
    url: "/mutuelle#volet2",
  });
  try {
    await envoyerMailVolet2({ prof: { prenom: d.user.prenom, email: d.user.email }, url: `${urlBase}/mutuelle#volet2` });
  } catch (erreur) {
    console.error("Mail du volet 2 non envoyé :", erreur);
    return "Le volet 2 est dans son dossier, mais le mail n'a pas pu partir.";
  }
  return null;
}
