import { db } from "@/lib/db";
import { deposerDocumentPersonnel } from "@/lib/drive";
import { envoyerAlerteDirection } from "@/lib/mail";
import { envoyerPush } from "@/lib/push";
import { synchroniserAbsencesProf } from "@/lib/sheets";
import { aujourdHuiUTC } from "@/lib/santeTravailServeur";
import { lireCoordonnees } from "@/lib/coordonneesServeur";
import { MAIL_DIRECTION } from "@/lib/clesServeur";
import {
  ajouterJours,
  chaines,
  champsRegistreManquants,
  doitRappelerRH,
  echeancesSalarie,
  echeanceVisible,
  ecart,
  estArret,
  LIBELLE_MOTIF_DEPART,
  LIBELLE_TYPE_ABSENCE,
  LIBELLE_TYPE_CONTRAT,
  LIBELLE_TYPE_ENTRETIEN,
  repriseObligatoire,
  type EcheanceRH,
  type MotifDepart,
  type TypeAbsence,
} from "@/lib/rh";

export { aujourdHuiUTC };

const jourLong = (d: Date) => d.toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const iso = (d: Date) => d.toISOString().slice(0, 10);
export const dossierSalarie = (s: { prenom: string; nom: string }) => `${s.nom.toUpperCase()} ${s.prenom}`.trim();

// Le compte de la direction n'est pas une personne : le directeur a son propre compte de salarié.
export const estCompteDirection = (email: string | null | undefined) => !!email && email.toLowerCase() === MAIL_DIRECTION.toLowerCase();

// La fiche du personnel d'un salarié de l'appli, créée au besoin (même fiche que la santé au travail).
// Jamais pour le compte de la direction, qui ferait doublon avec celui du directeur.
export async function salariePourUtilisateur(userId: string) {
  const existante = await db.salarieSante.findUnique({ where: { userId }, select: { id: true, prenom: true, nom: true } });
  if (existante) return existante;
  const u = await db.user.findUnique({ where: { id: userId }, select: { nom: true, prenom: true, email: true } });
  if (!u || estCompteDirection(u.email)) return null;
  return db.salarieSante.create({ data: { userId, nom: u.nom, prenom: u.prenom }, select: { id: true, prenom: true, nom: true } });
}

// --- Échéances ---

export const champsEcheances = {
  id: true,
  prenom: true,
  nom: true,
  userId: true,
  embaucheLe: true,
  sortieLe: true,
  typeContrat: true,
  finContrat: true,
  finPeriodeEssai: true,
  titreSejourFin: true,
  casierVuLe: true,
  dateNaissance: true,
  nationalite: true,
  sexe: true,
  poste: true,
  entretiens: { select: { type: true, date: true } },
  depart: { select: { motif: true, dernierJour: true, etapesFaites: true, cabinetPrevenuLe: true, compteFermeLe: true } },
} as const;

type SalarieEcheances = Awaited<ReturnType<typeof chargerPourEcheances>>[number];
const chargerPourEcheances = () => db.salarieSante.findMany({ select: champsEcheances, orderBy: [{ nom: "asc" }, { prenom: "asc" }] });
export const echeancesDe = (s: SalarieEcheances, aujourdHui: Date) => echeancesSalarie({ ...s, aUnCompte: !!s.userId }, aujourdHui);

export async function toutesEcheances(aujourdHui = aujourdHuiUTC()): Promise<EcheanceRH[]> {
  return (await chargerPourEcheances()).flatMap((s) => echeancesDe(s, aujourdHui));
}

// Pour la tuile de l'accueil : arrêts déposés à vérifier, et dates à tenir (proches, dépassées ou à renseigner).
export async function resumeRH(aujourdHui = aujourdHuiUTC()) {
  const [aValider, echeances, absents] = await Promise.all([
    db.absenceSalarie.count({ where: { statut: "A_VALIDER" } }),
    toutesEcheances(aujourdHui),
    db.absenceSalarie.findMany({ where: { statut: "VALIDEE", debut: { lte: aujourdHui }, fin: { gte: aujourdHui } }, distinct: ["salarieId"], select: { salarieId: true } }),
  ]);
  const visibles = echeances.filter((e) => echeanceVisible(e, aujourdHui));
  const urgentes = visibles.filter((e) => e.date && ecart(aujourdHui, e.date) <= 7).length;
  return { aValider, aFaire: visibles.length, urgentes, absents: absents.length };
}

