// Mutuelle d'entreprise APICIL au 1er janvier 2027 : libellés, pièces attendues et statut
// d'un dossier. Module pur, utilisable côté client comme serveur. Pas de tiret long dans
// les textes de cette rubrique (demande de la direction).

export type Choix = "A_DECIDER" | "AFFILIATION" | "DISPENSE";
export type Motif = "COLLECTIF_AUTRE" | "AGENT_PUBLIC" | "C2S" | "CONTRAT_INDIVIDUEL" | "TEMPS_PARTIEL" | "CDD_COURT";
export type TypePiece = "DOCUMENT_SIGNE" | "RIB" | "ATTESTATION_AMELI" | "JUSTIFICATIF_DISPENSE" | "VOLET_2" | "PIECE_IDENTITE" | "ATTESTATION_AYANT_DROIT" | "CERTIFICAT_SCOLARITE" | "AUTRE";

export const DATE_EFFET = "1er janvier 2027";
export const DATE_LIMITE_RETOUR = "vendredi 11 décembre 2026";
// Passé la date limite, on demande les pièces « dès que possible ».
const FIN_DATE_LIMITE = new Date("2026-12-11T23:00:00Z");
export const delaiRetour = (maintenant: Date) => (maintenant <= FIN_DATE_LIMITE ? `avant le ${DATE_LIMITE_RETOUR}` : "dès que possible");
export const ASSUREUR = "APICIL Prévoyance";
export const NOM_DOSSIER_DRIVE = "Mutuelle APICIL 2027";
// Version du texte de la demande de dispense, reprise sur chaque dispense signée : la v2
// ajoute la perte de la portabilité aux conséquences du choix.
export const VERSION_DISPENSE = "Demande de dispense v2 (2 décembre 2026)";
export const VERSION_BULLETIN = "Bulletin d'affiliation APICIL, régime conventionnel CCN ÉCLAT";

export const LIBELLE_CHOIX: Record<Choix, string> = {
  A_DECIDER: "Pas encore de réponse",
  AFFILIATION: "Affiliation",
  DISPENSE: "Dispense",
};

// Les cas de dispense prévus par la convention collective et le Code de la sécurité sociale,
// dans l'ordre et les termes de la demande de dispense.
export const MOTIFS_DISPENSE: { motif: Motif; texte: string; court: string }[] = [
  {
    motif: "COLLECTIF_AUTRE",
    court: "Déjà couvert(e) par un contrat collectif obligatoire",
    texte:
      "Je suis déjà couvert(e) à titre obligatoire par le régime collectif de frais de santé d'un autre employeur, y compris en tant qu'ayant droit (par exemple via le contrat obligatoire de mon conjoint ou de mes parents).",
  },
  {
    motif: "AGENT_PUBLIC",
    court: "Agent public avec participation de l'employeur public",
    texte:
      "Je suis agent public et je bénéficie d'une couverture complémentaire santé avec participation financière de mon employeur public (collectivité, État, hôpital).",
  },
  { motif: "C2S", court: "Complémentaire santé solidaire (C2S)", texte: "Je bénéficie de la Complémentaire santé solidaire (C2S)." },
  {
    motif: "CONTRAT_INDIVIDUEL",
    court: "Contrat individuel en cours (jusqu'à son échéance)",
    texte:
      "J'étais déjà couvert(e) par un contrat individuel de complémentaire santé à la date de mise en place du régime ; dispense valable jusqu'à l'échéance de ce contrat.",
  },
  {
    motif: "TEMPS_PARTIEL",
    court: "Temps partiel : cotisation d'au moins 10 % du salaire brut",
    texte:
      "Je suis salarié(e) à temps partiel (ou apprenti(e)) et mon adhésion me conduirait à payer une cotisation au moins égale à 10 % de ma rémunération brute.",
  },
  {
    motif: "CDD_COURT",
    court: "Contrat de moins de 12 mois",
    texte: "Je suis en contrat à durée déterminée, d'apprentissage ou de mission de moins de 12 mois.",
  },
];

