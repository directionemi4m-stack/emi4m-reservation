// Volet 2 de la mutuelle APICIL (régime facultatif : ayants droit, options) : ce que le
// salarié saisit, ce qui manque avant de signer. Module pur, client et serveur. Pas de tiret
// long dans les textes de cette rubrique (demande de la direction).

export type Lien = "ENFANT" | "CONJOINT";
export type Regime = "RG" | "SSI" | "AM";
export type Periodicite = "MENSUEL" | "TRIMESTRIEL" | "SEMESTRIEL" | "ANNUEL";

export interface Beneficiaire {
  lien: Lien;
  nomUsage: string;
  nomNaissance: string;
  prenom: string;
  dateNaissance: string; // AAAA-MM-JJ
  lieuNaissance: string;
  regime: Regime;
  nir: string;
  noemie: boolean;
}

export interface Volet2 {
  civilite: "MME" | "M" | "";
  nir: string;
  nomUsage: string;
  prenom: string;
  nomNaissance: string;
  dateNaissance: string;
  lieuNaissance: string;
  adresse: string;
  codePostal: string;
  ville: string;
  tel: string;
  email: string;
  option: "NON" | "1" | "2";
  beneficiaires: Beneficiaire[];
  paiement: "PRELEVEMENT" | "CHEQUE";
  periodicite: Periodicite;
  jour: "5" | "15";
  titulaire: string;
  titulaireAdresse: string;
  titulaireCodePostal: string;
  titulaireVille: string;
  iban: string;
  bic: string;
  lieuSignature: string;
}

export const MAX_BENEFICIAIRES = 8;
export const EFFET = "2027-01-01";
// Cotisations 2027 par mois. Extension ayants droit (gratuit à partir du 3e enfant) : devis
// du courtier du 23/11/2026, qui applique la grille de la branche ÉCLAT au plafond mensuel
// de la Sécurité sociale 2027 (4 075 €). Options : mêmes taux de branche (socle 0,97 %,
// enfant 0,74 %, conjoint 1,14 %, option 1 et option 2 en plus), tarif indicatif tant que
// le courtier n'a pas envoyé sa grille officielle.
export const TARIF_ENFANT = 30.16;
export const TARIF_CONJOINT = 46.46;
export const TARIF_OPTION: Record<"1" | "2", { salarie: number; enfant: number; conjoint: number }> = {
  "1": { salarie: 28.12, enfant: 11.41, conjoint: 26.08 },
  "2": { salarie: 43.2, enfant: 19.97, conjoint: 39.94 },
};

export const LIBELLE_PERIODICITE: Record<Periodicite, string> = { MENSUEL: "Tous les mois", TRIMESTRIEL: "Tous les trimestres", SEMESTRIEL: "Tous les semestres", ANNUEL: "Une fois par an" };
export const LIBELLE_REGIME: Record<Regime, string> = { RG: "Régime général", SSI: "Sécurité sociale des indépendants", AM: "Alsace Moselle" };

export const beneficiaireVide = (nomUsage = ""): Beneficiaire => ({ lien: "ENFANT", nomUsage, nomNaissance: nomUsage, prenom: "", dateNaissance: "", lieuNaissance: "", regime: "RG", nir: "", noemie: true });

export const volet2Vide = (): Volet2 => ({
  civilite: "",
  nir: "",
  nomUsage: "",
  prenom: "",
  nomNaissance: "",
  dateNaissance: "",
  lieuNaissance: "",
  adresse: "",
  codePostal: "",
  ville: "",
  tel: "",
  email: "",
  option: "NON",
  beneficiaires: [],
  paiement: "PRELEVEMENT",
  periodicite: "MENSUEL",
  jour: "5",
  titulaire: "",
  titulaireAdresse: "",
  titulaireCodePostal: "",
  titulaireVille: "",
  iban: "",
  bic: "",
  lieuSignature: "",
});

const compact = (t: string) => t.replace(/[\s.-]+/g, "").toUpperCase();