// --- Planning : séances du prof marquées pendant un arrêt ou un congé ---

const sansAccents = (x: string) => x.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z]+/g, " ").trim();

// Comptes dont les cours sont ceux du salarié : le sien, plus celui de la direction quand le
// salarié est le directeur (nommé dans les coordonnées de l'école), dont les cours y sont rattachés.
async function comptesDesCours(salarie: { userId: string | null; prenom: string; nom: string }): Promise<string[]> {
  const ids = salarie.userId ? [salarie.userId] : [];
  const { directionNom } = await lireCoordonnees();
  const qui = sansAccents(`${salarie.prenom} ${salarie.nom}`);
  if (directionNom && (sansAccents(directionNom) === qui || sansAccents(directionNom) === sansAccents(`${salarie.nom} ${salarie.prenom}`))) {
    const direction = await db.user.findFirst({ where: { email: { equals: MAIL_DIRECTION, mode: "insensitive" } }, select: { id: true } });
    if (direction && !ids.includes(direction.id)) ids.push(direction.id);
  }
  return ids;
}

export async function marquerSeances(absenceId: string): Promise<number> {
  const a = await db.absenceSalarie.findUnique({
    where: { id: absenceId },
    select: { id: true, type: true, debut: true, fin: true, statut: true, salarie: { select: { userId: true, prenom: true, nom: true } } },
  });
  await db.absenceProf.deleteMany({ where: { absenceSalarieId: absenceId } });
  if (!a || a.statut !== "VALIDEE") return 0;
  const comptes = await comptesDesCours(a.salarie);
  if (comptes.length === 0) return 0;
  const seances = await db.seance.findMany({
    where: { date: { gte: a.debut, lte: a.fin }, classe: { profId: { in: comptes } }, pointage: { is: null } },
    select: { id: true, classeId: true, classe: { select: { profId: true } }, absenceProf: { select: { type: true } } },
  });
  const type = estArret(a.type as TypeAbsence) ? "ARRET_MALADIE" : "CONGE";
  const commentaire = `${LIBELLE_TYPE_ABSENCE[a.type as TypeAbsence]} du ${jourLong(a.debut)} au ${jourLong(a.fin)}`;
  let n = 0;
  for (const s of seances) {
    if (s.absenceProf?.type === "RATTRAPAGE") continue; // un rattrapage déjà prévu par le prof reste tel quel
    await db.absenceProf.upsert({
      where: { seanceId: s.id },
      create: { seanceId: s.id, classeId: s.classeId, profId: s.classe.profId, type, commentaire, absenceSalarieId: a.id },
      update: { type, commentaire, absenceSalarieId: a.id },
    });
    n++;
  }
  try {
    await synchroniserAbsencesProf();
  } catch (erreur) {
    console.error("Synchronisation Google Sheets (absences) en échec :", erreur);
  }
  return n;
}

// --- Visite de reprise (santé au travail) ---

