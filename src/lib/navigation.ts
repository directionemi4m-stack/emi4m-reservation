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
  | "personnel"
  | "arret"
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
  | "risques"
  | "projets"
  | "mutuelle"
  | "paie"
  | "demandes"
  | "dossier"
  | "documents";

export interface LienNav {
  href: string;
  label: string;
  icone: CleIcone;
  couleur: CouleurTuile;
  externe?: boolean; // ouvert dans un nouvel onglet (ex. dossier Google Drive)
  sousLiens?: LienNav[]; // regroupement (cf. GroupeNav)
  // Page personnelle d'un salarié dont la direction a sa propre version (« Ma mutuelle » et
  // « Mutuelle ») : masquée pour la direction, qui n'a plus deux tuiles pour un même sujet.
  // (Le compte direction est partagé : il n'a ni bulletins, ni mutuelle, ni demandes.)
  perso?: boolean;
}

export interface GroupeNav extends LienNav {
  description: string; // ligne d'état quand aucune page du groupe n'a rien à signaler
  sousLiens: LienNav[];
}

export const estGroupe = (l: LienNav): l is GroupeNav => !!l.sousLiens;

// État d'une tuile de regroupement, tiré de celui de ses pages : pastilles additionnées, et
// les messages de ce qui est à faire (sinon sa description).
export function etatGroupe(groupe: GroupeNav, etats: Record<string, { statut?: string; pastille?: number }>) {
  const aFaire = groupe.sousLiens.map((l) => etats[l.href]).filter((e) => e?.pastille);
  const pastille = aFaire.reduce((s, e) => s + (e!.pastille ?? 0), 0);
  return {
    pastille: pastille || undefined,
    statut: aFaire.length ? aFaire.map((e) => e!.statut).filter(Boolean).join(" · ") : groupe.description,
  };
}

// Dossier Google Drive partagé avec les profs (documents communs).
export const DRIVE_PROFS = "https://drive.google.com/drive/folders/1cY-r8qA6yMeIf3PNztUkgWMWVzL2OWSa?usp=sharing";

export interface SectionNav {
  titre: string;
  liens: LienNav[];
  direction?: boolean; // réservée à la direction
  titreDirection?: string; // titre vu par la direction quand ses pages personnelles sont masquées
}

// Tuiles qui regroupent plusieurs pages : elles ouvrent une petite page de choix, avec les
// mêmes tuiles que l'accueil. Une page qui en fait partie allume le regroupement dans le menu.
export const MES_DEMANDES: GroupeNav = {
  href: "/mes-demandes",
  label: "Mes demandes",
  icone: "demandes",
  couleur: "bleu",
  description: "Salles, matériel, idées",
  perso: true, // direction : À traiter, Matériel demandé, Idées des profs
  sousLiens: [
    { href: "/demandes", label: "Salles", icone: "porte", couleur: "bleu" },
    { href: "/materiel", label: "Matériel", icone: "materiel", couleur: "orange" },
    { href: "/idees", label: "Boîte à idées", icone: "idee", couleur: "jaune" },
  ],
};

export const MON_DOSSIER: GroupeNav = {
  href: "/mon-dossier",
  label: "Mon dossier",
  icone: "dossier",
  couleur: "cyan",
  description: "Fiche, contrats, mutuelle, paie, arrêts",
  perso: true, // direction : Contrats profs, Mutuelle, Bulletins de paie
  sousLiens: [
    { href: "/frais/identite", label: "Ma fiche", icone: "fiche", couleur: "cyan" },
    { href: "/contrats", label: "Mes contrats", icone: "contrat", couleur: "indigo" },
    { href: "/mutuelle", label: "Ma mutuelle", icone: "mutuelle", couleur: "rose" },
    { href: "/paie", label: "Mes bulletins de paie", icone: "paie", couleur: "turquoise" },
    { href: "/absences", label: "Mes arrêts de travail", icone: "arret", couleur: "rouge" },
    { href: "/formations", label: "Mes formations", icone: "ecole", couleur: "orange" },
  ],
};

export const DOCUMENTS: GroupeNav = {
  href: "/documents-ecole",
  label: "Documents",
  icone: "documents",
  couleur: "indigo",
  description: "Règlement, DUERP, sécurité, bilans, réunions, Drive",
  sousLiens: [
    { href: "/documents-ecole/reglement-interieur", label: "Règlement intérieur", icone: "reglement", couleur: "indigo" },
    { href: "/documents-ecole/projet-etablissement", label: "Projet d'établissement", icone: "projet", couleur: "turquoise" },
    { href: "/documents-ecole/duerp", label: "DUERP", icone: "risques", couleur: "ambre" },
    { href: "/securite", label: "Sécurité", icone: "securite", couleur: "rouge" },
    { href: "/comptes-rendus", label: "Bilans et réunions", icone: "bilan", couleur: "violet" },
    { href: DRIVE_PROFS, label: "Drive des profs", icone: "drive", couleur: "bleu", externe: true },
  ],
};

export const GROUPES: GroupeNav[] = [MES_DEMANDES, MON_DOSSIER, DOCUMENTS];

