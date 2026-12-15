import { db } from "@/lib/db";
import { formaterDuree, volumeHebdoMinutes } from "@/lib/agenda";
import { dureeEnMinutes } from "@/lib/activiteAccessoire";
import { ajouterJours, lundiDe } from "@/lib/planning";
import { libelleTypeEvenement } from "@/lib/saison";
import { DRIVE_PROFS } from "@/lib/navigation";
import { campagneOuverte } from "@/lib/bulletinsCham";
import { contexteBulletins } from "@/lib/calendrierBulletinsServeur";
import { MAIL_DIRECTION, salariesDuRegistre } from "@/lib/clesServeur";
import { seancesSansAppel } from "@/lib/appelsServeur";
import { joursFeries } from "@/lib/joursFeries";
import { resumeSante } from "@/lib/santeTravailServeur";
import { resumeRH } from "@/lib/rhServeur";
import { dateCourte, LIBELLE_TYPE_VISITE } from "@/lib/santeTravail";
import { etatDossier, resteAFaireSalarie, statut as statutMutuelle } from "@/lib/mutuelle";
import { libelleMois } from "@/lib/paie";
import { etatProjets } from "@/lib/projetsServeur";

export interface EtatTuile {
  statut?: string;
  pastille?: number; // quelque chose à traiter
}