// Crée la visite de reprise « à demander » quand un arrêt (avec ses prolongations) la rend
// obligatoire. Renvoie la phrase à afficher, ou null.
export async function prevoirVisiteReprise(salarieId: string): Promise<string | null> {
  const absences = await db.absenceSalarie.findMany({ where: { salarieId, statut: "VALIDEE" }, select: { id: true, type: true, debut: true, fin: true } });
  const recentes = chaines(absences.map((a) => ({ ...a, type: a.type as TypeAbsence }))).filter(
    (c) => repriseObligatoire(c.type, c.jours) && c.fin >= ajouterJours(aujourdHuiUTC(), -30)
  );
  let phrase: string | null = null;
  for (const c of recentes) {
    const deja = await db.visiteMedicale.findFirst({
      where: { salarieId, type: "REPRISE", OR: [{ date: { gte: c.debut } }, { creeLe: { gte: c.debut } }] },
      select: { id: true },
    });
    if (deja) continue;
    const reprise = ajouterJours(c.fin, 1);
    await db.visiteMedicale.create({
      data: {
        salarieId,
        type: "REPRISE",
        statut: "DEMANDEE",
        commentaire: `${LIBELLE_TYPE_ABSENCE[c.type]} de ${c.jours} jours, reprise prévue le ${jourLong(reprise)} : visite à organiser au plus tard 8 jours après la reprise.`,
      },
    });
    phrase = `Visite de reprise obligatoire : ajoutée dans Visites médicales, à demander au service de santé au travail pour la reprise du ${jourLong(reprise)}.`;
  }
  return phrase;
}

// --- Drive ---

export async function archiverAbsence(id: string): Promise<boolean> {
  const a = await db.absenceSalarie.findUnique({ where: { id }, select: { pdf: true, type: true, debut: true, prolongation: true, driveFileId: true, salarie: { select: { prenom: true, nom: true } } } });
  if (!a?.pdf) return false;
  const nomFichier = `${iso(a.debut)} ${LIBELLE_TYPE_ABSENCE[a.type as TypeAbsence]}${a.prolongation ? " (prolongation)" : ""}.pdf`;
  const depot = await deposerDocumentPersonnel({ dossierSalarie: dossierSalarie(a.salarie), rubrique: "Arrêts de travail", nomFichier, contenu: a.pdf, fichierExistantId: a.driveFileId });
  if (!depot) return false;
  await db.absenceSalarie.update({ where: { id }, data: { driveFileId: depot.id, driveUrl: depot.url, nomFichier } });
  return true;
}

export async function archiverLettreDepart(id: string): Promise<boolean> {
  const d = await db.departSalarie.findUnique({ where: { id }, select: { pdf: true, motif: true, notifieLe: true, driveFileId: true, salarie: { select: { prenom: true, nom: true } } } });
  if (!d?.pdf) return false;
  const nomFichier = `${iso(d.notifieLe)} ${d.motif === "DEMISSION" ? "Lettre de démission" : `Départ - ${LIBELLE_MOTIF_DEPART[d.motif as MotifDepart]}`}.pdf`;
  const depot = await deposerDocumentPersonnel({ dossierSalarie: dossierSalarie(d.salarie), rubrique: "Départ", nomFichier, contenu: d.pdf, fichierExistantId: d.driveFileId });
  if (!depot) return false;
  await db.departSalarie.update({ where: { id }, data: { driveFileId: depot.id, driveUrl: depot.url, nomFichier } });
  return true;
}

// « Dossiers du personnel / BIECHLE Brigitte / Attestations de travail / 2024-09-13 Attestation de travail.pdf ».
export async function archiverAttestation(id: string): Promise<boolean> {
  const a = await db.attestationTravail.findUnique({ where: { id }, select: { pdf: true, emiseLe: true, driveFileId: true, salarie: { select: { prenom: true, nom: true } } } });
  if (!a) return false;
  const nomFichier = `${iso(a.emiseLe)} Attestation de travail.pdf`;
  const depot = await deposerDocumentPersonnel({ dossierSalarie: dossierSalarie(a.salarie), rubrique: "Attestations de travail", nomFichier, contenu: a.pdf, fichierExistantId: a.driveFileId });
  if (!depot) return false;
  await db.attestationTravail.update({ where: { id }, data: { driveFileId: depot.id, driveUrl: depot.url, nomFichier } });
  return true;
}

