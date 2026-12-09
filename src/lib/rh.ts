// Suivi RH du personnel : règles pures (arrêts, départs, entretiens, échéances et rappels).

export type TypeAbsence = "MALADIE" | "ACCIDENT_TRAVAIL" | "MALADIE_PRO" | "MATERNITE" | "PATERNITE" | "CONGE_PARENTAL" | "EVENEMENT_FAMILIAL" | "AUTRE";
export type MotifDepart = "DEMISSION" | "RUPTURE_CONVENTIONNELLE" | "FIN_CDD" | "RETRAITE" | "LICENCIEMENT" | "FIN_PERIODE_ESSAI" | "AUTRE";
export type CategoriePreavis = "EMPLOYE" | "PROFESSEUR" | "TAM" | "CADRE";
export type TypeContrat = "CDI" | "CDII" | "CDD" | "APPRENTISSAGE" | "AUTRE";
export type TypeEntretien = "PARCOURS" | "BILAN";

export const JOUR = 86_400_000;

export const TYPES_ABSENCE: TypeAbsence[] = ["MALADIE", "ACCIDENT_TRAVAIL", "MALADIE_PRO", "MATERNITE", "PATERNITE", "CONGE_PARENTAL", "EVENEMENT_FAMILIAL", "AUTRE"];
export const LIBELLE_TYPE_ABSENCE: Record<TypeAbsence, string> = {
  MALADIE: "Arrêt maladie",
  ACCIDENT_TRAVAIL: "Accident du travail ou de trajet",
  MALADIE_PRO: "Maladie professionnelle",
  MATERNITE: "Congé maternité",
  PATERNITE: "Congé paternité et d'accueil de l'enfant",
  CONGE_PARENTAL: "Congé parental",
  EVENEMENT_FAMILIAL: "Congé pour événement familial",
  AUTRE: "Autre absence",
};
// Ce que le salarié peut déposer lui-même depuis son espace.
export const TYPES_ABSENCE_SALARIE: TypeAbsence[] = ["MALADIE", "ACCIDENT_TRAVAIL", "MALADIE_PRO", "MATERNITE", "PATERNITE", "AUTRE"];
// Arrêts de travail (planning : « arrêt maladie ») ; les autres sont des congés.
export const estArret = (t: TypeAbsence) => t === "MALADIE" || t === "ACCIDENT_TRAVAIL" || t === "MALADIE_PRO";

export const MOTIFS_DEPART: MotifDepart[] = ["DEMISSION", "RUPTURE_CONVENTIONNELLE", "FIN_CDD", "RETRAITE", "LICENCIEMENT", "FIN_PERIODE_ESSAI", "AUTRE"];
export const LIBELLE_MOTIF_DEPART: Record<MotifDepart, string> = {
  DEMISSION: "Démission",
  RUPTURE_CONVENTIONNELLE: "Rupture conventionnelle",
  FIN_CDD: "Fin de CDD",
  RETRAITE: "Départ à la retraite",
  LICENCIEMENT: "Licenciement",
  FIN_PERIODE_ESSAI: "Fin de la période d'essai",
  AUTRE: "Autre",
};
export const LIBELLE_NOTIFICATION: Record<MotifDepart, string> = {
  DEMISSION: "Lettre de démission reçue le",
  RUPTURE_CONVENTIONNELLE: "Convention signée le",
  FIN_CDD: "Terme du CDD prévu le",
  RETRAITE: "Départ annoncé le",
  LICENCIEMENT: "Lettre de licenciement présentée le",
  FIN_PERIODE_ESSAI: "Rupture annoncée le",
  AUTRE: "Départ annoncé le",
};

export const CATEGORIES_PREAVIS: CategoriePreavis[] = ["EMPLOYE", "PROFESSEUR", "TAM", "CADRE"];
export const LIBELLE_CATEGORIE_PREAVIS: Record<CategoriePreavis, string> = {
  EMPLOYE: "Ouvrier ou employé",
  PROFESSEUR: "Professeur ou animateur technicien",
  TAM: "Technicien ou agent de maîtrise",
  CADRE: "Cadre",
};
// Préavis de démission de la convention ÉCLAT (art. 4.4.1).
export const PREAVIS_DEMISSION_MOIS: Record<CategoriePreavis, number> = { EMPLOYE: 1, PROFESSEUR: 2, TAM: 2, CADRE: 3 };

