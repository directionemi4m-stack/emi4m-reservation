// Bilans de projets et comptes rendus de réunions : déposés par la direction, classés par
// année scolaire. Module pur, utilisable côté client comme serveur.
//
// Tout le monde ne voit pas tout : les bilans de projets et les réunions d'équipe sont lus
// par tous les salariés ; les comptes rendus de rendez-vous avec un partenaire (mairie,
// crèche, collège…) restent à la direction.

export const TYPES_COMPTE_RENDU = [
  { valeur: "BILAN_PROJET", label: "Bilan de projet", pluriel: "Bilans de projets", pourTous: true },
  { valeur: "REUNION", label: "Compte rendu de réunion d'équipe", pluriel: "Comptes rendus de réunions d'équipe", pourTous: true },
  { valeur: "REUNION_PARTENAIRE", label: "Rendez-vous avec un partenaire", pluriel: "Rendez-vous avec les partenaires", pourTous: false },
] as const;

export type TypeCompteRendu = (typeof TYPES_COMPTE_RENDU)[number]["valeur"];

export const estTypeCompteRendu = (t: string): t is TypeCompteRendu => TYPES_COMPTE_RENDU.some((x) => x.valeur === t);

// Un document que tout salarié connecté peut ouvrir ; les autres sont réservés à la direction.
export const lisibleParTous = (t: TypeCompteRendu) => TYPES_COMPTE_RENDU.find((x) => x.valeur === t)?.pourTous ?? false;

export const TITRE_MAX = 120;

// Formats acceptés en plus du PDF et des photos. Le type envoyé au navigateur vient de cette
// liste, jamais de ce qu'annonce le fichier déposé.
const MIMES: Record<string, string> = {
  pdf: "application/pdf",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  odt: "application/vnd.oasis.opendocument.text",
  xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ods: "application/vnd.oasis.opendocument.spreadsheet",
  ppt: "application/vnd.ms-powerpoint",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  odp: "application/vnd.oasis.opendocument.presentation",
};

export const EXTENSIONS_BUREAU = Object.keys(MIMES).filter((e) => e !== "pdf");
export const mimeCompteRendu = (extension: string) => MIMES[extension] ?? "application/octet-stream";

// L'extension d'un fichier de bureautique accepté, si son contenu y ressemble (archive ZIP
// pour les formats récents et OpenDocument, conteneur OLE pour les anciens) ; sinon null.
export function extensionBureau(nom: string, octets: Uint8Array): string | null {
  const extension = /\.([a-z0-9]{1,5})$/i.exec(nom)?.[1]?.toLowerCase() ?? "";
  if (!EXTENSIONS_BUREAU.includes(extension)) return null;
  const signature = ["doc", "xls", "ppt"].includes(extension) ? [0xd0, 0xcf, 0x11, 0xe0] : [0x50, 0x4b, 0x03, 0x04];
  return signature.every((o, i) => octets[i] === o) ? extension : null;
}

// « 2026-06-20 Le Chantoir.pdf »
export function nomFichierCompteRendu(c: { date: Date; titre: string; extension: string }): string {
  const titre = c.titre.replace(/[\\/:*?"<>|]+/g, "-").replace(/\s+/g, " ").trim();
  return `${c.date.toISOString().slice(0, 10)} ${titre}.${c.extension}`;
}

// Les années de la plus récente à la plus ancienne ; dans chacune, les bilans puis les
// comptes rendus, le plus récent en premier. Un type sans document n'apparaît pas.
export function grouperParAnnee<T extends { type: TypeCompteRendu; annee: number; date: Date }>(liste: T[]) {
  return [...new Set(liste.map((d) => d.annee))]
    .sort((a, b) => b - a)
    .map((annee) => ({
      annee,
      groupes: TYPES_COMPTE_RENDU.map((t) => ({
        type: t.valeur,
        titre: t.pluriel,
        documents: liste.filter((d) => d.annee === annee && d.type === t.valeur).sort((a, b) => b.date.getTime() - a.date.getTime()),
      })).filter((g) => g.documents.length > 0),
    }));
}