export async function archiverEntretien(id: string): Promise<boolean> {
  const e = await db.entretienSalarie.findUnique({ where: { id }, select: { pdf: true, type: true, date: true, driveFileId: true, salarie: { select: { prenom: true, nom: true } } } });
  if (!e?.pdf) return false;
  const nomFichier = `${iso(e.date)} ${LIBELLE_TYPE_ENTRETIEN[e.type]}.pdf`;
  const depot = await deposerDocumentPersonnel({ dossierSalarie: dossierSalarie(e.salarie), rubrique: "Entretiens professionnels", nomFichier, contenu: e.pdf, fichierExistantId: e.driveFileId });
  if (!depot) return false;
  await db.entretienSalarie.update({ where: { id }, data: { driveFileId: depot.id, driveUrl: depot.url, nomFichier } });
  return true;
}

// --- Mails au cabinet de paie : brouillons relus par la direction ---

export async function parametresRH() {
  return (await db.parametresRH.findUnique({ where: { id: "singleton" } })) ?? { cabinetNom: null, cabinetEmail: null };
}

async function signature() {
  const c = await lireCoordonnees();
  return [c.directionNom ? `${c.directionNom}${c.directionFonction ? `, ${c.directionFonction.toLowerCase()}` : ""}` : "La direction", c.nom].join("\n");
}

const moisDe = (d: Date) => d.toLocaleDateString("fr-FR", { month: "long", year: "numeric", timeZone: "UTC" });

export async function brouillonAbsence(a: { type: string; debut: Date; fin: Date; prolongation: boolean; nomFichier: string | null; salarie: { prenom: string; nom: string; poste: string | null } }) {
  const type = a.type as TypeAbsence;
  const qui = `${a.salarie.prenom} ${a.salarie.nom.toUpperCase()}`;
  const libelle = `${LIBELLE_TYPE_ABSENCE[type]}${a.prolongation ? " (prolongation)" : ""}`;
  const lignes = [
    "Bonjour,",
    "",
    `${a.nomFichier ? "Veuillez trouver ci-joint" : "Pour information,"} ${estArret(type) ? "l'arrêt de travail" : "le justificatif du congé"} de ${qui}${a.salarie.poste ? ` (${a.salarie.poste.toLowerCase()})` : ""} : ${libelle.toLowerCase()} du ${jourLong(a.debut)} au ${jourLong(a.fin)} inclus.`,
    "",
    `Merci d'en tenir compte pour la paie de ${moisDe(a.debut)}${a.fin.getUTCMonth() !== a.debut.getUTCMonth() ? ` et des mois suivants` : ""}, et de faire le nécessaire auprès de la CPAM (attestation de salaire).`,
  ];
  if (type === "ACCIDENT_TRAVAIL") lignes.push("", "S'agissant d'un accident du travail, pouvez-vous nous confirmer qui se charge de la déclaration à la CPAM (dans les 48 heures) ?");
  lignes.push("", "Bien cordialement,", await signature());
  return { sujet: `${libelle} : ${qui}, du ${jourLong(a.debut)} au ${jourLong(a.fin)}`, message: lignes.join("\n") };
}

const INDEMNITE: Partial<Record<MotifDepart, string>> = {
  RUPTURE_CONVENTIONNELLE: "l'indemnité spécifique de rupture conventionnelle",
  LICENCIEMENT: "l'indemnité de licenciement",
  RETRAITE: "l'indemnité de départ à la retraite",
  FIN_CDD: "l'indemnité de fin de contrat, si elle est due",
};

