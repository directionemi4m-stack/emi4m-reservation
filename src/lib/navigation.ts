// Organisation de l'appli en rubriques et tuiles, à la manière de Home Assistant : une
// seule source pour la page d'accueil, le menu latéral (ordinateur), la barre du bas
// (téléphone) et l'écran « Plus ». Module pur, utilisable côté client comme serveur.

// Une couleur par thème, la même partout : bleu = salles et planning, vert = cours et
// présences, ambre/orange = frais et matériel, jaune = idées et clés, rouge = urgent et
// sécurité, rose = santé et mutuelle, fuchsia/violet = vie musicale, indigo = documents
// et contrats, cyan = personnes et contacts, turquoise = argent, neutre = réglages.
export type CouleurTuile =
  | "bleu"
  | "vert"
  | "ambre"
  | "jaune"
  | "orange"
  | "rouge"
  | "rose"
  | "fuchsia"
  | "violet"
  | "indigo"
  | "cyan"
  | "turquoise"
  | "neutre";

export type CleIcone =
  | "accueil"
  | "calendrier"
  | "presences"
  | "horloge"
  | "porte"
  | "voiture"
  | "musique"
  | "fiche"
  | "saison"
  | "ecole"
  | "annuaire"
  | "securite"
  | "boite"
  | "profs"
  | "parametres"
  | "plus"
  | "tableau"
  | "salle"
  | "contacts"
  | "lieux"
  | "vacances"
  | "trajet"
  | "evenement"
  | "forfait"
  | "drive"
  | "journal"
  | "bulletin"
  | "location"
  | "inventaire"
  | "achats"
  | "cles"
  | "contrat"
  | "idee"
  | "scene"
  | "materiel"
  | "signature"
  | "convention"
  | "rentree"
  | "bilan"
  | "devis"
  | "sante"
  | "reglement"
  | "projet"
  | "mutuelle"
  | "paie";

export interface LienNav {
  href: string;
  label: string;
  icone: CleIcone;
  couleur: CouleurTuile;
  externe?: boolean; // ouvert dans un nouvel onglet (ex. dossier Google Drive)
}

// Dossier Google Drive partagé avec les profs (documents communs).
export const DRIVE_PROFS = "https://drive.google.com/drive/folders/1cY-r8qA6yMeIf3PNztUkgWMWVzL2OWSa?usp=sharing";

export interface SectionNav {
  titre: string;
  liens: LienNav[];
  direction?: boolean; // réservée à la direction
}

export const SECTIONS: SectionNav[] = [
  {
    titre: "Ma semaine",
    liens: [
      { href: "/planning", label: "Planning", icone: "calendrier", couleur: "bleu" },
      { href: "/presences", label: "Présences", icone: "presences", couleur: "vert" },
      { href: "/agenda", label: "Emploi du temps", icone: "horloge", couleur: "turquoise" },
      { href: "/demandes", label: "Mes demandes", icone: "porte", couleur: "bleu" },
    ],
  },
  {
    titre: "Frais et activités",
    liens: [
      { href: "/frais", label: "Frais km", icone: "voiture", couleur: "ambre" },
      { href: "/activite-accessoire", label: "Activité acc.", icone: "musique", couleur: "orange" },
      { href: "/frais/identite", label: "Ma fiche", icone: "fiche", couleur: "cyan" },
      { href: "/contrats", label: "Mes contrats", icone: "contrat", couleur: "indigo" },
      { href: "/mutuelle", label: "Ma mutuelle", icone: "mutuelle", couleur: "rose" },
      { href: "/paie", label: "Mes bulletins de paie", icone: "paie", couleur: "turquoise" },
    ],
  },
  {
    titre: "L'école",
    liens: [
      { href: "/saison", label: "Saison", icone: "saison", couleur: "fuchsia" },
      { href: "/plans-de-scene", label: "Plans de scène", icone: "scene", couleur: "violet" },
      { href: "/cham", label: "CHAM", icone: "ecole", couleur: "indigo" },
      { href: "/bulletins-cham", label: "Bulletins CHAM", icone: "bulletin", couleur: "vert" },
      { href: "/annuaire", label: "Annuaire", icone: "annuaire", couleur: "cyan" },
      { href: "/securite", label: "Sécurité", icone: "securite", couleur: "rouge" },
      { href: "/documents-ecole/reglement-interieur", label: "Règlement intérieur", icone: "reglement", couleur: "indigo" },
      { href: "/documents-ecole/projet-etablissement", label: "Projet d'établissement", icone: "projet", couleur: "turquoise" },
      { href: "/materiel", label: "Demande de matériel", icone: "materiel", couleur: "orange" },
      { href: "/idees", label: "Boîte à idées", icone: "idee", couleur: "jaune" },
      { href: DRIVE_PROFS, label: "Drive des profs", icone: "drive", couleur: "bleu", externe: true },
    ],
  },
  {
    titre: "Direction",
    direction: true,
    liens: [
      { href: "/admin/demandes", label: "À traiter", icone: "boite", couleur: "rouge" },
      { href: "/admin/locations", label: "Locations", icone: "location", couleur: "violet" },
      { href: "/admin/inventaire", label: "Inventaire", icone: "inventaire", couleur: "cyan" },
      { href: "/admin/materiel", label: "Matériel demandé", icone: "materiel", couleur: "orange" },
      { href: "/admin/achats", label: "Achats", icone: "achats", couleur: "ambre" },
      { href: "/admin/devis", label: "Facturation", icone: "devis", couleur: "turquoise" },
      { href: "/admin/cles", label: "Clés et badges", icone: "cles", couleur: "jaune" },
      { href: "/admin/documents", label: "Signatures", icone: "signature", couleur: "indigo" },
      { href: "/admin/contrats", label: "Contrats profs", icone: "contrat", couleur: "indigo" },
      { href: "/admin/sante", label: "Visites médicales", icone: "sante", couleur: "rose" },
      { href: "/admin/mutuelle", label: "Mutuelle", icone: "mutuelle", couleur: "rose" },
      { href: "/admin/paie", label: "Bulletins de paie", icone: "paie", couleur: "turquoise" },
      { href: "/admin/idees", label: "Idées des profs", icone: "idee", couleur: "jaune" },
      { href: "/admin/conventions", label: "Conventions", icone: "convention", couleur: "bleu" },
      { href: "/admin/parametres/profs", label: "Profs", icone: "profs", couleur: "violet" },
      { href: "/admin/parametres", label: "Paramètres", icone: "parametres", couleur: "neutre" },
    ],
  },
];