export const TYPES_CONTRAT: TypeContrat[] = ["CDI", "CDII", "CDD", "APPRENTISSAGE", "AUTRE"];
export const LIBELLE_TYPE_CONTRAT: Record<TypeContrat, string> = {
  CDI: "CDI",
  CDII: "CDI intermittent",
  CDD: "CDD",
  APPRENTISSAGE: "Apprentissage",
  AUTRE: "Autre",
};

export const LIBELLE_TYPE_ENTRETIEN: Record<TypeEntretien, string> = {
  PARCOURS: "Entretien de parcours professionnel",
  BILAN: "Bilan récapitulatif du parcours",
};
// Loi du 24 octobre 2025 : un entretien la première année, puis tous les 4 ans ; bilan tous les 8 ans.
export const ANNEES_ENTRETIEN = 4;
export const ANNEES_BILAN = 8;

// --- Dates (minuit UTC) ---

export const ajouterJours = (d: Date, n: number) => new Date(d.getTime() + n * JOUR);
export function ajouterMois(d: Date, n: number): Date {
  const r = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, 1));
  const dernier = new Date(Date.UTC(r.getUTCFullYear(), r.getUTCMonth() + 1, 0)).getUTCDate();
  return new Date(Date.UTC(r.getUTCFullYear(), r.getUTCMonth(), Math.min(d.getUTCDate(), dernier)));
}
export const ajouterAns = (d: Date, n: number) => ajouterMois(d, 12 * n);
// Nombre de jours de a à b, les deux inclus.
export const joursInclus = (a: Date, b: Date) => Math.round((b.getTime() - a.getTime()) / JOUR) + 1;
export const ecart = (de: Date, a: Date) => Math.round((a.getTime() - de.getTime()) / JOUR);

// --- Arrêts ---

export interface PeriodeAbsence {
  id: string;
  type: TypeAbsence;
  debut: Date;
  fin: Date;
}

export interface Chaine {
  type: TypeAbsence;
  debut: Date;
  fin: Date;
  jours: number;
  ids: string[];
}

// Arrêts du même type qui se suivent sans interruption (arrêt initial puis prolongations).
export function chaines(absences: PeriodeAbsence[]): Chaine[] {
  const tri = [...absences].sort((a, b) => a.debut.getTime() - b.debut.getTime());
  const r: Chaine[] = [];
  for (const a of tri) {
    const c = r.findLast((x) => x.type === a.type);
    if (c && a.debut.getTime() <= ajouterJours(c.fin, 1).getTime()) {
      if (a.fin > c.fin) c.fin = a.fin;
      c.ids.push(a.id);
      c.jours = joursInclus(c.debut, c.fin);
    } else r.push({ type: a.type, debut: a.debut, fin: a.fin, jours: joursInclus(a.debut, a.fin), ids: [a.id] });
  }
  return r;
}

// Visite de reprise obligatoire (art. R4624-31) : après un congé maternité, une maladie
// professionnelle, un accident du travail d'au moins 30 jours, une maladie d'au moins 60 jours.
export function repriseObligatoire(type: TypeAbsence, jours: number): boolean {
  if (type === "MATERNITE" || type === "MALADIE_PRO") return true;
  if (type === "ACCIDENT_TRAVAIL") return jours >= 30;
  if (type === "MALADIE") return jours >= 60;
  return false;
}

// Jours d'absence comptés dans une année civile.
export function joursDansAnnee(a: { debut: Date; fin: Date }, annee: number): number {
  const debut = new Date(Math.max(a.debut.getTime(), Date.UTC(annee, 0, 1)));
  const fin = new Date(Math.min(a.fin.getTime(), Date.UTC(annee, 11, 31)));
  return fin < debut ? 0 : joursInclus(debut, fin);
}

// --- Départs ---

// Préavis proposé (à vérifier) : démission selon la convention ÉCLAT ; licenciement et départ à
// la retraite au moins le minimum légal selon l'ancienneté (1 mois dès 6 mois, 2 mois dès 2 ans).
export function preavisPropose(motif: MotifDepart, categorie: CategoriePreavis, embaucheLe: Date | null, notifieLe: Date): number | null {
  const legal = () => {
    if (!embaucheLe) return 1;
    if (ajouterAns(embaucheLe, 2) <= notifieLe) return 2;
    if (ajouterMois(embaucheLe, 6) <= notifieLe) return 1;
    return 0;
  };
  if (motif === "DEMISSION") return PREAVIS_DEMISSION_MOIS[categorie];
  if (motif === "LICENCIEMENT") return Math.max(PREAVIS_DEMISSION_MOIS[categorie], legal());
  if (motif === "RETRAITE") return legal();
  return null;
}