const jourCourt = (d: Date) => d.toLocaleDateString("fr-FR", { day: "numeric", month: "short", timeZone: "UTC" });
const moisCourt = (d: Date) => d.toLocaleDateString("fr-FR", { month: "short", timeZone: "UTC" });
const euros = (n: number) => `${n.toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;
const pluriel = (n: number, mot: string) => `${n} ${mot}${n > 1 ? "s" : ""}`;

function aujourdHuiUTC() {
  const m = new Date();
  return new Date(Date.UTC(m.getUTCFullYear(), m.getUTCMonth(), m.getUTCDate()));
}

const CHAMPS_FICHE = [
  "adresseDomicile",
  "numeroPermis",
  "numeroCarteGrise",
  "numeroAssuranceAuto",
  "immatriculationVehicule",
  "marqueModeleVehicule",
  "puissanceFiscale",
] as const;

// La ligne d'état de chaque tuile de la page d'accueil, indexée par l'adresse de la page.
// Toutes les requêtes partent en même temps ; une tuile sans état reste simplement sans
// sous-titre.
export async function etatsAccueil(userId: string, estAdmin: boolean): Promise<Record<string, EtatTuile>> {
  const aujourdHui = aujourdHuiUTC();
  const finSemaine = ajouterJours(lundiDe(aujourdHui), 7);
  const debutMois = new Date(Date.UTC(aujourdHui.getUTCFullYear(), aujourdHui.getUTCMonth(), 1));
  const finMois = new Date(Date.UTC(aujourdHui.getUTCFullYear(), aujourdHui.getUTCMonth() + 1, 1));
  const { periode: periodeBulletins, calendrier: calendrierBulletins } = await contexteBulletins(aujourdHui);
  const feries = await joursFeries({ gte: aujourdHui, lt: ajouterJours(aujourdHui, 120) });

  const [
    reservations,
    demandesEnAttente,
    prochaineSeance,
    creneaux,
    trajets,
    activites,
    identite,
    prochainEvenement,
    nbCham,
    nbCollegues,
    codeAlarme,
    aTraiter,
    invitations,
    suivisCham,
    bulletinsSignes,
    locationsNonPayees,
    biensInventaire,
    facturesDuMois,
    clesEnCirculation,
    documentsActifs,
    nbSignataires,
    moi,
    nbEleves,
    conventionsManquantes,
    echecsMail,
    mesAppels,
    appelsEnRetard,
    devisEmisEnvoyes,
    facturesImpayees,
    devisRecusEnAttente,
  ] = await Promise.all([
    db.demandeCreneau.count({
      where: { statut: "VALIDEE", date: { gte: aujourdHui, lt: finSemaine }, demande: { profId: userId } },
    }),
    db.demandeCreneau.count({ where: { statut: "EN_ATTENTE", demande: { profId: userId } } }),
    db.seance.findFirst({
      where: { date: { gte: aujourdHui, notIn: [...feries].map((t) => new Date(t)) }, classe: { profId: userId, actif: true } },
      orderBy: { date: "asc" },
      include: { classe: { select: { nom: true } } },
    }),
    db.creneauAgenda.findMany({ where: { profId: userId }, select: { dureeMinutes: true, uneSemaineSurDeux: true } }),
    db.trajet.findMany({
      where: { profId: userId, supprimeLe: null, date: { gte: debutMois, lt: finMois } },
      select: { prix: true },
    }),
    db.activiteAccessoire.findMany({
      where: { profId: userId, supprimeLe: null, date: { gte: debutMois, lt: finMois } },
      select: { duree: true },
    }),
    db.identiteProf.findUnique({ where: { profId: userId } }),
    db.evenementSaison.findFirst({ where: { date: { gte: aujourdHui } }, orderBy: [{ date: "asc" }, { heureDebutMinutes: "asc" }] }),
    db.eleveCham.count(),
    db.user.count({ where: { actif: true, id: { not: userId } } }),
    db.codeAlarme.findUnique({ where: { userId }, select: { id: true } }),
    estAdmin ? db.demandeCreneau.count({ where: { statut: "EN_ATTENTE" } }) : Promise.resolve(0),
    estAdmin ? db.user.count({ where: { actif: true, motDePasseHash: null } }) : Promise.resolve(0),
    db.suiviCham.count({ where: { profId: userId } }),
    db.appreciationCham.count({ where: { profId: userId, ...periodeBulletins } }),
    estAdmin
      ? db.locationInstrument.count({ where: { anneeDebut: periodeBulletins.anneeDebut, paye: false } })
      : Promise.resolve(0),
    estAdmin ? db.articleInventaire.count({ where: { etat: { not: "SORTI" } } }) : Promise.resolve(0),
    estAdmin ? db.facture.count({ where: { date: { gte: debutMois, lt: finMois } } }) : Promise.resolve(0),
    estAdmin
      ? db.remiseCles.aggregate({ where: { restitueLe: null }, _sum: { clesAutransMeaudre: true, badgeLans: true, clesVillard: true } })
      : Promise.resolve(null),
    db.documentASigner.findMany({
      where: { retireLe: null },
      select: {
        version: true,
        signatures: { where: { user: { email: { not: MAIL_DIRECTION } } }, select: { userId: true, version: true } },
      },
    }),
    estAdmin ? db.user.count({ where: salariesDuRegistre }) : Promise.resolve(0),
    db.user.findUnique({ where: { id: userId }, select: { email: true } }),
    db.eleveAnnuaire.count(),
    // Réservations validées à venir d'une salle à convention dont le scan n'est pas archivé.
    estAdmin
      ? db.demandeCreneau.count({
          where: {
            statut: "VALIDEE",
            date: { gte: aujourdHui },
            salle: { conventionRequise: true },
            OR: [{ convention: { is: null } }, { convention: { is: { fichierUrl: null } } }],
          },
        })
      : Promise.resolve(0),
    estAdmin ? db.echecMail.count({ where: { vuLe: null } }) : Promise.resolve(0),
    seancesSansAppel(aujourdHui, userId),
    estAdmin ? seancesSansAppel(aujourdHui).then((l) => l.filter((s) => s.enRetard).length) : Promise.resolve(0),
    estAdmin ? db.devisEmis.findMany({ where: { statut: "ENVOYE" }, select: { envoyeLe: true, valableJusquAu: true } }) : Promise.resolve([]),
    estAdmin ? db.factureEmise.findMany({ where: { payeeLe: null }, select: { echeance: true } }) : Promise.resolve([]),
    estAdmin ? db.devisRecu.findMany({ where: { statut: "EN_ATTENTE", valableJusquAu: { not: null } }, select: { valableJusquAu: true } }) : Promise.resolve([]),
  ]);
  // Devis et factures : devis à relancer (15 jours sans réponse) ou expirés, factures en
  // retard, devis fournisseurs dont la validité finit dans la semaine.
  const devisARelancer = devisEmisEnvoyes.filter(
    (d) => d.valableJusquAu < aujourdHui || (d.envoyeLe && aujourdHui.getTime() - d.envoyeLe.getTime() >= 15 * 86400000)
  ).length;
  const facturesEnRetard = facturesImpayees.filter((f) => f.echeance < aujourdHui).length;
  const devisRecusUrgents = devisRecusEnAttente.filter((d) => d.valableJusquAu!.getTime() - aujourdHui.getTime() <= 7 * 86400000).length;

  const ficheManquante = CHAMPS_FICHE.filter((c) => !identite?.[c]).length;
  const minutesActivite = activites.reduce((s, a) => s + dureeEnMinutes(a.duree), 0);
  const volume = volumeHebdoMinutes(creneaux);
  const bulletinsRestants = Math.max(0, suivisCham - bulletinsSignes);
  // Documents à signer : ceux dont je n'ai pas signé la version en cours ; pour la
  // direction, le nombre de signatures qui manquent encore, tous documents confondus.
  const courantes = documentsActifs.map((d) => d.signatures.filter((x) => x.version === d.version));
  // Le compte partagé de la direction ne signe pas.
  const documentsASigner = moi?.email === MAIL_DIRECTION ? 0 : courantes.filter((sigs) => !sigs.some((x) => x.userId === userId)).length;
  const signaturesManquantes = courantes.reduce((n, sigs) => n + Math.max(0, nbSignataires - sigs.length), 0);
  const campagne = campagneOuverte(aujourdHui, periodeBulletins.anneeDebut, periodeBulletins.trimestre, calendrierBulletins);

  // Contrats et avenants : à signer par le prof ; côté direction, ceux en cours de signature.
  const [mesContratsASigner, mesContrats, contratsEnCours, mesIdees, ideesNouvelles, mesDemandesMateriel, materielATraiter, materielUrgent, sante, maVisite] = await Promise.all([
    db.contratProf.count({ where: { profId: userId, papier: false, presidenceSigneLe: { not: null }, profSigneLe: null } }),
    db.contratProf.count({ where: { profId: userId, OR: [{ papier: true }, { presidenceSigneLe: { not: null } }] } }),
    estAdmin ? db.contratProf.count({ where: { papier: false, profSigneLe: null } }) : Promise.resolve(0),
    db.idee.count({ where: { auteurId: userId } }),
    estAdmin ? db.idee.count({ where: { statut: "NOUVELLE" } }) : Promise.resolve(0),
    db.demandeMateriel.count({ where: { statut: { in: ["NOUVELLE", "A_L_ETUDE", "VALIDEE", "COMMANDEE"] } } }),
    estAdmin ? db.demandeMateriel.count({ where: { statut: "NOUVELLE" } }) : Promise.resolve(0),
    estAdmin ? db.demandeMateriel.count({ where: { urgence: "URGENTE", statut: { in: ["NOUVELLE", "A_L_ETUDE", "VALIDEE"] } } }) : Promise.resolve(0),
    estAdmin ? resumeSante(aujourdHui) : Promise.resolve(null),
    // Ma prochaine convocation de santé au travail, dans les 30 jours.
    db.visiteMedicale.findFirst({
      where: { statut: "PREVUE", date: { gte: aujourdHui, lt: ajouterJours(aujourdHui, 31) }, salarie: { userId } },
      orderBy: { date: "asc" },
      select: { type: true, date: true },
    }),
  ]);
  const santeAFaire = sante ? sante.enRetard + sante.aConfirmer + sante.facturesEnRetard : 0;

  // Mutuelle APICIL : ce qu'il me reste à fournir ; côté direction, les dossiers incomplets.
  const champsMutuelle = {
    categorie: true,
    choix: true,
    motifDispense: true,
    bulletinNomFichier: true,
    salarieSigneLe: true,
    employeurSigneLe: true,
    envoyeApicilLe: true,
    pieces: { select: { type: true } },
    volet2: { select: { signeLe: true, nbACouvrir: true, nbCertificats: true, piecesVerifiees: true } },
  } as const;
  const [monDossierMutuelle, dossiersMutuelle] = await Promise.all([
    db.dossierMutuelle.findUnique({ where: { userId }, select: champsMutuelle }),
    estAdmin ? db.dossierMutuelle.findMany({ where: { categorie: "SALARIE" }, select: champsMutuelle }) : Promise.resolve([]),
  ]);
  const resteMutuelle = monDossierMutuelle ? resteAFaireSalarie(etatDossier(monDossierMutuelle)).length : 0;
  const statutsMutuelle = dossiersMutuelle.map((d) => statutMutuelle(etatDossier(d)));
  const mutuelleIncompletes = statutsMutuelle.filter((s) => !["COMPLET", "ENVOYE", "DISPENSE_COMPLETE"].includes(s)).length;

  // Bulletins de paie : mon dernier bulletin ; côté direction, ceux à attribuer et le dernier mois importé.
  const [monDernierBulletin, bulletinsAAttribuer, dernierMoisPaie, projets, rh, mesArrets, maNaissance] = await Promise.all([
    db.bulletinPaie.findFirst({ where: { salarieId: userId, mois: { not: null } }, orderBy: { mois: "desc" }, select: { mois: true } }),
    estAdmin ? db.bulletinPaie.count({ where: { OR: [{ nom: null }, { mois: null }] } }) : Promise.resolve(0),
    estAdmin ? db.bulletinPaie.findFirst({ where: { mois: { not: null }, nom: { not: null } }, orderBy: { mois: "desc" }, select: { mois: true } }) : Promise.resolve(null),
    // Projets : en cours, et échéances (subventions, dates à tenir) proches ou dépassées.
    estAdmin ? etatProjets() : Promise.resolve({ alertes: 0, actifs: 0 }),
    // Suivi du personnel : arrêts déposés à vérifier, dates à tenir ; mes arrêts en cours.
    estAdmin ? resumeRH() : Promise.resolve(null),
    db.absenceSalarie.findMany({ where: { salarie: { userId }, fin: { gte: aujourdHui } }, orderBy: { fin: "desc" }, take: 1, select: { fin: true, statut: true } }),
    db.salarieSante.findUnique({ where: { userId }, select: { dateNaissance: true } }),
  ]);

  return {
    "/planning": { statut: reservations ? `${pluriel(reservations, "réservation")} cette sem.` : "Voir les salles" },
    "/demandes": {
      statut: demandesEnAttente ? `${demandesEnAttente} en attente` : "Aucune en attente",
      pastille: demandesEnAttente || undefined,
    },
    "/presences": {
      pastille: (estAdmin ? appelsEnRetard : mesAppels.filter((s) => s.enRetard).length) || undefined,
      statut: mesAppels.length
        ? `${pluriel(mesAppels.length, "appel")} à faire`
        : appelsEnRetard
          ? `${pluriel(appelsEnRetard, "appel")} en retard (profs)`
          : prochaineSeance
        ? `${prochaineSeance.classe.nom} · ${
            prochaineSeance.date.getTime() === aujourdHui.getTime() ? "aujourd'hui" : jourCourt(prochaineSeance.date)
          }`
        : "Aucune séance prévue",
    },
    "/agenda": { statut: creneaux.length ? `${formaterDuree(volume)} / sem.` : "À remplir" },
    "/frais": {
      statut: trajets.length
        ? `${moisCourt(aujourdHui)} : ${euros(trajets.reduce((s, t) => s + t.prix, 0))}`
        : "Rien ce mois-ci",
    },
    "/activite-accessoire": { statut: minutesActivite ? `${formaterDuree(minutesActivite)} ce mois` : "Rien ce mois-ci" },
    "/frais/identite": maNaissance && !maNaissance.dateNaissance
      ? { statut: "Date de naissance à indiquer", pastille: 1 }
      : { statut: ficheManquante === 0 ? "Complète" : `${pluriel(ficheManquante, "info")} à compléter` },
    "/saison": {
      statut: prochainEvenement
        ? `${libelleTypeEvenement(prochainEvenement.type)} · ${jourCourt(prochainEvenement.date)}`
        : "Aucun événement à venir",
    },
    "/cham": { statut: pluriel(nbCham, "élève") },
    "/bulletins-cham": {
      statut:
        suivisCham === 0
          ? "Ajouter mes élèves"
          : bulletinsRestants === 0
            ? `T${periodeBulletins.trimestre} : tout est signé`
            : `T${periodeBulletins.trimestre} : ${bulletinsRestants} à signer`,
      pastille: campagne && bulletinsRestants ? bulletinsRestants : undefined,
    },
    [DRIVE_PROFS]: { statut: "Documents partagés" },
    "/annuaire": { statut: nbEleves > 0 ? `${pluriel(nbEleves, "élève")} · ${pluriel(nbCollegues, "collègue")}` : pluriel(nbCollegues, "collègue") },
    "/securite": documentsASigner
      ? { statut: `${pluriel(documentsASigner, "document")} à signer`, pastille: documentsASigner }
      : { statut: codeAlarme ? "Code alarme Lans" : "Consignes Villard" },
    "/admin/demandes": {
      statut: echecsMail ? `${pluriel(echecsMail, "mail")} non parti${echecsMail > 1 ? "s" : ""}` : aTraiter ? pluriel(aTraiter, "demande") : "Rien à traiter",
      pastille: aTraiter + echecsMail || undefined,
    },
    "/admin/parametres/profs": { statut: invitations ? pluriel(invitations, "invitation") : "Comptes à jour" },
    "/admin/locations": { statut: locationsNonPayees ? `${locationsNonPayees} non payée${locationsNonPayees > 1 ? "s" : ""}` : "Tout est payé" },
    "/admin/inventaire": { statut: `${biensInventaire} bien${biensInventaire > 1 ? "s" : ""}` },
    "/admin/achats": {
      statut: devisRecusUrgents
        ? `${devisRecusUrgents} devis fournisseur${devisRecusUrgents > 1 ? "s" : ""} à signer`
        : facturesDuMois
          ? `${facturesDuMois} facture${facturesDuMois > 1 ? "s" : ""} ce mois`
          : "Archiver une facture",
      pastille: devisRecusUrgents || undefined,
    },
    "/admin/cles": {
      statut: (() => {
        const n = (clesEnCirculation?._sum.clesAutransMeaudre ?? 0) + (clesEnCirculation?._sum.badgeLans ?? 0) + (clesEnCirculation?._sum.clesVillard ?? 0);
        return n ? `${n} en circulation` : "Aucune remise";
      })(),
    },
    "/contrats": mesContratsASigner
      ? { statut: `${pluriel(mesContratsASigner, "document")} à signer`, pastille: mesContratsASigner }
      : maVisite?.date
        ? { statut: `${LIBELLE_TYPE_VISITE[maVisite.type]} le ${dateCourte(maVisite.date).replace(/ \d{4}$/, "")}` }
        : { statut: mesContrats ? pluriel(mesContrats, "document") : "Aucun document" },
    "/admin/sante": sante
      ? {
          statut: sante.enRetard
            ? `${pluriel(sante.enRetard, "visite")} en retard`
            : sante.aConfirmer
              ? `${pluriel(sante.aConfirmer, "visite")} à confirmer`
              : sante.facturesEnRetard
                ? `${pluriel(sante.facturesEnRetard, "facture")} en retard`
                : sante.bientot
                  ? `${pluriel(sante.bientot, "visite")} à prévoir`
                  : sante.aRenseigner
                    ? `${pluriel(sante.aRenseigner, "fiche")} à compléter`
                    : sante.alertes
                      ? `${pluriel(sante.alertes, "point")} à vérifier`
                      : sante.salaries
                        ? "Suivi à jour"
                        : "Ajouter les salariés",
          pastille: santeAFaire || undefined,
        }
      : {},
    "/plans-de-scene": { statut: "Concerts et ensembles" },
    "/materiel": { statut: mesDemandesMateriel ? `${pluriel(mesDemandesMateriel, "demande")} en cours` : "Demander du matériel" },
    "/admin/materiel": {
      statut: materielUrgent ? `${materielUrgent} urgente${materielUrgent > 1 ? "s" : ""}` : materielATraiter ? `${pluriel(materielATraiter, "demande")} à traiter` : "Rien de nouveau",
      pastille: materielATraiter + materielUrgent ? Math.max(materielATraiter, materielUrgent) : undefined,
    },
    "/idees": { statut: mesIdees ? `${pluriel(mesIdees, "idée")} envoyée${mesIdees > 1 ? "s" : ""}` : "Proposer une idée" },
    "/admin/idees": ideesNouvelles ? { statut: `${ideesNouvelles} nouvelle${ideesNouvelles > 1 ? "s idées" : " idée"}`, pastille: ideesNouvelles } : { statut: "Rien de nouveau" },
    "/admin/contrats": { statut: contratsEnCours ? `${contratsEnCours} en cours de signature` : "Déposer un contrat" },
    "/mutuelle": !monDossierMutuelle
      ? { statut: "Pas de dossier" }
      : resteMutuelle
        ? { statut: `${pluriel(resteMutuelle, "chose")} à faire`, pastille: resteMutuelle }
        : { statut: monDossierMutuelle.choix === "DISPENSE" ? "Dispense envoyée" : "Dossier rendu" },
    "/admin/rh": rh
      ? rh.aValider
        ? { statut: `${pluriel(rh.aValider, "arrêt")} à vérifier`, pastille: rh.aValider }
        : rh.urgentes
          ? { statut: `${pluriel(rh.urgentes, "date")} à tenir`, pastille: rh.urgentes }
          : { statut: rh.absents ? `${pluriel(rh.absents, "absent")} en ce moment` : rh.aFaire ? `${pluriel(rh.aFaire, "chose")} à faire` : "Tout est à jour" }
      : {},
    "/absences": mesArrets[0]
      ? { statut: mesArrets[0].statut === "A_VALIDER" ? "Arrêt envoyé" : `Jusqu'au ${dateCourte(mesArrets[0].fin).replace(/ d{4}$/, "")}` }
      : { statut: "Déposer un arrêt" },
    "/paie": { statut: monDernierBulletin?.mois ? `Dernier : ${libelleMois(monDernierBulletin.mois)}` : "Aucun bulletin" },
    "/admin/paie": bulletinsAAttribuer
      ? { statut: `${pluriel(bulletinsAAttribuer, "bulletin")} à attribuer`, pastille: bulletinsAAttribuer }
      : { statut: dernierMoisPaie?.mois ? `Dernier : ${libelleMois(dernierMoisPaie.mois)}` : "Importer les bulletins" },
    "/admin/mutuelle": {
      statut: dossiersMutuelle.length === 0 ? "Aucun dossier" : mutuelleIncompletes ? `${pluriel(mutuelleIncompletes, "dossier")} incomplet${mutuelleIncompletes > 1 ? "s" : ""}` : "Tout est complet",
    },
    "/admin/documents": {
      statut: documentsActifs.length === 0 ? "Publier un document" : signaturesManquantes ? `${pluriel(signaturesManquantes, "signature")} en attente` : "Tout est signé",
    },
    "/admin/conventions": {
      statut: conventionsManquantes ? `${pluriel(conventionsManquantes, "convention")} à archiver` : "Tout est archivé",
      pastille: conventionsManquantes || undefined,
    },
    "/admin/devis": {
      statut: facturesEnRetard
        ? `${pluriel(facturesEnRetard, "facture")} en retard`
        : devisARelancer
          ? `${pluriel(devisARelancer, "devis")} à relancer`.replace("deviss", "devis")
          : facturesImpayees.length
              ? `${pluriel(facturesImpayees.length, "facture")} à encaisser`
              : "Faire un devis",
      pastille: facturesEnRetard + devisARelancer || undefined,
    },
    "/admin/projets": projets.alertes
      ? { statut: `${pluriel(projets.alertes, "échéance")} à tenir`, pastille: projets.alertes }
      : { statut: projets.actifs ? `${pluriel(projets.actifs, "projet")} en cours` : "Créer un projet" },
    "/admin/parametres": { statut: "Salles, trajets…" },
  };
}