export async function brouillonDepart(d: { motif: string; notifieLe: Date; dernierJour: Date; preavisMois: number | null; preavisDispense: boolean; nomFichier: string | null; salarie: { prenom: string; nom: string; poste: string | null } }) {
  const motif = d.motif as MotifDepart;
  const qui = `${d.salarie.prenom} ${d.salarie.nom.toUpperCase()}`;
  const preavis = d.preavisDispense ? ", avec dispense de préavis" : d.preavisMois ? `, à l'issue d'un préavis de ${d.preavisMois} mois` : "";
  const indemnite = INDEMNITE[motif];
  const lignes = [
    "Bonjour,",
    "",
    `${qui}${d.salarie.poste ? ` (${d.salarie.poste.toLowerCase()})` : ""} quitte l'école : ${LIBELLE_MOTIF_DEPART[motif].toLowerCase()} du ${jourLong(d.notifieLe)}. Son dernier jour sera le ${jourLong(d.dernierJour)}${preavis}.`,
    "",
    "Pouvez-vous préparer pour cette date :",
    `- son dernier bulletin de paie, avec l'indemnité compensatrice de congés payés${indemnite ? ` et ${indemnite}` : ""} ;`,
    "- son reçu pour solde de tout compte ;",
    "- son attestation France Travail ;",
    "- la déclaration de fin de contrat (DSN).",
    "",
    `Le certificat de travail est préparé par l'école.${d.nomFichier ? " La lettre est jointe à ce mail." : ""}`,
    "",
    "Bien cordialement,",
    await signature(),
  ];
  return { sujet: `Départ de ${qui} le ${jourLong(d.dernierJour)}`, message: lignes.join("\n") };
}

// --- Notifications et tâches du matin ---

const direction = async () => (await db.user.findMany({ where: { role: "ADMIN", actif: true }, select: { id: true } })).map((u) => u.id);

// Un salarié vient de déposer un arrêt depuis son espace.
export async function prevenirDirectionArret(absenceId: string, urlBase: string) {
  const a = await db.absenceSalarie.findUnique({ where: { id: absenceId }, select: { type: true, debut: true, fin: true, prolongation: true, salarie: { select: { id: true, prenom: true, nom: true } } } });
  if (!a) return;
  const qui = `${a.salarie.prenom} ${a.salarie.nom}`;
  const quoi = `${LIBELLE_TYPE_ABSENCE[a.type as TypeAbsence]}${a.prolongation ? " (prolongation)" : ""} du ${jourLong(a.debut)} au ${jourLong(a.fin)}`;
  const chemin = `/admin/rh/${a.salarie.id}`;
  await envoyerAlerteDirection({
    sujet: `${qui} a déposé un arrêt de travail`,
    titre: "Arrêt de travail déposé",
    texte: `${qui} a déposé dans l'appli : ${quoi}.\n\nVérifiez-le puis validez-le : ses cours seront marqués « absent » dans les présences, et le mail au cabinet de paie sera prêt à relire.`,
    url: `${urlBase}${chemin}`,
    libelleBouton: "Voir l'arrêt",
  });
  await envoyerPush(await direction(), { titre: "Arrêt de travail déposé", corps: `${qui} : ${quoi}.`, url: chemin }).catch(() => 0);
}

// Le lendemain du dernier jour, le compte du salarié parti est fermé (jamais celui de la direction).
export async function fermerComptesPartis(aujourdHui = aujourdHuiUTC()): Promise<number> {
  const departs = await db.departSalarie.findMany({
    where: { dernierJour: { lt: aujourdHui }, compteFermeLe: null, salarie: { userId: { not: null } } },
    select: { id: true, salarie: { select: { userId: true, user: { select: { role: true } } } } },
  });
  let n = 0;
  for (const d of departs) {
    if (d.salarie.user?.role === "ADMIN") continue;
    await db.user.update({ where: { id: d.salarie.userId! }, data: { actif: false } });
    await db.departSalarie.update({ where: { id: d.id }, data: { compteFermeLe: new Date() } });
    n++;
  }
  return n;
}

