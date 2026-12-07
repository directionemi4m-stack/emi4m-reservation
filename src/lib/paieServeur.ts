import { createHash } from "node:crypto";
import { PDFDocument } from "pdf-lib";
import { extractText, getDocumentProxy } from "unpdf";
import { db } from "@/lib/db";
import { MAIL_DIRECTION } from "@/lib/clesServeur";
import { deposerBulletinPaie, mettreALaCorbeilleDrive } from "@/lib/drive";
import { envoyerMailBulletinPaie } from "@/lib/mail";
import { cleMois, decouper, libelleMois, nomFichierBulletin, trouverSalarieDansNom, type Salarie } from "@/lib/paie";

// Tous les salariés, anciens compris (pour l'historique), sauf le compte partagé de la direction.
export async function salariesPaie() {
  return db.user.findMany({
    where: { email: { not: MAIL_DIRECTION } },
    orderBy: [{ nom: "asc" }, { prenom: "asc" }],
    select: { id: true, nom: true, prenom: true, email: true, actif: true },
  });
}

const sha256 = (o: Uint8Array) => createHash("sha256").update(o).digest("hex");

async function textesDesPages(octets: Uint8Array): Promise<string[]> {
  try {
    const { text, totalPages } = await extractText(await getDocumentProxy(Uint8Array.from(octets)), { mergePages: false });
    const pages = Array.isArray(text) ? text : [text];
    return pages.length === totalPages ? pages : Array.from({ length: totalPages }, (_, i) => pages[i] ?? "");
  } catch {
    return [];
  }
}

export interface ResultatImport {
  crees: number; // rangés au nom d'un salarié de l'appli
  anciens: number; // rangés au nom lu sur le bulletin (personne sans compte dans l'appli)
  remplaces: number; // nouvelle version d'un bulletin déjà archivé (V2, bulletin corrigé)
  aAttribuer: number;
  doublons: number;
}

// Matricules déjà connus de l'archive : un salarié dont le nom change reste reconnu.
async function matriculesConnus(salaries: Salarie[]) {
  const lignes = await db.bulletinPaie.findMany({ where: { matricule: { not: null }, salarieId: { not: null } }, distinct: ["matricule"], orderBy: { creeLe: "desc" }, select: { matricule: true, salarieId: true } });
  const parMatricule = new Map<string, Salarie>();
  for (const l of lignes) {
    const s = salaries.find((x) => x.id === l.salarieId);
    if (s) parMatricule.set(l.matricule!, s);
  }
  return parMatricule;
}

// Un PDF reçu : un bulletin, ou tous les bulletins du mois à la suite. Chaque bulletin est
// rattaché au salarié et au mois lus dans le texte (à défaut : le nom du fichier, et le mois
// indiqué à l'import) ; un ancien salarié sans compte est rangé au nom lu sur son bulletin.
// Un bulletin déjà archivé pour la même personne et le même mois est remplacé par le
// nouveau (version corrigée). Ce qui n'est pas reconnu attend d'être attribué.
export async function importerPdf(params: { octets: Uint8Array; nomFichier: string; moisParDefaut: Date | null; parMatricule?: Map<string, Salarie> }): Promise<ResultatImport> {
  const { octets, nomFichier, moisParDefaut } = params;
  const source = await PDFDocument.load(Uint8Array.from(octets), { ignoreEncryption: true });
  const nbPages = source.getPageCount();
  const salaries: Salarie[] = await salariesPaie();
  let textes = await textesDesPages(octets);
  if (textes.length !== nbPages) textes = Array.from({ length: nbPages }, () => "");
  const parMatricule = params.parMatricule ?? (await matriculesConnus(salaries));
  const morceaux = decouper(textes, salaries, { salarie: trouverSalarieDansNom(nomFichier, salaries), parMatricule });
  const empreinteFichier = sha256(octets);
  const resultat: ResultatImport = { crees: 0, anciens: 0, remplaces: 0, aAttribuer: 0, doublons: 0 };

  for (const m of morceaux) {
    const entier = m.pages.length === nbPages;
    // Un même fichier réimporté donne les mêmes empreintes : jamais de doublon.
    const empreinte = entier ? empreinteFichier : `${empreinteFichier}:${m.pages.join(",")}`;
    // Déjà importé, tel quel ou comme ancienne version d'un bulletin depuis corrigé.
    if (await db.bulletinPaie.findFirst({ where: { OR: [{ empreinte }, { empreintesRemplacees: { has: empreinte } }] }, select: { id: true } })) {
      resultat.doublons++;
      continue;
    }
    let contenu = Uint8Array.from(octets);
    if (!entier) {
      const doc = await PDFDocument.create();
      for (const p of await doc.copyPages(source, m.pages)) doc.addPage(p);
      contenu = Uint8Array.from(await doc.save());
    }
    const mois = m.mois ?? moisParDefaut;
    const salarie = m.salarie ? salaries.find((s) => s.id === m.salarie!.id)! : null;
    const qui = salarie ? { nom: salarie.nom, prenom: salarie.prenom } : m.nom ? { nom: m.nom, prenom: m.prenom ?? "" } : null;
    const donnees = {
      salarieId: salarie?.id ?? null,
      nom: qui?.nom ?? null,
      prenom: qui?.prenom ?? null,
      matricule: m.matricule,
      mois,
      contenu,
      nomFichier: nomFichierBulletin(qui, mois),
      pages: m.pages.length,
      empreinte,
      source: nomFichier.slice(0, 200),
    };
    // Nouvelle version d'un bulletin déjà archivé : même personne, même mois.
    const ancien =
      qui && mois
        ? await db.bulletinPaie.findFirst({
            where: { mois, ...(salarie ? { salarieId: salarie.id } : m.matricule ? { salarieId: null, matricule: m.matricule } : { salarieId: null, nom: qui.nom, prenom: qui.prenom }) },
            select: { id: true, empreinte: true },
          })
        : null;
    const b = ancien
      ? await db.bulletinPaie.update({
          where: { id: ancien.id },
          data: { ...donnees, envoyeLe: null, envoyeA: null, empreintesRemplacees: { push: ancien.empreinte } },
          select: { id: true },
        })
      : await db.bulletinPaie.create({ data: donnees, select: { id: true } });
    if (qui && mois) {
      if (ancien) resultat.remplaces++;
      else if (salarie) resultat.crees++;
      else resultat.anciens++;
      await archiverBulletin(b.id);
    } else resultat.aAttribuer++;
  }
  return resultat;
}