export const libelleMotif = (m: Motif | null | undefined) => MOTIFS_DISPENSE.find((x) => x.motif === m)?.court ?? "Motif à préciser";
export const estMotif = (v: unknown): v is Motif => MOTIFS_DISPENSE.some((x) => x.motif === v);
export const estChoix = (v: unknown): v is Choix => v === "A_DECIDER" || v === "AFFILIATION" || v === "DISPENSE";

export const LIBELLE_PIECE: Record<TypePiece, string> = {
  DOCUMENT_SIGNE: "Document signé à la main",
  RIB: "RIB",
  ATTESTATION_AMELI: "Attestation de droits ameli",
  JUSTIFICATIF_DISPENSE: "Justificatif de la dispense",
  VOLET_2: "Volet 2 (ayants droit, options)",
  PIECE_IDENTITE: "Pièce d'identité du salarié (recto et verso)",
  ATTESTATION_AYANT_DROIT: "Attestation de droits ameli des personnes à couvrir",
  CERTIFICAT_SCOLARITE: "Certificat de scolarité (enfants de 16 ans et plus)",
  AUTRE: "Autre document",
};
export const estTypePiece = (v: unknown): v is TypePiece => typeof v === "string" && v in LIBELLE_PIECE;

// Aide affichée au salarié pour chaque pièce.
export const AIDE_PIECE: Partial<Record<TypePiece, string>> = {
  DOCUMENT_SIGNE: "Votre bulletin ou votre demande de dispense, imprimé, signé à la main et redéposé (PDF ou photo de chaque page).",
  RIB: "Le RIB du compte où APICIL versera vos remboursements.",
  ATTESTATION_AMELI: "À télécharger sur ameli.fr (Mes attestations, attestation de droits) ou à demander à votre CPAM.",
  JUSTIFICATIF_DISPENSE: "Attestation de votre mutuelle ou de l'autre employeur, avec la nature de la couverture et sa date de fin s'il y en a une.",
  VOLET_2: "Seulement si vous voulez couvrir votre conjoint, vos enfants, ou prendre une option : la direction vous le transmet.",
};

export interface EtatDossier {
  categorie: "SALARIE" | "RETRAITE";
  choix: Choix;
  motifDispense?: Motif | null;
  aBulletin: boolean; // bulletin pré-rempli disponible
  salarieSigneLe: Date | null;
  employeurSigneLe: Date | null;
  envoyeApicilLe: Date | null;
  pieces: TypePiece[];
  volet2?: { signeLe: Date | null; nbACouvrir: number; nbCertificats: number; piecesVerifiees: boolean } | null; // demandé par la direction
}

// Signé dans l'appli, ou imprimé, signé à la main et redéposé.
export const signeSalarie = (d: Pick<EtatDossier, "salarieSigneLe" | "pieces">) => !!d.salarieSigneLe || d.pieces.includes("DOCUMENT_SIGNE");

export interface Attendu {
  cle: string;
  libelle: string;
  fait: boolean;
  type?: TypePiece; // pièce à déposer
}

export function etatDossier(d: {
  categorie: "SALARIE" | "RETRAITE";
  choix: Choix;
  motifDispense: Motif | null;
  bulletinNomFichier: string | null;
  salarieSigneLe: Date | null;
  employeurSigneLe: Date | null;
  envoyeApicilLe: Date | null;
  pieces: { type: TypePiece }[];
  volet2?: { signeLe: Date | null; nbACouvrir: number; nbCertificats: number; piecesVerifiees: boolean } | null;
}): EtatDossier {
  return {
    categorie: d.categorie,
    choix: d.choix,
    motifDispense: d.motifDispense,
    aBulletin: !!d.bulletinNomFichier,
    salarieSigneLe: d.salarieSigneLe,
    employeurSigneLe: d.employeurSigneLe,
    envoyeApicilLe: d.envoyeApicilLe,
    pieces: d.pieces.map((p) => p.type),
    volet2: d.volet2 ?? null,
  };
}