// Rappel quotidien (cf. /api/cron/rappels-rh) : un seul mail et une notification pour les dates
// RH qui approchent ou sont dépassées (cf. doitRappelerRH).
export async function envoyerRappelsRH(urlBase: string) {
  const aujourdHui = aujourdHuiUTC();
  const comptesFermes = await fermerComptesPartis(aujourdHui);
  const echeances = (await toutesEcheances(aujourdHui)).filter((e) => e.date);
  const deja = new Map((await db.rappelRH.findMany({ where: { cle: { in: echeances.map((e) => e.cle) } } })).map((r) => [r.cle, r]));
  const aRappeler = echeances.filter((e) => doitRappelerRH(e, aujourdHui, deja.get(e.cle) ?? null)).sort((a, b) => a.date!.getTime() - b.date!.getTime());
  if (aRappeler.length === 0) return { envoye: false, comptesFermes };

  const ligne = (e: EcheanceRH) => `- ${e.qui} : ${e.texte}${e.date! < aujourdHui ? " (date dépassée)" : ""}`;
  const unSeul = new Set(aRappeler.map((e) => e.salarieId)).size === 1;
  const chemin = unSeul ? `/admin/rh/${aRappeler[0].salarieId}` : "/admin/rh";
  const n = aRappeler.length;
  await envoyerAlerteDirection({
    sujet: n > 1 ? `Personnel : ${n} dates à tenir` : `Personnel : ${aRappeler[0].qui}`,
    titre: "Personnel : dates à tenir",
    texte: `${n > 1 ? "Ces dates approchent ou sont dépassées" : "Cette date approche ou est dépassée"} :\n${aRappeler.map(ligne).join("\n")}\n\nUne fois fait, notez-le dans la fiche du salarié pour ne plus recevoir ce rappel.`,
    url: `${urlBase}${chemin}`,
    libelleBouton: unSeul ? "Ouvrir la fiche" : "Ouvrir le suivi du personnel",
  });
  await envoyerPush(await direction(), {
    titre: "Personnel : dates à tenir",
    corps: n > 1 ? `${n} dates approchent ou sont dépassées.` : `${aRappeler[0].qui} : ${aRappeler[0].texte}.`,
    url: chemin,
  }).catch(() => 0);
  for (const e of aRappeler) {
    await db.rappelRH.upsert({ where: { cle: e.cle }, create: { cle: e.cle, date: e.date!, rappelLe: aujourdHui }, update: { date: e.date!, rappelLe: aujourdHui } });
  }
  return { envoye: true, rappels: n, comptesFermes };
}

// --- Registre unique du personnel ---

// Salariés présents et partis depuis moins de 5 ans, dans l'ordre des embauches (L1221-13).
export async function lignesRegistre(aujourdHui = aujourdHuiUTC()) {
  const limite = new Date(Date.UTC(aujourdHui.getUTCFullYear() - 5, aujourdHui.getUTCMonth(), aujourdHui.getUTCDate()));
  const salaries = await db.salarieSante.findMany({
    where: { OR: [{ sortieLe: null }, { sortieLe: { gte: limite } }] },
    select: {
      id: true,
      nom: true,
      prenom: true,
      sexe: true,
      dateNaissance: true,
      nationalite: true,
      poste: true,
      qualification: true,
      typeContrat: true,
      tempsPartiel: true,
      embaucheLe: true,
      sortieLe: true,
      titreSejourType: true,
      titreSejourNumero: true,
    },
  });
  const t = (d: Date | null) => d?.getTime() ?? Number.MAX_SAFE_INTEGER;
  salaries.sort((a, b) => t(a.embaucheLe) - t(b.embaucheLe) || a.nom.localeCompare(b.nom, "fr"));
  return salaries.map((s) => ({
    id: s.id,
    manquants: champsRegistreManquants(s),
    ligne: {
      nom: s.nom,
      prenom: s.prenom,
      sexe: s.sexe,
      dateNaissance: s.dateNaissance,
      nationalite: s.nationalite,
      poste: s.poste,
      qualification: s.qualification,
      contrat: [s.typeContrat ? LIBELLE_TYPE_CONTRAT[s.typeContrat] : "", s.tempsPartiel === true ? "temps partiel" : s.tempsPartiel === false ? "temps plein" : ""].filter(Boolean).join(", "),
      embaucheLe: s.embaucheLe,
      sortieLe: s.sortieLe,
      titreSejour: s.titreSejourType || s.titreSejourNumero ? [s.titreSejourType, s.titreSejourNumero && `n° ${s.titreSejourNumero}`].filter(Boolean).join(" ") : null,
    },
  }));
}