// Relit des données venues du navigateur (ou de la base) : seuls les champs connus, aux
// valeurs permises et aux longueurs bornées.
export function normaliserVolet2(brut: unknown): Volet2 {
  const o = (typeof brut === "object" && brut !== null ? brut : {}) as Record<string, unknown>;
  const t = (v: unknown, max = 80) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");
  const parmi = <T extends string>(v: unknown, valeurs: readonly T[], defaut: T): T => (valeurs.includes(v as T) ? (v as T) : defaut);
  const jourIso = (v: unknown) => {
    const s = t(v, 10);
    return /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`)) ? s : "";
  };
  return {
    civilite: parmi(o.civilite, ["MME", "M", ""] as const, ""),
    nir: compact(t(o.nir, 30)).slice(0, 15),
    nomUsage: t(o.nomUsage, 50),
    prenom: t(o.prenom, 50),
    nomNaissance: t(o.nomNaissance, 50),
    dateNaissance: jourIso(o.dateNaissance),
    lieuNaissance: t(o.lieuNaissance),
    adresse: t(o.adresse),
    codePostal: compact(t(o.codePostal, 10)).slice(0, 5),
    ville: t(o.ville, 50),
    tel: t(o.tel, 20),
    email: t(o.email, 60),
    option: parmi(o.option, ["NON", "1", "2"] as const, "NON"),
    beneficiaires: (Array.isArray(o.beneficiaires) ? o.beneficiaires : []).slice(0, MAX_BENEFICIAIRES).map((x): Beneficiaire => {
      const b = (typeof x === "object" && x !== null ? x : {}) as Record<string, unknown>;
      return {
        lien: parmi(b.lien, ["ENFANT", "CONJOINT"] as const, "ENFANT"),
        nomUsage: t(b.nomUsage, 50),
        nomNaissance: t(b.nomNaissance, 50),
        prenom: t(b.prenom, 50),
        dateNaissance: jourIso(b.dateNaissance),
        lieuNaissance: t(b.lieuNaissance),
        regime: parmi(b.regime, ["RG", "SSI", "AM"] as const, "RG"),
        nir: compact(t(b.nir, 30)).slice(0, 15),
        noemie: b.noemie !== false,
      };
    }),
    paiement: parmi(o.paiement, ["PRELEVEMENT", "CHEQUE"] as const, "PRELEVEMENT"),
    periodicite: parmi(o.periodicite, ["MENSUEL", "TRIMESTRIEL", "SEMESTRIEL", "ANNUEL"] as const, "MENSUEL"),
    jour: parmi(o.jour, ["5", "15"] as const, "5"),
    titulaire: t(o.titulaire),
    titulaireAdresse: t(o.titulaireAdresse),
    titulaireCodePostal: compact(t(o.titulaireCodePostal, 10)).slice(0, 5),
    titulaireVille: t(o.titulaireVille, 50),
    iban: compact(t(o.iban, 50)).slice(0, 34),
    bic: compact(t(o.bic, 20)).slice(0, 11),
    lieuSignature: t(o.lieuSignature, 40),
  };
}

// N° de sécurité sociale : 13 caractères et une clé de 2 chiffres (Corse : 2A et 2B).
export function nirValide(nir: string): boolean {
  const n = compact(nir);
  if (!/^\d{5}(\d\d|2[AB])\d{8}$/.test(n)) return false;
  const chiffres = BigInt(n.slice(0, 13).replace("2A", "19").replace("2B", "18"));
  return Number(n.slice(13)) === 97 - Number(chiffres % BigInt(97));
}

export function ibanValide(iban: string): boolean {
  const i = compact(iban);
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{10,23}$/.test(i)) return false; // 27 cases sur le mandat
  if (i.startsWith("FR") && i.length !== 27) return false;
  const chiffres = (i.slice(4) + i.slice(0, 4)).replace(/[A-Z]/g, (c) => String(c.charCodeAt(0) - 55));
  let reste = 0;
  for (const c of chiffres) reste = (reste * 10 + Number(c)) % 97;
  return reste === 1;
}

export const bicValide = (bic: string) => /^[A-Z]{6}[A-Z0-9]{2}([A-Z0-9]{3})?$/.test(compact(bic));

// Âge à la date d'effet de la couverture.
export function ageALEffet(dateNaissance: string): number | null {
  if (!dateNaissance) return null;
  const [a, m, j] = dateNaissance.split("-").map(Number);
  const [ea, em, ej] = EFFET.split("-").map(Number);
  return ea - a - (em < m || (em === m && ej < j) ? 1 : 0);
}

export const nbEnfants = (d: Volet2) => d.beneficiaires.filter((b) => b.lien === "ENFANT").length;

export const estEnfantAvecCertificat = (b: Beneficiaire) => b.lien === "ENFANT" && (ageALEffet(b.dateNaissance) ?? 0) >= 16;
export const nbCertificats = (d: Volet2) => d.beneficiaires.filter(estEnfantAvecCertificat).length;
export const certificatRequis = (d: Volet2) => nbCertificats(d) > 0;

// Condition à remplir, d'après l'âge de l'enfant (conditions générales, mail du courtier du 11/12/2026).
export function conditionEnfant(b: Beneficiaire): string | null {
  const age = b.lien === "ENFANT" ? ageALEffet(b.dateNaissance) : null;
  if (age === null) return null;
  if (age >= 26)
    return "26 ans ou plus au 1er janvier 2027 : couverture possible seulement en situation de handicap reconnue par la CDAPH avant ses 21 ans. Sinon, retirez cette personne.";
  if (age >= 18)
    return "Entre 18 et 25 ans : couverture possible en études, en formation, en apprentissage, à la recherche d'un premier emploi (inscrit à France Travail) ou en ESAT. Joignez le justificatif.";
  if (age >= 16) return "16 ans ou plus : joignez son certificat de scolarité ou de formation.";
  return null;
}

const centimes = (n: number) => Math.round(n * 100) / 100;

// Enfants dont la cotisation est due (les suivants sont gratuits) et conjoint éventuel.
const payants = (d: Volet2) => ({ enfants: Math.min(nbEnfants(d), 2), conjoints: d.beneficiaires.length - nbEnfants(d) });

// Extension ayants droit, par mois, hors options.
export function cotisationAyantsDroit(d: Volet2): number {
  const { enfants, conjoints } = payants(d);
  return centimes(enfants * TARIF_ENFANT + conjoints * TARIF_CONJOINT);
}

// Supplément de l'option, par mois : elle s'impose aussi aux personnes couvertes.
export function cotisationOption(d: Volet2): number {
  if (d.option === "NON") return 0;
  const t = TARIF_OPTION[d.option];
  const { enfants, conjoints } = payants(d);
  return centimes(t.salarie + enfants * t.enfant + conjoints * t.conjoint);
}

// Tout ce que ce volet 2 ajoute, à la charge du salarié.
export const cotisationFacultative = (d: Volet2) => centimes(cotisationAyantsDroit(d) + cotisationOption(d));

export const euros = (montant: number) => `${montant.toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;

// Ce qui manque (ou ne va pas) avant de pouvoir signer.
export function manquesVolet2(d: Volet2): string[] {
  const m: string[] = [];
  const requis = (v: string, libelle: string) => {
    if (!v) m.push(libelle);
  };
  requis(d.civilite, "Madame ou Monsieur");
  if (!nirValide(d.nir)) m.push(d.nir ? "Votre n° de sécurité sociale : il ne semble pas exact (15 caractères)" : "Votre n° de sécurité sociale");
  requis(d.nomUsage, "Votre nom");
  requis(d.prenom, "Votre prénom");
  requis(d.nomNaissance, "Votre nom de naissance");
  requis(d.dateNaissance, "Votre date de naissance");
  requis(d.lieuNaissance, "Votre lieu de naissance");
  requis(d.adresse, "Votre adresse");
  if (!/^\d{5}$/.test(d.codePostal)) m.push("Votre code postal");
  requis(d.ville, "Votre ville");
  requis(d.tel, "Votre téléphone");
  requis(d.email, "Votre adresse mail");
  if (d.beneficiaires.length === 0 && d.option === "NON") m.push("Au moins une personne à couvrir, ou une option");
  if (d.beneficiaires.filter((b) => b.lien === "CONJOINT").length > 1) m.push("Un seul conjoint peut être couvert");
  d.beneficiaires.forEach((b, i) => {
    const qui = b.prenom || `Personne ${i + 1}`;
    const trous = [
      !b.prenom && "prénom",
      !b.nomUsage && "nom",
      !b.nomNaissance && "nom de naissance",
      !b.dateNaissance && "date de naissance",
      !b.lieuNaissance && "lieu de naissance",
      !b.nir && "n° de sécurité sociale",
    ].filter(Boolean);
    if (trous.length) m.push(`${qui} : ${trous.join(", ")}`);
    if (b.nir && !nirValide(b.nir)) m.push(`${qui} : le n° de sécurité sociale ne semble pas exact (15 caractères)`);
  });
  if (d.paiement === "PRELEVEMENT") {
    requis(d.titulaire, "Titulaire du compte à débiter");
    requis(d.titulaireAdresse, "Adresse du titulaire du compte");
    if (!/^\d{5}$/.test(d.titulaireCodePostal)) m.push("Code postal du titulaire du compte");
    requis(d.titulaireVille, "Ville du titulaire du compte");
    if (!ibanValide(d.iban)) m.push(d.iban ? "IBAN : il ne semble pas exact, vérifiez-le sur votre RIB" : "IBAN");
    if (!bicValide(d.bic)) m.push(d.bic ? "BIC : 8 ou 11 caractères, vérifiez-le sur votre RIB" : "BIC");
    requis(d.lieuSignature, "Lieu de signature");
  }
  return m;
}
