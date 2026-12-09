// Projets de l'école (direction seulement) : libellés, bilan financier et alertes des
// subventions. Module pur, utilisable côté client comme serveur.

export type TypeProjet = "ACTION_CULTURELLE" | "PRESTATION" | "EVENEMENT" | "SUBVENTION" | "ACHAT" | "AUTRE";
export type StatutProjet = "PREPARATION" | "EN_COURS" | "TERMINE" | "ABANDONNE";
export type StatutSubvention = "A_DEPOSER" | "DEPOSEE" | "ACCORDEE" | "REFUSEE";

export const LIBELLE_TYPE: Record<TypeProjet, string> = {
  ACTION_CULTURELLE: "Action culturelle",
  PRESTATION: "Prestation",
  EVENEMENT: "Événement",
  SUBVENTION: "Subvention",
  ACHAT: "Achat",
  AUTRE: "Autre",
};

export const LIBELLE_STATUT: Record<StatutProjet, string> = {
  PREPARATION: "En préparation",
  EN_COURS: "En cours",
  TERMINE: "Terminé",
  ABANDONNE: "Abandonné",
};

export const COULEUR_STATUT: Record<StatutProjet, string> = {
  PREPARATION: "bg-amber-100 text-amber-800",
  EN_COURS: "bg-sky-100 text-sky-800",
  TERMINE: "bg-emerald-100 text-emerald-800",
  ABANDONNE: "bg-slate-100 text-slate-500",
};

export const COULEUR_SUBVENTION: Record<StatutSubvention, string> = {
  A_DEPOSER: "bg-amber-100 text-amber-800",
  DEPOSEE: "bg-sky-100 text-sky-800",
  ACCORDEE: "bg-emerald-100 text-emerald-800",
  REFUSEE: "bg-slate-100 text-slate-500",
};

export const LIBELLE_SUBVENTION: Record<StatutSubvention, string> = {
  A_DEPOSER: "Dossier à déposer",
  DEPOSEE: "Déposée, en attente",
  ACCORDEE: "Accordée",
  REFUSEE: "Refusée",
};

export const TYPES = Object.keys(LIBELLE_TYPE) as TypeProjet[];
export const STATUTS = Object.keys(LIBELLE_STATUT) as StatutProjet[];
export const STATUTS_SUBVENTION = Object.keys(LIBELLE_SUBVENTION) as StatutSubvention[];

// Une échéance est signalée quinze jours avant.
export const JOURS_ALERTE = 15;
const JOUR = 86_400_000;

export interface SubventionPourAlerte {
  financeur: string;
  statut: StatutSubvention;
  dateLimite: Date | null;
  accordeCentimes: number | null;
  bilanAvant: Date | null;
  bilanRenduLe: Date | null;
  verseCentimes: number;
}

export interface Alerte {
  texte: string;
  enRetard: boolean;
}

const jourCourt = (d: Date) => d.toLocaleDateString("fr-FR", { day: "numeric", month: "short", timeZone: "UTC" });

function echeance(date: Date, aujourdHui: Date, quoi: string): Alerte | null {
  const jours = Math.round((date.getTime() - aujourdHui.getTime()) / JOUR);
  if (jours < 0) return { texte: `${quoi} : en retard (${jourCourt(date)})`, enRetard: true };
  if (jours <= JOURS_ALERTE) return { texte: `${quoi} avant le ${jourCourt(date)}`, enRetard: false };
  return null;
}

// Ce qui demande une action sur une subvention : dossier à déposer, bilan à rendre (bientôt
// ou en retard). Un versement incomplet n'est pas une alerte : il se voit dans le bilan.
export function alertesSubvention(s: SubventionPourAlerte, aujourdHui: Date): Alerte[] {
  const alertes: Alerte[] = [];
  if (s.statut === "A_DEPOSER" && s.dateLimite) {
    const a = echeance(s.dateLimite, aujourdHui, `Dossier ${s.financeur}`);
    if (a) alertes.push(a);
  }
  if (s.statut === "ACCORDEE" && s.bilanAvant && !s.bilanRenduLe) {
    const a = echeance(s.bilanAvant, aujourdHui, `Bilan ${s.financeur}`);
    if (a) alertes.push(a);
  }
  return alertes;
}

// Échéance libre d'un projet, pas encore faite : signalée comme celles des subventions.
export function alerteEcheance(e: { libelle: string; date: Date; faiteLe: Date | null }, aujourdHui: Date): Alerte | null {
  return e.faiteLe ? null : echeance(e.date, aujourdHui, e.libelle);
}