// Écran « Paramètres » de la direction : tout ce qui se règle une fois de temps en temps.
export const PARAMETRES: LienNav[] = [
  { href: "/admin/rentree", label: "Rentrée", icone: "rentree", couleur: "orange" },
  { href: "/admin/tableau-de-bord", label: "Tableau de bord", icone: "tableau", couleur: "bleu" },
  { href: "/admin/bilan", label: "Bilan de l'année", icone: "bilan", couleur: "turquoise" },
  { href: "/admin/sacem", label: "Relevé SACEM", icone: "musique", couleur: "violet" },
  { href: "/admin/parametres/ecole", label: "Coordonnées de l'école", icone: "ecole", couleur: "indigo" },
  { href: "/admin/parametres/salles", label: "Salles", icone: "salle", couleur: "bleu" },
  { href: "/admin/parametres/creneaux-recurrents", label: "Créneaux des salles", icone: "calendrier", couleur: "bleu" },
  { href: "/admin/parametres/contacts", label: "Contacts", icone: "contacts", couleur: "cyan" },
  { href: "/admin/parametres/presences", label: "Lieux et niveaux", icone: "lieux", couleur: "vert" },
  { href: "/admin/parametres/vacances", label: "Vacances", icone: "vacances", couleur: "jaune" },
  { href: "/admin/parametres/trajets", label: "Types de trajet", icone: "trajet", couleur: "ambre" },
  { href: "/admin/parametres/types-evenement", label: "Types d'événement", icone: "evenement", couleur: "fuchsia" },
  { href: "/admin/parametres/forfaits", label: "Forfaits", icone: "forfait", couleur: "ambre" },
  { href: "/admin/annuaire-eleves", label: "Annuaire élèves", icone: "annuaire", couleur: "cyan" },
  { href: "/admin/parametres/securite", label: "Sécurité", icone: "securite", couleur: "rouge" },
  { href: "/admin/parametres/google-drive", label: "Google Drive", icone: "drive", couleur: "bleu" },
  { href: "/admin/parametres/journal-impersonation", label: "Journal", icone: "journal", couleur: "neutre" },
];

// Barre du bas sur téléphone : les pages les plus utilisées, « Plus » pour tout le reste.
export const BARRE_MOBILE: LienNav[] = [
  { href: "/accueil", label: "Accueil", icone: "accueil", couleur: "indigo" },
  { href: "/planning", label: "Planning", icone: "calendrier", couleur: "bleu" },
  { href: "/presences", label: "Présences", icone: "presences", couleur: "vert" },
  { href: "/saison", label: "Saison", icone: "saison", couleur: "fuchsia" },
  { href: "/menu", label: "Plus", icone: "plus", couleur: "neutre" },
];

export function sectionsPour(estAdmin: boolean): SectionNav[] {
  return SECTIONS.filter((s) => !s.direction || estAdmin);
}

// Lien actif : la page elle-même ou l'une de ses sous-pages, en retenant le lien le plus
// précis (« /frais/identite » ne doit pas aussi allumer « /frais »).
export function lienActif(pathname: string, liens: { href: string }[]): string | null {
  const candidats = liens
    .map((l) => l.href)
    .filter((href) => pathname === href || pathname.startsWith(`${href}/`))
    .sort((a, b) => b.length - a.length);
  return candidats[0] ?? null;
}