// Ce que le dossier doit contenir : sans réponse, on prépare l'affiliation (régime
// obligatoire, affiliation par défaut sauf dispense).
export function attendus(d: EtatDossier): Attendu[] {
  if (d.categorie === "RETRAITE") return [];
  const a = (type: TypePiece): Attendu => ({ cle: type, libelle: LIBELLE_PIECE[type], fait: d.pieces.includes(type), type });
  // Une pièce par personne à couvrir. Un seul fichier peut en contenir plusieurs : la
  // direction le confirme alors d'un bouton (piecesVerifiees), sinon on compte les dépôts.
  const parPersonne = (type: TypePiece, requis: number): Attendu => {
    const deposees = d.pieces.filter((p) => p === type).length;
    return {
      cle: type,
      libelle: requis > 1 ? `${LIBELLE_PIECE[type]} : ${requis} attendues, ${deposees} déposée${deposees > 1 ? "s" : ""}` : LIBELLE_PIECE[type],
      fait: deposees >= requis || (deposees > 0 && !!d.volet2?.piecesVerifiees),
      type,
    };
  };
  if (d.choix === "DISPENSE") {
    return [
      { cle: "motif", libelle: "Motif de dispense choisi", fait: !!d.motifDispense || d.pieces.includes("DOCUMENT_SIGNE") },
      { cle: "dispense", libelle: "Demande de dispense signée", fait: signeSalarie(d) },
      a("JUSTIFICATIF_DISPENSE"),
    ];
  }
  return [
    { cle: "bulletin", libelle: "Bulletin d'affiliation signé", fait: signeSalarie(d) },
    a("RIB"),
    a("ATTESTATION_AMELI"),
    ...(d.volet2
      ? [
          { cle: "volet2", libelle: "Volet 2 (ayants droit, options) complété et signé", fait: !!d.volet2.signeLe || d.pieces.includes("VOLET_2") },
          a("PIECE_IDENTITE"),
          // Sans personne à couvrir (option facultative seule), rien à justifier de plus.
          ...(d.volet2.nbACouvrir > 0 ? [parPersonne("ATTESTATION_AYANT_DROIT", d.volet2.nbACouvrir)] : []),
          ...(d.volet2.nbCertificats > 0 ? [parPersonne("CERTIFICAT_SCOLARITE", d.volet2.nbCertificats)] : []),
        ]
      : []),
    { cle: "employeur", libelle: "Signature de l'employeur sur le bulletin", fait: !!d.employeurSigneLe },
  ];
}

export type Statut = "RETRAITE" | "A_AFFILIER" | "SANS_REPONSE" | "ATTENTE_PIECES" | "COMPLET" | "ENVOYE" | "DISPENSE_ATTENTE" | "DISPENSE_COMPLETE";

export const LIBELLE_STATUT: Record<Statut, string> = {
  RETRAITE: "Retraité(e), loi Évin",
  A_AFFILIER: "À affilier",
  SANS_REPONSE: "Sans réponse (affiliation par défaut)",
  ATTENTE_PIECES: "En attente de pièces",
  COMPLET: "Dossier complet",
  ENVOYE: "Envoyé à APICIL",
  DISPENSE_ATTENTE: "Dispense : en attente",
  DISPENSE_COMPLETE: "Dispense complète",
};

export const COULEUR_STATUT: Record<Statut, "gris" | "ambre" | "vert" | "bleu"> = {
  RETRAITE: "gris",
  A_AFFILIER: "ambre",
  SANS_REPONSE: "ambre",
  ATTENTE_PIECES: "ambre",
  COMPLET: "vert",
  ENVOYE: "bleu",
  DISPENSE_ATTENTE: "ambre",
  DISPENSE_COMPLETE: "vert",
};

export function statut(d: EtatDossier): Statut {
  if (d.categorie === "RETRAITE") return "RETRAITE";
  const liste = attendus(d);
  const complet = liste.every((x) => x.fait);
  if (d.choix === "DISPENSE") return complet ? "DISPENSE_COMPLETE" : "DISPENSE_ATTENTE";
  if (d.envoyeApicilLe) return "ENVOYE";
  if (complet) return "COMPLET";
  if (liste.some((x) => x.fait)) return "ATTENTE_PIECES";
  return d.choix === "A_DECIDER" ? "SANS_REPONSE" : "A_AFFILIER";
}