export const SECTIONS: SectionNav[] = [
  {
    titre: "Ma semaine",
    liens: [
      { href: "/planning", label: "Planning", icone: "calendrier", couleur: "bleu" },
      { href: "/presences", label: "Présences", icone: "presences", couleur: "vert" },
      { href: "/agenda", label: "Emploi du temps", icone: "horloge", couleur: "turquoise" },
      MES_DEMANDES,
    ],
  },
  {
    titre: "Frais et dossier",
    titreDirection: "Frais des profs",
    liens: [
      { href: "/frais", label: "Frais km", icone: "voiture", couleur: "ambre" },
      { href: "/activite-accessoire", label: "Activité acc.", icone: "musique", couleur: "orange" },
      MON_DOSSIER,
    ],
  },
  {
    titre: "Vie musicale",
    liens: [
      { href: "/saison", label: "Saison", icone: "saison", couleur: "fuchsia" },
      { href: "/plans-de-scene", label: "Plans de scène", icone: "scene", couleur: "violet" },
      { href: "/cham", label: "CHAM", icone: "ecole", couleur: "indigo" },
      { href: "/bulletins-cham", label: "Bulletins CHAM", icone: "bulletin", couleur: "vert" },
    ],
  },
  {
    titre: "L'école",
    liens: [{ href: "/annuaire", label: "Annuaire", icone: "annuaire", couleur: "cyan" }, DOCUMENTS],
  },
  {
    titre: "Direction",
    direction: true,
    liens: [
      { href: "/admin/demandes", label: "À traiter", icone: "boite", couleur: "rouge" },
      { href: "/admin/idees", label: "Idées des profs", icone: "idee", couleur: "jaune" },
      { href: "/admin/parametres", label: "Paramètres", icone: "parametres", couleur: "neutre" },
    ],
  },
  {
    titre: "Personnel",
    direction: true,
    liens: [
      { href: "/admin/parametres/profs", label: "Profs", icone: "profs", couleur: "violet" },
      { href: "/admin/rh", label: "Suivi RH", icone: "personnel", couleur: "orange" },
      { href: "/admin/contrats", label: "Contrats profs", icone: "contrat", couleur: "indigo" },
      { href: "/admin/documents", label: "Signatures", icone: "signature", couleur: "indigo" },
      { href: "/admin/sante", label: "Visites médicales", icone: "sante", couleur: "rose" },
      { href: "/admin/formations", label: "Formations", icone: "ecole", couleur: "orange" },
      { href: "/admin/mutuelle", label: "Mutuelle", icone: "mutuelle", couleur: "rose" },
      { href: "/admin/paie", label: "Bulletins de paie", icone: "paie", couleur: "turquoise" },
      { href: "/admin/cles", label: "Clés et badges", icone: "cles", couleur: "jaune" },
    ],
  },
  {
    titre: "Argent",
    direction: true,
    liens: [
      { href: "/admin/achats", label: "Achats", icone: "achats", couleur: "ambre" },
      { href: "/admin/devis", label: "Facturation", icone: "devis", couleur: "turquoise" },
      { href: "/admin/projets", label: "Projets", icone: "projets", couleur: "violet" },
      { href: "/admin/conventions", label: "Conventions", icone: "convention", couleur: "bleu" },
    ],
  },
  {
    titre: "Matériel",
    direction: true,
    liens: [
      { href: "/admin/inventaire", label: "Inventaire", icone: "inventaire", couleur: "cyan" },
      { href: "/admin/materiel", label: "Matériel demandé", icone: "materiel", couleur: "orange" },
      { href: "/admin/locations", label: "Locations", icone: "location", couleur: "violet" },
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

// Rubriques et tuiles d'un utilisateur. La direction n'a pas les pages personnelles qui
// doublent les siennes ; une rubrique qui se retrouve vide disparaît, et « Frais et
// dossier » devient « Frais des profs » (elle y choisit le prof dont elle gère les frais).
export function sectionsPour(estAdmin: boolean): SectionNav[] {
  if (!estAdmin) return SECTIONS.filter((s) => !s.direction);
  return SECTIONS.map((s) => {
    const liens = s.liens.filter((l) => !l.perso);
    return { ...s, titre: liens.length < s.liens.length ? (s.titreDirection ?? s.titre) : s.titre, liens };
  }).filter((s) => s.liens.length > 0);
}

// Lien actif : la page elle-même ou l'une de ses sous-pages, en retenant le lien le plus
// précis (« /frais/identite » ne doit pas aussi allumer « /frais »). Une page d'un
// regroupement allume le regroupement (« /mutuelle » allume « Mon dossier »).
export function lienActif(pathname: string, liens: { href: string; sousLiens?: { href: string }[] }[]): string | null {
  const candidats = liens
    .flatMap((l) => [l.href, ...(l.sousLiens ?? []).map((s) => s.href)].map((href) => ({ href, lien: l.href })))
    .filter(({ href }) => pathname === href || pathname.startsWith(`${href}/`))
    .sort((a, b) => b.href.length - a.href.length);
  return candidats[0]?.lien ?? null;
}