// Le préavis court à partir de la date de notification : 2 mois à compter du 10 mars, dernier jour le 9 mai.
export const dernierJourPropose = (notifieLe: Date, mois: number) => (mois > 0 ? ajouterJours(ajouterMois(notifieLe, mois), -1) : notifieLe);

// Rupture conventionnelle : 15 jours calendaires de rétractation après la signature, puis
// 15 jours ouvrables d'instruction de la demande d'homologation. Rupture au plus tôt le lendemain.
// feries : jours fériés (timestamps à minuit UTC), exclus des jours ouvrables.
export function ruptureConventionnelleAuPlusTot(signeeLe: Date, feries: Set<number> = new Set()): Date {
  let d = ajouterJours(signeeLe, 15);
  const ouvrable = (x: Date) => x.getUTCDay() !== 0 && !feries.has(x.getTime());
  // La rétractation finissant un samedi, un dimanche ou un jour férié est prolongée.
  while (!ouvrable(d) || d.getUTCDay() === 6) d = ajouterJours(d, 1);
  d = ajouterJours(d, 1); // demande d'homologation envoyée le lendemain
  let n = 0;
  while (n < 15) {
    d = ajouterJours(d, 1);
    if (ouvrable(d)) n++;
  }
  return ajouterJours(d, 1);
}

export type CleEtape = "ACCUSE" | "CABINET" | "CERTIFICAT" | "DOCUMENTS" | "MUTUELLE" | "SANTE" | "CLES" | "MATERIEL" | "COURS" | "COMPTE";
export interface DefinitionEtape {
  cle: CleEtape;
  libelle: string;
  auto?: boolean; // cochée par l'appli
  motifs?: MotifDepart[];
}
export const ETAPES_DEPART: DefinitionEtape[] = [
  { cle: "ACCUSE", libelle: "Accusé de réception de la démission remis au salarié", motifs: ["DEMISSION"] },
  { cle: "CABINET", libelle: "Cabinet de paie prévenu (dernier bulletin, solde de tout compte, attestation France Travail)", auto: true },
  { cle: "CERTIFICAT", libelle: "Certificat de travail remis" },
  { cle: "DOCUMENTS", libelle: "Solde de tout compte et attestation France Travail remis au salarié" },
  { cle: "MUTUELLE", libelle: "Mutuelle : portabilité expliquée au salarié, APICIL prévenue" },
  { cle: "SANTE", libelle: "Départ signalé au service de santé au travail" },
  { cle: "CLES", libelle: "Clés et badges rendus" },
  { cle: "MATERIEL", libelle: "Instruments et matériel prêtés rendus" },
  { cle: "COURS", libelle: "Cours réattribués à un autre prof" },
  { cle: "COMPTE", libelle: "Compte de l'appli fermé (fait tout seul le lendemain du dernier jour)", auto: true },
];
export const etapesPour = (motif: MotifDepart) => ETAPES_DEPART.filter((e) => !e.motifs || e.motifs.includes(motif));

export function etatEtapes(d: { motif: MotifDepart; etapesFaites: string[]; cabinetPrevenuLe: Date | null; compteFermeLe: Date | null }, sansCompte = false) {
  return etapesPour(d.motif)
    .filter((e) => !(sansCompte && e.cle === "COMPTE"))
    .map((e) => ({
      ...e,
      fait: e.cle === "CABINET" ? !!d.cabinetPrevenuLe || d.etapesFaites.includes(e.cle) : e.cle === "COMPTE" ? !!d.compteFermeLe : d.etapesFaites.includes(e.cle),
    }));
}

// --- État du salarié ---

export type EtatRH = "EN_POSTE" | "ABSENT" | "PREAVIS" | "PARTI";
export const LIBELLE_ETAT_RH: Record<EtatRH, string> = { EN_POSTE: "En poste", ABSENT: "Absent", PREAVIS: "Départ prévu", PARTI: "Parti" };
export const COULEUR_ETAT_RH: Record<EtatRH, string> = {
  EN_POSTE: "bg-status-dispo/15 text-emerald-800",
  ABSENT: "bg-status-attente/15 text-amber-800",
  PREAVIS: "bg-sky-100 text-sky-800",
  PARTI: "bg-slate-100 text-slate-500",
};