// Ce qui reste à faire par le salarié lui-même (pour la relance et sa page) : la signature
// de l'employeur n'en fait pas partie.
export function resteAFaireSalarie(d: EtatDossier): string[] {
  if (d.categorie === "RETRAITE") return [];
  const reste = attendus(d)
    .filter((x) => !x.fait && x.cle !== "employeur")
    .map((x) => x.libelle);
  if (d.choix === "A_DECIDER") return ["Choisir entre l'affiliation et une dispense", ...reste];
  return reste;
}

// « BETHOUX_Stéphanie », pour les dossiers du Drive et les noms de fichiers.
export function nomDossierSalarie(p: { nom: string; prenom: string }) {
  const propre = (t: string) => t.trim().replace(/[\\/:*?"<>|]+/g, "").replace(/\s+/g, "-");
  return `${propre(p.nom).toUpperCase()}_${propre(p.prenom)}`;
}

export function nomFichierDocument(p: { nom: string; prenom: string }, choix: Choix, signe: boolean) {
  const base = choix === "DISPENSE" ? "Dispense_mutuelle" : "Bulletin_affiliation_APICIL";
  return `${base}_${nomDossierSalarie(p)}${signe ? "_signe" : ""}.pdf`;
}

// Les pièces qui concernent une autre personne que le salarié portent son prénom : « pour qui ».
export const PIECES_NOMMEES: TypePiece[] = ["ATTESTATION_AYANT_DROIT", "CERTIFICAT_SCOLARITE"];
export const accepteLibelle = (type: TypePiece) => type === "AUTRE" || PIECES_NOMMEES.includes(type);

export function nomFichierPiece(p: { nom: string; prenom: string }, type: TypePiece, extension: string, libelle?: string | null) {
  const propre = (t: string) => t.trim().replace(/[\\/:*?"<>|]+/g, "").replace(/\s+/g, "_").slice(0, 40);
  if (PIECES_NOMMEES.includes(type) && libelle?.trim()) {
    const quoi = { ATTESTATION_AYANT_DROIT: "Attestation_ameli", CERTIFICAT_SCOLARITE: "Certificat_scolarite" }[type as "ATTESTATION_AYANT_DROIT" | "CERTIFICAT_SCOLARITE"];
    return `${quoi}_${propre(libelle)}_${nomDossierSalarie(p)}.${extension}`;
  }
  const quoi =
    type === "AUTRE" && libelle?.trim()
      ? libelle.trim().replace(/[\\/:*?"<>|]+/g, "").replace(/\s+/g, "_").slice(0, 40)
      : { DOCUMENT_SIGNE: "Signe_a_la_main", RIB: "RIB", ATTESTATION_AMELI: "Attestation_ameli", JUSTIFICATIF_DISPENSE: "Justificatif_dispense", VOLET_2: "Volet_2", PIECE_IDENTITE: "Piece_identite", ATTESTATION_AYANT_DROIT: "Attestation_ameli_ayant_droit", CERTIFICAT_SCOLARITE: "Certificat_scolarite", AUTRE: "Document" }[type];
  return `${quoi}_${nomDossierSalarie(p)}.${extension}`;
}

// Pièces à réunir côté employeur (brief du 2 décembre 2026).
export const ETAPES_EMPLOYEUR: { cle: string; libelle: string; detail?: string }[] = [
  {
    cle: "demande-adhesion",
    libelle: "Demande d'adhésion APICIL signée",
    detail: "À compléter par la présidente (nom de naissance, date et lieu de naissance), datée, signée « Lu et approuvé », avec le cachet.",
  },
  { cle: "piece-identite-presidente", libelle: "Copie de la pièce d'identité de la présidente" },
  { cle: "sirene", libelle: "Avis de situation SIRENE", detail: "avis-situation-sirene.insee.fr (RNA W381003937)." },
  { cle: "cabinet-comptable", libelle: "Coordonnées du cabinet comptable", detail: "En attente de la présidente." },
  { cle: "portabilite", libelle: "Liste portabilité", detail: "A priori « néant », à confirmer avec le comptable." },
  { cle: "contrats-suspendus", libelle: "État des contrats suspendus", detail: "A priori « néant », à confirmer avec le comptable." },
  { cle: "volet-2", libelle: "Volet 2 (extension ayants droit, options facultatives)", detail: "À demander au courtier." },
];

export const TAILLE_MAX_PIECE = 10 * 1024 * 1024;
