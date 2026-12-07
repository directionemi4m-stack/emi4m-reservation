// Bulletins de paie : reconnaissance du salarié et du mois dans le texte d'un PDF, découpage
// d'un PDF du mois (tous les bulletins à la suite) en un bulletin par salarié, noms de
// fichiers. Module pur, testé.

export const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];

// « 2026-11 » <-> 1er novembre 2026 (UTC, comme les colonnes @db.Date).
export const cleMois = (d: Date) => `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
export function lireCleMois(cle: string | null | undefined): Date | null {
  const m = /^(\d{4})-(\d{2})$/.exec(String(cle ?? "").trim());
  if (!m) return null;
  const annee = Number(m[1]);
  const mois = Number(m[2]);
  if (annee < 2000 || annee > 2100 || mois < 1 || mois > 12) return null;
  return new Date(Date.UTC(annee, mois - 1, 1));
}
export const libelleMois = (d: Date) => `${MOIS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
export const libelleMoisMaj = (d: Date) => libelleMois(d).replace(/^./, (c) => c.toUpperCase());

// Mois de paie par défaut d'un import : le mois précédent (les bulletins arrivent début du mois suivant).
export function moisPrecedent(aujourdHui: Date) {
  return new Date(Date.UTC(aujourdHui.getUTCFullYear(), aujourdHui.getUTCMonth() - 1, 1));
}

// Majuscules, sans accents, tirets et apostrophes changés en espaces, espaces simples.
export function normaliser(t: string) {
  return t
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toUpperCase()
    .replace(/[-'’_.,;:/()]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const MOIS_NORMALISES = MOIS.map(normaliser);

// Mois de paie lu dans un bulletin : « Période du 01/11/2026 au 30/11/2026 », « Période :
// novembre 2026 », « Paie de novembre 2026 », « 11/2026 »… La période passe avant le reste
// (la date de paiement est souvent le mois suivant).
export function moisDepuisTexte(texte: string): Date | null {
  const t = texte.replace(/\s+/g, " ");
  const periode = /p[ée]riode[^0-9a-z]{0,20}(?:du\s*)?(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})/i.exec(t) ?? /\bdu\s*(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})\s*au\s*\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}/i.exec(t);
  if (periode) {
    const annee = Number(periode[3].length === 2 ? `20${periode[3]}` : periode[3]);
    const mois = Number(periode[2]);
    if (mois >= 1 && mois <= 12 && annee >= 2000 && annee <= 2100) return new Date(Date.UTC(annee, mois - 1, 1));
  }
  const n = normaliser(t);
  const motsPeriode = /(?:PERIODE|PAIE|MOIS|BULLETIN)(?: DE| DU| D)?(?: PAIE| SALAIRE| LA)?(?: PERIODE)?(?: DE| DU)? ?([A-Z]+) (\d{4})/.exec(n);
  if (motsPeriode) {
    const i = MOIS_NORMALISES.indexOf(motsPeriode[1]);
    if (i >= 0) return new Date(Date.UTC(Number(motsPeriode[2]), i, 1));
  }
  const nomme = new RegExp(`\\b(${MOIS_NORMALISES.join("|")}) (20\\d{2})\\b`).exec(n);
  if (nomme) return new Date(Date.UTC(Number(nomme[2]), MOIS_NORMALISES.indexOf(nomme[1]), 1));
  return null;
}

export interface Salarie {
  id: string;
  nom: string;
  prenom: string;
}

// Le salarié dont le nom figure sur la page (« RIVAL Jeanne », « Jeanne RIVAL », « Mme RIVAL
// Jeanne »). Plusieurs salariés trouvés : on garde celui dont le nom complet apparaît en
// premier (l'en-tête du bulletin), sauf égalité impossible à trancher.
export function trouverSalarie(texte: string, salaries: Salarie[]): Salarie | null {
  const n = ` ${normaliser(texte)} `;
  let meilleur: { s: Salarie; position: number } | null = null;
  let ambigu = false;
  for (const s of salaries) {
    const nom = normaliser(s.nom);
    const prenom = normaliser(s.prenom);
    if (!nom || !prenom) continue;
    const positions = [n.indexOf(` ${nom} ${prenom} `), n.indexOf(` ${prenom} ${nom} `)].filter((p) => p >= 0);
    if (!positions.length) continue;
    const position = Math.min(...positions);
    if (!meilleur || position < meilleur.position) {
      ambigu = false;
      meilleur = { s, position };
    } else if (position === meilleur.position) ambigu = true;
  }
  return meilleur && !ambigu ? meilleur.s : null;
}

// Le salarié d'après le nom du fichier (« Bulletin_RIVAL_Jeanne_2026-11.pdf »), en dernier recours.
export function trouverSalarieDansNom(nomFichier: string, salaries: Salarie[]) {
  return trouverSalarie(nomFichier.replace(/\.pdf$/i, ""), salaries);
}

export interface Morceau {
  pages: number[]; // index des pages (à partir de 0)
  salarie: Salarie | null;
  mois: Date | null;
}

// Découpe un PDF page par page : une page où figure un salarié commence son bulletin (sauf
// si c'est la suite du même salarié pour le même mois) ; une page sans nom reconnu est la
// suite du bulletin en cours. Un fichier sans aucun nom reconnu reste d'un seul tenant.
export function decouper(textes: string[], salaries: Salarie[], indice?: { salarie?: Salarie | null }): Morceau[] {
  const morceaux: Morceau[] = [];
  textes.forEach((texte, i) => {
    const salarie = trouverSalarie(texte, salaries);
    const mois = moisDepuisTexte(texte);
    const courant = morceaux.at(-1);
    const memeMois = !mois || !courant?.mois || courant.mois.getTime() === mois.getTime();
    if (courant && (!salarie || (courant.salarie?.id === salarie.id && memeMois))) {
      // Page sans nom reconnu, ou suite du même bulletin.
      courant.pages.push(i);
      courant.mois ??= mois;
    } else if (courant && !courant.salarie && salarie && morceaux.length === 1) {
      // Page(s) de garde sans nom avant le premier bulletin : rattachées à lui.
      courant.pages.push(i);
      courant.salarie = salarie;
      courant.mois = mois ?? courant.mois;
    } else {
      morceaux.push({ pages: [i], salarie, mois });
    }
  });
  if (morceaux.length === 1 && !morceaux[0].salarie && indice?.salarie) morceaux[0].salarie = indice.salarie;
  return morceaux;
}

const sansAccents = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "");
const propre = (t: string) => sansAccents(t).replace(/[^A-Za-z0-9-]+/g, "_").replace(/^_+|_+$/g, "");

// « Bulletin_paie_2026-11_RIVAL_Jeanne.pdf »
export function nomFichierBulletin(s: { nom: string; prenom: string } | null, mois: Date | null) {
  const qui = s ? `${propre(s.nom).toUpperCase()}_${propre(s.prenom)}` : "a_attribuer";
  return `Bulletin_paie_${mois ? cleMois(mois) : "mois_inconnu"}_${qui}.pdf`;
}

// Bulletins regroupés par année (la plus récente d'abord), pour l'affichage.
export function parAnnee<T extends { mois: Date | null }>(liste: T[]): [number, T[]][] {
  const m = new Map<number, T[]>();
  for (const b of liste) {
    if (!b.mois) continue;
    const a = b.mois.getUTCFullYear();
    m.set(a, [...(m.get(a) ?? []), b]);
  }
  return [...m.entries()].sort((a, b) => b[0] - a[0]).map(([a, l]) => [a, l.sort((x, y) => y.mois!.getTime() - x.mois!.getTime())]);
}