// Copie dans le Drive (« Bulletins de paie / 2026 / 2026-11 »), une fois la personne et le mois connus.
export async function archiverBulletin(id: string): Promise<boolean> {
  const b = await db.bulletinPaie.findUnique({ where: { id }, select: { contenu: true, nomFichier: true, mois: true, nom: true, driveFileId: true } });
  if (!b?.mois || !b.nom) return false;
  try {
    const depot = await deposerBulletinPaie({
      annee: String(b.mois.getUTCFullYear()),
      mois: cleMois(b.mois),
      nomFichier: b.nomFichier,
      contenu: b.contenu,
      fichierExistantId: b.driveFileId,
    });
    if (!depot) return false;
    await db.bulletinPaie.update({ where: { id }, data: { driveFileId: depot.id, driveUrl: depot.url } });
    return true;
  } catch (erreur) {
    console.error("Bulletin de paie non rangé dans le Drive :", erreur);
    return false;
  }
}

// Attribution (ou correction) du salarié et du mois d'un bulletin. Le fichier du Drive est
// remplacé, pour qu'il se retrouve dans le bon dossier sous le bon nom.
export async function attribuer(id: string, salarieId: string, mois: Date) {
  const s = await db.user.findUnique({ where: { id: salarieId }, select: { id: true, nom: true, prenom: true } });
  const b = await db.bulletinPaie.findUnique({ where: { id }, select: { driveFileId: true } });
  if (!s || !b) return false;
  await db.bulletinPaie.update({
    where: { id },
    data: { salarieId: s.id, nom: s.nom, prenom: s.prenom, mois, nomFichier: nomFichierBulletin(s, mois), driveFileId: null, driveUrl: null },
  });
  if (b.driveFileId) await mettreALaCorbeilleDrive(b.driveFileId).catch((e) => console.error("Corbeille Drive impossible :", e));
  await archiverBulletin(id);
  return true;
}

// Envoi du bulletin au salarié, en pièce jointe. Renvoie un message d'erreur, ou null.
export async function envoyerAuSalarie(id: string, urlBase: string): Promise<string | null> {
  const b = await db.bulletinPaie.findUnique({
    where: { id },
    select: { contenu: true, nomFichier: true, mois: true, salarie: { select: { prenom: true, email: true } } },
  });
  if (!b?.salarie || !b.mois) return "Attribuez d'abord ce bulletin à un salarié et à un mois.";
  if (!b.salarie.email) return "Ce salarié n'a pas d'adresse mail.";
  try {
    await envoyerMailBulletinPaie({ salarie: b.salarie, libelleMois: libelleMois(b.mois), url: `${urlBase}/paie`, pdf: b.contenu, nomFichier: b.nomFichier });
  } catch (erreur) {
    console.error("Bulletin de paie non envoyé :", erreur);
    return "Le mail n'a pas pu partir : réessayez plus tard.";
  }
  await db.bulletinPaie.update({ where: { id }, data: { envoyeLe: new Date(), envoyeA: b.salarie.email } });
  return null;
}