export function etatRH(
  s: { sortieLe: Date | null },
  absences: (PeriodeAbsence & { statut?: string })[],
  depart: { dernierJour: Date } | null,
  aujourdHui: Date
): { etat: EtatRH; jusquAu: Date | null; type?: TypeAbsence } {
  const sortie = depart?.dernierJour ?? s.sortieLe;
  if (sortie && sortie < aujourdHui) return { etat: "PARTI", jusquAu: sortie };
  const validees = absences.filter((a) => !a.statut || a.statut === "VALIDEE");
  const enCours = chaines(validees).find((c) => c.debut <= aujourdHui && c.fin >= aujourdHui);
  if (enCours) return { etat: "ABSENT", jusquAu: enCours.fin, type: enCours.type };
  if (sortie) return { etat: "PREAVIS", jusquAu: sortie };
  return { etat: "EN_POSTE", jusquAu: null };
}

// --- Entretiens ---

export function prochainEntretien(embaucheLe: Date | null, entretiens: { type: TypeEntretien; date: Date }[]): Date | null {
  const dernier = entretiens.reduce<Date | null>((m, e) => (!m || e.date > m ? e.date : m), null);
  if (dernier) return ajouterAns(dernier, ANNEES_ENTRETIEN);
  return embaucheLe ? ajouterAns(embaucheLe, 1) : null;
}

export function prochainBilan(embaucheLe: Date | null, entretiens: { type: TypeEntretien; date: Date }[]): Date | null {
  const dernier = entretiens.filter((e) => e.type === "BILAN").reduce<Date | null>((m, e) => (!m || e.date > m ? e.date : m), null);
  if (dernier) return ajouterAns(dernier, ANNEES_BILAN);
  if (!embaucheLe) return null;
  // Sans bilan enregistré : premier palier de 8 ans d'ancienneté après le dernier entretien
  // connu (un salarié ancien n'est pas « en retard » depuis des années pour autant).
  const reference = entretiens.reduce<Date | null>((m, e) => (!m || e.date > m ? e.date : m), null);
  let n = 1;
  while (reference && ajouterAns(embaucheLe, n * ANNEES_BILAN) <= reference) n++;
  return ajouterAns(embaucheLe, n * ANNEES_BILAN);
}

// --- Extrait de casier judiciaire (B3) ---

// Les contrats prévoient un extrait chaque année avant le 1er novembre ; consulté puis détruit.
// Compte comme vu pour l'année scolaire un extrait consulté depuis le 1er juillet.
export function casierAnnee(casierVuLe: Date | null, aujourdHui: Date) {
  const annee = aujourdHui.getUTCMonth() >= 6 ? aujourdHui.getUTCFullYear() : aujourdHui.getUTCFullYear() - 1;
  const avant = new Date(Date.UTC(annee, 10, 1));
  return { avant, fait: !!casierVuLe && casierVuLe >= new Date(Date.UTC(annee, 6, 1)) };
}

// --- Échéances et rappels ---

export interface EcheanceRH {
  cle: string; // « type:salarieId », sert aussi au suivi des rappels
  salarieId: string;
  qui: string;
  texte: string;
  date: Date | null; // null : à renseigner, sans date
  avance: number; // jours avant la date où l'on commence à prévenir
  apres: boolean; // on continue à prévenir une fois la date passée
}

export interface SalariePourEcheances {
  id: string;
  prenom: string;
  nom: string;
  embaucheLe: Date | null;
  sortieLe: Date | null;
  typeContrat: TypeContrat | null;
  finContrat: Date | null;
  finPeriodeEssai: Date | null;
  titreSejourFin: Date | null;
  casierVuLe: Date | null;
  dateNaissance: Date | null;
  nationalite: string | null;
  sexe: string | null;
  poste: string | null;
  entretiens: { type: TypeEntretien; date: Date }[];
  depart: { motif: MotifDepart; dernierJour: Date; etapesFaites: string[]; cabinetPrevenuLe: Date | null; compteFermeLe: Date | null } | null;
  aUnCompte: boolean;
}

const jourCourt = (d: Date) => d.toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

// Champs du registre unique du personnel qui manquent sur la fiche.
export function champsRegistreManquants(s: Pick<SalariePourEcheances, "embaucheLe" | "dateNaissance" | "nationalite" | "sexe" | "poste" | "typeContrat">): string[] {
  const m: string[] = [];
  if (!s.sexe) m.push("sexe");
  if (!s.dateNaissance) m.push("date de naissance");
  if (!s.nationalite) m.push("nationalité");
  if (!s.poste) m.push("emploi");
  if (!s.typeContrat) m.push("contrat");
  if (!s.embaucheLe) m.push("date d'entrée");
  return m;
}