// Rappel par mail et notification d'une date à tenir : 7 jours avant, la veille, puis tous
// les 3 jours une fois en retard. rappelLe : jour du dernier rappel (null : jamais).
export const JOURS_RAPPEL = 7;
export function doitRappeler(date: Date, aujourdHui: Date, rappelLe: Date | null): boolean {
  const jours = Math.round((date.getTime() - aujourdHui.getTime()) / JOUR);
  if (jours > JOURS_RAPPEL) return false;
  // Jamais rappelée, ou rappelée pour une date plus lointaine (la date a changé depuis).
  if (!rappelLe || Math.round((date.getTime() - rappelLe.getTime()) / JOUR) > JOURS_RAPPEL) return true;
  const depuis = Math.round((aujourdHui.getTime() - rappelLe.getTime()) / JOUR);
  if (depuis <= 0) return false;
  if (jours >= 0) return jours <= 1 && Math.round((date.getTime() - rappelLe.getTime()) / JOUR) > 1;
  return depuis >= 3;
}

// La date que rappelle une subvention : le dépôt du dossier, ou le bilan à rendre.
export function dateARappeler(s: { statut: StatutSubvention; dateLimite: Date | null; bilanAvant: Date | null; bilanRenduLe: Date | null; financeur: string }) {
  if (s.statut === "A_DEPOSER" && s.dateLimite) return { date: s.dateLimite, quoi: `Déposer le dossier de subvention ${s.financeur}` };
  if (s.statut === "ACCORDEE" && s.bilanAvant && !s.bilanRenduLe) return { date: s.bilanAvant, quoi: `Rendre le bilan de la subvention ${s.financeur}` };
  return null;
}

export interface ElementsBilan {
  depensesPrevuesCentimes: number | null;
  recettesPrevuesCentimes: number | null;
  factures: { montantCentimes: number | null; payee: boolean }[]; // factures d'achat
  devisSignesNonFactures: { montantCentimes: number | null }[]; // devis fournisseurs signés, sans facture
  facturesEmises: { totalCentimes: number; payee: boolean }[];
  subventions: { statut: StatutSubvention; demandeCentimes: number | null; accordeCentimes: number | null; verseCentimes: number }[];
}

export interface Bilan {
  depenses: number; // factures d'achat
  depensesReglees: number;
  depensesEngagees: number; // devis signés pas encore facturés
  facture: number; // factures émises
  encaisse: number;
  subventionsDemandees: number; // en attente de décision
  subventionsAccordees: number;
  subventionsVersees: number;
  recettes: number; // facturé + subventions accordées
  solde: number; // recettes - dépenses (engagées comprises)
  depensesPrevues: number | null;
  recettesPrevues: number | null;
  facturesSansMontant: number;
}

const somme = (valeurs: (number | null)[]) => valeurs.reduce<number>((s, v) => s + (v ?? 0), 0);

export function bilanProjet(e: ElementsBilan): Bilan {
  const depenses = somme(e.factures.map((f) => f.montantCentimes));
  const depensesEngagees = somme(e.devisSignesNonFactures.map((d) => d.montantCentimes));
  const facture = somme(e.facturesEmises.map((f) => f.totalCentimes));
  const accordees = e.subventions.filter((s) => s.statut === "ACCORDEE");
  const subventionsAccordees = somme(accordees.map((s) => s.accordeCentimes ?? s.demandeCentimes));
  const recettes = facture + subventionsAccordees;
  return {
    depenses,
    depensesReglees: somme(e.factures.filter((f) => f.payee).map((f) => f.montantCentimes)),
    depensesEngagees,
    facture,
    encaisse: somme(e.facturesEmises.filter((f) => f.payee).map((f) => f.totalCentimes)),
    subventionsDemandees: somme(e.subventions.filter((s) => s.statut === "A_DEPOSER" || s.statut === "DEPOSEE").map((s) => s.demandeCentimes)),
    subventionsAccordees,
    subventionsVersees: somme(e.subventions.map((s) => s.verseCentimes)),
    recettes,
    solde: recettes - depenses - depensesEngagees,
    depensesPrevues: e.depensesPrevuesCentimes,
    recettesPrevues: e.recettesPrevuesCentimes,
    facturesSansMontant: e.factures.filter((f) => f.montantCentimes == null).length,
  };
}

// 125000 → « 1250,00 » (valeur d'un champ de saisie)
export const montantSaisi = (c: number | null) => (c == null ? "" : (c / 100).toFixed(2).replace(".", ","));

// Nom du dossier Drive d'un projet : le titre, sans les caractères interdits.
export const nomDossierProjet = (titre: string) => titre.replace(/[\\/:*?"<>|]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 100) || "Projet";