export function echeancesSalarie(s: SalariePourEcheances, aujourdHui: Date): EcheanceRH[] {
  const qui = `${s.prenom} ${s.nom}`;
  const r: EcheanceRH[] = [];
  const e = (type: string, texte: string, date: Date | null, avance: number, apres: boolean) =>
    r.push({ cle: `${type}:${s.id}`, salarieId: s.id, qui, texte, date, avance, apres });

  if (s.depart) {
    const restantes = etatEtapes(s.depart, !s.aUnCompte).filter((x) => !x.fait).length;
    if (restantes > 0) e("depart", `Départ le ${jourCourt(s.depart.dernierJour)} : ${restantes} chose${restantes > 1 ? "s" : ""} à faire`, s.depart.dernierJour, 14, true);
  }
  const sortie = s.depart?.dernierJour ?? s.sortieLe;
  if (sortie && sortie < aujourdHui) return r;

  if (s.finPeriodeEssai && s.finPeriodeEssai >= aujourdHui) e("essai", `Fin de la période d'essai le ${jourCourt(s.finPeriodeEssai)}`, s.finPeriodeEssai, 30, false);
  if (s.typeContrat === "CDD" && s.finContrat && s.finContrat >= aujourdHui && !s.depart) e("cdd", `Fin du CDD le ${jourCourt(s.finContrat)}`, s.finContrat, 30, false);
  if (s.titreSejourFin) e("titre", `Titre de séjour valable jusqu'au ${jourCourt(s.titreSejourFin)} : demander le nouveau`, s.titreSejourFin, 60, true);
  if (sortie) return r; // départ prévu : plus d'entretien ni de casier à demander

  const entretien = prochainEntretien(s.embaucheLe, s.entretiens);
  if (entretien) e("entretien", `Entretien de parcours professionnel à faire avant le ${jourCourt(entretien)}`, entretien, 60, true);
  else e("entretien", "Date du dernier entretien professionnel (ou de l'embauche) à renseigner", null, 0, false);
  const bilan = prochainBilan(s.embaucheLe, s.entretiens);
  if (bilan) e("bilan", `Bilan récapitulatif du parcours (8 ans) à faire avant le ${jourCourt(bilan)}`, bilan, 60, true);
  const casier = casierAnnee(s.casierVuLe, aujourdHui);
  if (!casier.fait) e("casier", `Extrait de casier judiciaire (B3) à consulter avant le ${jourCourt(casier.avant)}`, casier.avant, 30, true);
  const manquants = champsRegistreManquants(s);
  if (manquants.length) e("registre", `Registre du personnel : ${manquants.join(", ")} à compléter`, null, 0, false);
  return r;
}

// À montrer dans la liste « à faire » : sans date, ou dans la période de prévenance, ou en retard.
export function echeanceVisible(e: EcheanceRH, aujourdHui: Date): boolean {
  if (!e.date) return true;
  const jours = ecart(aujourdHui, e.date);
  if (jours < 0) return e.apres;
  return jours <= e.avance;
}

// Rappel par mail : au début de la période de prévenance, 7 jours avant, la veille, puis
// chaque semaine une fois la date passée (si elle compte encore). rappelLe : dernier rappel,
// pour la date dateRappel (une date changée depuis repart de zéro).
export function doitRappelerRH(e: Pick<EcheanceRH, "date" | "avance" | "apres">, aujourdHui: Date, dernier: { date: Date; rappelLe: Date } | null): boolean {
  if (!e.date) return false;
  const jours = ecart(aujourdHui, e.date);
  if (jours > e.avance) return false;
  if (jours < 0 && !e.apres) return false;
  if (!dernier || dernier.date.getTime() !== e.date.getTime()) return true;
  const depuis = ecart(dernier.rappelLe, aujourdHui);
  if (depuis <= 0) return false;
  const palier = (j: number) => (j < 0 ? 0 : j <= 1 ? 1 : j <= 7 ? 2 : 3);
  const auRappel = ecart(dernier.rappelLe, e.date);
  if (jours >= 0) return palier(jours) < palier(auRappel);
  return auRappel >= 0 || depuis >= 7;
}
