import Link from "next/link";
import { notFound } from "next/navigation";
import { IconExternalLink, IconFileTypePdf, IconSquare, IconSquareCheck, IconTrash } from "@tabler/icons-react";
import { db } from "@/lib/db";
import { aujourdHuiUTC, echeancesDe, champsEcheances } from "@/lib/rhServeur";
import {
  CATEGORIES_PREAVIS,
  COULEUR_ETAT_RH,
  ecart,
  echeanceVisible,
  etatEtapes,
  etatRH,
  joursDansAnnee,
  joursInclus,
  LIBELLE_CATEGORIE_PREAVIS,
  LIBELLE_ETAT_RH,
  LIBELLE_MOTIF_DEPART,
  LIBELLE_NOTIFICATION,
  LIBELLE_TYPE_ABSENCE,
  LIBELLE_TYPE_CONTRAT,
  LIBELLE_TYPE_ENTRETIEN,
  prochainBilan,
  prochainEntretien,
  casierAnnee,
  TYPES_CONTRAT,
  type CleEtape,
  type MotifDepart,
  type TypeAbsence,
} from "@/lib/rh";
import { champClass, FormSante, libelleClass } from "@/components/sante/FormSante";
import { BoutonConfirme } from "@/components/sante/BoutonConfirme";
import { FormAbsence, FormAttestation, FormDepart, FormEntretien, FormEnvoiAttestation } from "@/components/rh/FormulairesRH";
import { annulerDepart, basculerEtape, casierVu, enregistrerFiche, supprimerAbsence, supprimerAttestation, supprimerEntretien, validerAbsence } from "../actions";

const iso = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : "");
const jour = (d: Date) => d.toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const quand = (d: Date) => d.toLocaleDateString("fr-FR", { day: "numeric", month: "short", timeZone: "Europe/Paris" });
const bouton = "inline-flex items-center gap-1 rounded-md border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50";
const lien = "inline-flex items-center gap-1 text-xs text-brand-accent hover:underline";

// Fiche du personnel d'un salarié : arrêts et absences, départ, entretiens, registre.
export default async function FicheRhPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ envoye?: string }> }) {
  const { id } = await params;
  const { envoye } = await searchParams;
  const s = await db.salarieSante.findUnique({
    where: { id },
    select: {
      ...champsEcheances,
      qualification: true,
      tempsPartiel: true,
      categoriePreavis: true,
      titreSejourType: true,
      titreSejourNumero: true,
      notes: true,
      user: { select: { id: true, actif: true, email: true } },
      absences: {
        orderBy: { debut: "desc" },
        select: { id: true, type: true, debut: true, fin: true, prolongation: true, statut: true, deposeParSalarie: true, commentaire: true, nomFichier: true, driveUrl: true, cabinetPrevenuLe: true },
      },
      depart: {
        select: { id: true, motif: true, notifieLe: true, dernierJour: true, preavisMois: true, preavisDispense: true, notes: true, nomFichier: true, driveUrl: true, etapesFaites: true, cabinetPrevenuLe: true, compteFermeLe: true },
      },
      entretiens: { orderBy: { date: "desc" }, select: { id: true, type: true, date: true, commentaire: true, nomFichier: true, driveUrl: true } },
      attestations: {
        orderBy: { emiseLe: "desc" },
        select: { id: true, emiseLe: true, fonction: true, enPoste: true, debut: true, fin: true, signee: true, scan: true, driveUrl: true, envoyeeLe: true, envoyeeA: true },
      },
    },
  });
  if (!s) notFound();
  const aujourdHui = aujourdHuiUTC();
  const absences = s.absences.map((a) => ({ ...a, type: a.type as TypeAbsence }));
  const etat = etatRH(s, absences, s.depart, aujourdHui);
  const echeances = echeancesDe(s, aujourdHui).filter((e) => echeanceVisible(e, aujourdHui));
  const userId = s.userId;
  const [clesDetenues, cours] = userId
    ? await Promise.all([
        db.remiseCles.count({ where: { profId: userId, restitueLe: null } }),
        db.classe.count({ where: { profId: userId } }),
      ])
    : [0, 0];
  const annees = [...new Set(absences.filter((a) => a.statut === "VALIDEE").flatMap((a) => [a.debut.getUTCFullYear(), a.fin.getUTCFullYear()]))].sort((a, b) => b - a);
  const casier = casierAnnee(s.casierVuLe, aujourdHui);
  const entretien = prochainEntretien(s.embaucheLe, s.entretiens);
  const bilan = prochainBilan(s.embaucheLe, s.entretiens);
  const indices: Partial<Record<CleEtape, string>> = {
    CLES: userId ? (clesDetenues ? `${clesDetenues} remise${clesDetenues > 1 ? "s" : ""} de clés non rendue${clesDetenues > 1 ? "s" : ""} (registre des clés)` : "Aucune clé en circulation à son nom") : undefined,
    COURS: userId ? (cours ? `${cours} cours encore à son nom` : "Plus aucun cours à son nom") : undefined,
  };

  return (
    <>
      <Link href="/admin/rh" className="text-sm text-brand-accent hover:underline">
        ‹ Tout le personnel
      </Link>
      {envoye && <p className="rounded-md bg-status-dispo/10 p-3 text-sm text-emerald-800">Mail envoyé au cabinet de paie (copie dans la boîte de la direction).</p>}

      <section className="flex flex-col gap-2 rounded-lg bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-semibold text-brand-slate">
            {s.prenom} {s.nom}
          </h2>
          <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${COULEUR_ETAT_RH[etat.etat]}`}>{LIBELLE_ETAT_RH[etat.etat]}</span>
        </div>
        <p className="text-sm text-slate-700">
          {[
            s.poste,
            s.typeContrat && LIBELLE_TYPE_CONTRAT[s.typeContrat],
            s.embaucheLe && `entré${s.sexe === "F" ? "e" : ""} le ${jour(s.embaucheLe)}`,
            etat.etat === "ABSENT" && etat.type && `${LIBELLE_TYPE_ABSENCE[etat.type].toLowerCase()} jusqu'au ${jour(etat.jusquAu!)}`,
            etat.etat === "PREAVIS" && `dernier jour le ${jour(etat.jusquAu!)}`,
            etat.etat === "PARTI" && etat.jusquAu && `parti${s.sexe === "F" ? "e" : ""} le ${jour(etat.jusquAu)}`,
          ]
            .filter(Boolean)
            .join(" · ") || "Fiche à compléter (en bas de page)."}
        </p>
        <div className="flex flex-wrap gap-x-4 gap-y-1">
          <Link href={`/admin/sante/salarie/${s.id}`} className={lien}>
            Visites médicales
          </Link>
          <Link href="/admin/contrats" className={lien}>
            Contrats
          </Link>
          {userId && (
            <Link href={`/admin/paie?salarie=${userId}`} className={lien}>
              Bulletins de paie
            </Link>
          )}
          <Link href="/admin/mutuelle" className={lien}>
            Mutuelle
          </Link>
        </div>
        {echeances.length > 0 && (
          <ul className="mt-1 flex flex-col gap-1">
            {echeances.map((e) => (
              <li key={e.cle} className={`rounded-md px-2 py-1.5 text-sm text-slate-700 ${e.date && ecart(aujourdHui, e.date) < 0 ? "bg-status-occupee/10" : "bg-status-attente/10"}`}>
                {e.texte}
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Arrêts et absences */}
      <section className="flex flex-col gap-3 rounded-lg bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-sm font-semibold text-brand-slate">Arrêts et absences</h2>
          {annees.length > 0 && (
            <p className="text-xs text-slate-500">
              {annees
                .slice(0, 3)
                .map((an) => `${an} : ${absences.filter((a) => a.statut === "VALIDEE").reduce((n, a) => n + joursDansAnnee(a, an), 0)} j`)
                .join(" · ")}
            </p>
          )}
        </div>
        <ul className="flex flex-col divide-y divide-slate-100">
          {absences.map((a) => (
            <li key={a.id} className="flex flex-col gap-2 py-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-800">
                    {LIBELLE_TYPE_ABSENCE[a.type]}
                    {a.prolongation && " (prolongation)"}
                  </p>
                  <p className="text-xs text-slate-500">
                    du {jour(a.debut)} au {jour(a.fin)} · {joursInclus(a.debut, a.fin)} jours
                    {a.deposeParSalarie && " · déposé par le salarié"}
                    {a.commentaire && ` · ${a.commentaire}`}
                  </p>
                </div>
                {a.statut === "A_VALIDER" ? (
                  <span className="shrink-0 rounded-full bg-status-attente/15 px-2 py-0.5 text-xs font-medium text-amber-800">À vérifier</span>
                ) : a.cabinetPrevenuLe ? (
                  <span className="shrink-0 text-xs text-slate-500">Cabinet prévenu le {quand(a.cabinetPrevenuLe)}</span>
                ) : null}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {a.nomFichier && (
                  <a href={`/api/rh/absence/${a.id}`} target="_blank" rel="noopener" className={bouton}>
                    <IconFileTypePdf size={14} aria-hidden /> Arrêt
                  </a>
                )}
                {a.driveUrl && (
                  <a href={a.driveUrl} target="_blank" rel="noopener" className={lien}>
                    <IconExternalLink size={13} aria-hidden /> Drive
                  </a>
                )}
                {a.statut === "A_VALIDER" && (
                  <FormSante action={validerAbsence} libelle="Valider l'arrêt" secondaire className="flex flex-wrap items-center gap-2">
                    <input type="hidden" name="id" value={a.id} />
                  </FormSante>
                )}
                {a.statut === "VALIDEE" && !a.cabinetPrevenuLe && (
                  <Link href={`/admin/rh/mail/absence/${a.id}`} className={`${bouton} border-brand-accent text-brand-accent`}>
                    Préparer le mail au cabinet
                  </Link>
                )}
                <BoutonConfirme action={supprimerAbsence} id={a.id} question="Supprimer cette absence ? Les séances marquées « absent » à cause d'elle redeviennent normales.">
                  <IconTrash size={13} aria-hidden /> Supprimer
                </BoutonConfirme>
              </div>
              <details className="rounded-md bg-slate-50 p-3">
                <summary className="cursor-pointer text-xs font-medium text-brand-accent">Modifier (dates, type, justificatif)</summary>
                <div className="mt-3">
                  <FormAbsence
                    salarieId={s.id}
                    absence={{ id: a.id, type: a.type, debut: iso(a.debut), fin: iso(a.fin), prolongation: a.prolongation, commentaire: a.commentaire ?? "", aPdf: !!a.nomFichier }}
                  />
                </div>
              </details>
            </li>
          ))}
          {absences.length === 0 && <li className="py-2 text-sm text-slate-500">Aucun arrêt ni absence enregistré.</li>}
        </ul>
        <details className="rounded-md border border-slate-200 p-3">
          <summary className="cursor-pointer text-sm font-medium text-brand-accent">Ajouter un arrêt ou une absence</summary>
          <p className="mt-2 text-xs text-slate-500">
            {userId ? "Ses cours de la période seront marqués « absent » dans les présences. " : ""}Une visite de reprise est ajoutée d&apos;office dans Visites médicales quand elle est obligatoire (maladie de 60 jours ou plus, accident du travail de 30 jours ou plus, maladie professionnelle, maternité).
            {userId ? " Le salarié peut aussi déposer son arrêt lui-même depuis « Mon dossier »." : ""}
          </p>
          <div className="mt-3">
            <FormAbsence salarieId={s.id} />
          </div>
        </details>
      </section>

      {/* Départ */}
      <section className="flex flex-col gap-3 rounded-lg bg-white p-4 shadow-sm">
        <h2 className="text-sm font-semibold text-brand-slate">Départ</h2>
        {s.depart ? (
          <>
            <p className="text-sm text-slate-700">
              {LIBELLE_MOTIF_DEPART[s.depart.motif as MotifDepart]} · {LIBELLE_NOTIFICATION[s.depart.motif as MotifDepart].toLowerCase()} {jour(s.depart.notifieLe)} · dernier jour le{" "}
              <strong>{jour(s.depart.dernierJour)}</strong>
              {s.depart.preavisDispense ? " · dispense de préavis" : s.depart.preavisMois ? ` · préavis de ${s.depart.preavisMois} mois` : ""}
            </p>
            {s.depart.notes && <p className="text-xs italic text-slate-500">{s.depart.notes}</p>}
            <div className="flex flex-wrap items-center gap-2">
              {s.depart.nomFichier && (
                <a href={`/api/rh/depart/${s.depart.id}/lettre`} target="_blank" rel="noopener" className={bouton}>
                  <IconFileTypePdf size={14} aria-hidden /> Lettre
                </a>
              )}
              {s.depart.driveUrl && (
                <a href={s.depart.driveUrl} target="_blank" rel="noopener" className={lien}>
                  <IconExternalLink size={13} aria-hidden /> Drive
                </a>
              )}
              {s.depart.motif === "DEMISSION" && (
                <a href={`/api/rh/depart/${s.depart.id}/accuse`} target="_blank" rel="noopener" className={bouton}>
                  <IconFileTypePdf size={14} aria-hidden /> Accusé de réception
                </a>
              )}
              <a href={`/api/rh/depart/${s.depart.id}/certificat`} target="_blank" rel="noopener" className={bouton}>
                <IconFileTypePdf size={14} aria-hidden /> Certificat de travail
              </a>
              {!s.depart.cabinetPrevenuLe && (
                <Link href={`/admin/rh/mail/depart/${s.depart.id}`} className={`${bouton} border-brand-accent text-brand-accent`}>
                  Préparer le mail au cabinet
                </Link>
              )}
            </div>
            {(!s.embaucheLe || !s.poste) && <p className="text-xs text-status-occupee">Pour le certificat de travail, complétez la date d&apos;entrée et l&apos;emploi dans la fiche ci-dessous.</p>}
            <ul className="flex flex-col gap-1">
              {etatEtapes({ ...s.depart, motif: s.depart.motif as MotifDepart }, !userId).map((e) => (
                <li key={e.cle}>
                  <form action={basculerEtape} className="flex items-start gap-2">
                    <input type="hidden" name="id" value={s.depart!.id} />
                    <input type="hidden" name="cle" value={e.cle} />
                    <button type="submit" disabled={e.cle === "COMPTE"} className="mt-0.5 text-brand-accent disabled:text-slate-400" aria-label={e.fait ? `Décocher : ${e.libelle}` : `Cocher : ${e.libelle}`}>
                      {e.fait ? <IconSquareCheck size={18} aria-hidden /> : <IconSquare size={18} aria-hidden />}
                    </button>
                    <span className={`text-sm ${e.fait ? "text-slate-400 line-through" : "text-slate-700"}`}>
                      {e.libelle}
                      {e.cle === "CABINET" && s.depart!.cabinetPrevenuLe && ` (le ${quand(s.depart!.cabinetPrevenuLe)})`}
                      {!e.fait && indices[e.cle] && <span className="block text-xs text-slate-500 no-underline">{indices[e.cle]}</span>}
                    </span>
                  </form>
                </li>
              ))}
            </ul>
            <details className="rounded-md bg-slate-50 p-3">
              <summary className="cursor-pointer text-xs font-medium text-brand-accent">Modifier le départ</summary>
              <div className="mt-3">
                <FormDepart
                  salarieId={s.id}
                  categorie={s.categoriePreavis}
                  embaucheLe={iso(s.embaucheLe) || null}
                  depart={{
                    motif: s.depart.motif as MotifDepart,
                    notifieLe: iso(s.depart.notifieLe),
                    dernierJour: iso(s.depart.dernierJour),
                    preavisMois: s.depart.preavisMois,
                    preavisDispense: s.depart.preavisDispense,
                    notes: s.depart.notes ?? "",
                    aPdf: !!s.depart.nomFichier,
                  }}
                />
              </div>
              <div className="mt-3 border-t border-slate-200 pt-3">
                <BoutonConfirme action={annulerDepart} id={s.depart.id} question="Annuler ce départ (démission retirée…) ? La date de sortie est effacée et le compte rouvert s'il avait été fermé.">
                  <IconTrash size={13} aria-hidden /> Annuler le départ
                </BoutonConfirme>
              </div>
            </details>
          </>
        ) : (
          <details className="rounded-md border border-slate-200 p-3">
            <summary className="cursor-pointer text-sm font-medium text-brand-accent">Enregistrer un départ (démission, fin de contrat…)</summary>
            <p className="mt-2 text-xs text-slate-500">
              L&apos;appli calcule le dernier jour, prépare l&apos;accusé de réception, le certificat de travail et le mail au cabinet, et liste ce qu&apos;il reste à faire. Le compte de l&apos;appli se ferme tout seul le lendemain du dernier jour.
            </p>
            <div className="mt-3">
              <FormDepart salarieId={s.id} categorie={s.categoriePreavis} embaucheLe={iso(s.embaucheLe) || null} />
            </div>
          </details>
        )}
      </section>

      {/* Attestations de travail */}
      <section className="flex flex-col gap-3 rounded-lg bg-white p-4 shadow-sm">
        <h2 className="text-sm font-semibold text-brand-slate">Attestations de travail</h2>
        <p className="text-xs text-slate-500">
          Pour une banque, un bailleur, France Travail&nbsp;: l&apos;appli écrit l&apos;attestation, y pose la signature de la direction, la range dans le Drive et l&apos;envoie au salarié ou à
          l&apos;ancien salarié.
        </p>
        {s.attestations.length > 0 && (
          <ul className="flex flex-col divide-y divide-slate-100">
            {s.attestations.map((a) => (
              <li key={a.id} className="flex flex-col gap-2 py-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-800">
                    {jour(a.emiseLe)} · {a.fonction}
                  </p>
                  <p className="text-xs text-slate-500">
                    {[
                      a.enPoste ? "en poste" : "ancien salarié",
                      a.debut && a.fin ? `du ${jour(a.debut)} au ${jour(a.fin)}` : a.debut ? `depuis le ${jour(a.debut)}` : a.fin ? `jusqu'au ${jour(a.fin)}` : null,
                      a.scan ? "document d'origine déposé" : a.signee ? "signée" : "sans signature",
                      a.envoyeeLe ? `envoyée le ${quand(a.envoyeeLe)} à ${a.envoyeeA}` : "pas encore envoyée",
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <a href={`/api/rh/attestation/${a.id}`} target="_blank" rel="noopener" className={bouton}>
                    <IconFileTypePdf size={14} aria-hidden /> Attestation
                  </a>
                  {a.driveUrl && (
                    <a href={a.driveUrl} target="_blank" rel="noopener" className={lien}>
                      <IconExternalLink size={13} aria-hidden /> Drive
                    </a>
                  )}
                  <BoutonConfirme action={supprimerAttestation} id={a.id} question="Supprimer cette attestation ? Le fichier du Drive part à la corbeille.">
                    <IconTrash size={13} aria-hidden /> Supprimer
                  </BoutonConfirme>
                </div>
                <details className="rounded-md bg-slate-50 p-3">
                  <summary className="cursor-pointer text-xs font-medium text-brand-accent">{a.envoyeeLe ? "Renvoyer par mail" : "Envoyer par mail"}</summary>
                  <div className="mt-3">
                    <FormEnvoiAttestation id={a.id} email={a.envoyeeA ?? s.user?.email ?? ""} prenom={s.prenom} />
                  </div>
                </details>
              </li>
            ))}
          </ul>
        )}
        <details className="rounded-md border border-slate-200 p-3">
          <summary className="cursor-pointer text-sm font-medium text-brand-accent">Écrire une attestation de travail</summary>
          <div className="mt-3">
            <FormAttestation
              salarieId={s.id}
              fonction={(s.poste ?? "").toLowerCase()}
              enPoste={!s.sortieLe}
              debut={iso(s.embaucheLe)}
              fin={iso(s.sortieLe)}
              aujourdHui={iso(aujourdHui)}
            />
          </div>
        </details>
      </section>

      {/* Entretiens */}
      <section className="flex flex-col gap-3 rounded-lg bg-white p-4 shadow-sm">
        <h2 className="text-sm font-semibold text-brand-slate">Entretiens professionnels</h2>
        <p className="text-xs text-slate-500">
          Depuis la loi du 24 octobre 2025 : un entretien de parcours professionnel la première année, puis tous les 4 ans ; un bilan récapitulatif tous les 8 ans.
          {entretien && ` Prochain entretien avant le ${jour(entretien)}.`}
          {bilan && ` Prochain bilan avant le ${jour(bilan)}.`}
          {!entretien && " Indiquez la date d'entrée ou le dernier entretien pour calculer le prochain."}
        </p>
        {s.entretiens.length > 0 && (
          <ul className="flex flex-col divide-y divide-slate-100">
            {s.entretiens.map((e) => (
              <li key={e.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <p className="text-sm text-slate-800">
                  {LIBELLE_TYPE_ENTRETIEN[e.type]} · {jour(e.date)}
                  {e.commentaire && <span className="text-xs text-slate-500"> · {e.commentaire}</span>}
                </p>
                <div className="flex items-center gap-2">
                  {e.nomFichier && (
                    <a href={`/api/rh/entretien/${e.id}`} target="_blank" rel="noopener" className={bouton}>
                      <IconFileTypePdf size={14} aria-hidden /> Compte rendu
                    </a>
                  )}
                  <BoutonConfirme action={supprimerEntretien} id={e.id} question="Supprimer cet entretien ?">
                    <IconTrash size={13} aria-hidden />
                  </BoutonConfirme>
                </div>
              </li>
            ))}
          </ul>
        )}
        <details className="rounded-md border border-slate-200 p-3">
          <summary className="cursor-pointer text-sm font-medium text-brand-accent">Ajouter un entretien (même ancien)</summary>
          <div className="mt-3">
            <FormEntretien salarieId={s.id} />
          </div>
        </details>
      </section>

      {/* Fiche */}
      <section className="flex flex-col gap-3 rounded-lg bg-white p-4 shadow-sm">
        <h2 className="text-sm font-semibold text-brand-slate">Fiche et registre du personnel</h2>
        <div className="flex flex-wrap items-center gap-3 rounded-md bg-slate-50 p-3 text-sm text-slate-700">
          <span>
            Extrait de casier judiciaire (B3) : {s.casierVuLe ? `consulté le ${jour(s.casierVuLe)}` : "jamais noté"}
            {!casier.fait && <span className="text-status-occupee"> · à consulter avant le {jour(casier.avant)}</span>}
          </span>
          <form action={casierVu}>
            <input type="hidden" name="id" value={s.id} />
            <button type="submit" className={bouton}>
              Consulté aujourd&apos;hui
            </button>
          </form>
          <span className="w-full text-xs text-slate-500">Le document n&apos;est pas gardé : les contrats prévoient sa destruction après consultation.</span>
        </div>
        <FormSante action={enregistrerFiche} libelle="Enregistrer la fiche" className="grid gap-3 sm:grid-cols-2">
          <input type="hidden" name="id" value={s.id} />
          {!s.userId && (
            <>
              <label className={libelleClass}>
                Prénom
                <input name="prenom" defaultValue={s.prenom} required className={champClass} />
              </label>
              <label className={libelleClass}>
                Nom
                <input name="nom" defaultValue={s.nom} required className={champClass} />
              </label>
            </>
          )}
          <label className={libelleClass}>
            Sexe
            <select name="sexe" defaultValue={s.sexe ?? ""} className={champClass}>
              <option value="">—</option>
              <option value="F">Femme</option>
              <option value="M">Homme</option>
            </select>
          </label>
          <label className={libelleClass}>
            Date de naissance
            <input type="date" name="dateNaissance" defaultValue={iso(s.dateNaissance)} className={champClass} />
          </label>
          <label className={libelleClass}>
            Nationalité
            <input name="nationalite" defaultValue={s.nationalite ?? ""} placeholder="Française" className={champClass} />
          </label>
          <label className={libelleClass}>
            Emploi
            <input name="poste" defaultValue={s.poste ?? ""} placeholder="Professeur de formation musicale" className={champClass} />
          </label>
          <label className={libelleClass}>
            Qualification
            <input name="qualification" defaultValue={s.qualification ?? ""} placeholder="Groupe C, coefficient 280" className={champClass} />
          </label>
          <label className={libelleClass}>
            Catégorie (pour le préavis)
            <select name="categoriePreavis" defaultValue={s.categoriePreavis} className={champClass}>
              {CATEGORIES_PREAVIS.map((c) => (
                <option key={c} value={c}>
                  {LIBELLE_CATEGORIE_PREAVIS[c]}
                </option>
              ))}
            </select>
          </label>
          <label className={libelleClass}>
            Contrat
            <select name="typeContrat" defaultValue={s.typeContrat ?? ""} className={champClass}>
              <option value="">—</option>
              {TYPES_CONTRAT.map((t) => (
                <option key={t} value={t}>
                  {LIBELLE_TYPE_CONTRAT[t]}
                </option>
              ))}
            </select>
          </label>
          <label className={libelleClass}>
            Temps
            <select name="tempsPartiel" defaultValue={s.tempsPartiel === true ? "oui" : s.tempsPartiel === false ? "non" : ""} className={champClass}>
              <option value="">—</option>
              <option value="oui">Temps partiel</option>
              <option value="non">Temps plein</option>
            </select>
          </label>
          <label className={libelleClass}>
            Date d&apos;entrée
            <input type="date" name="embaucheLe" defaultValue={iso(s.embaucheLe)} className={champClass} />
          </label>
          <label className={libelleClass}>
            Fin de la période d&apos;essai
            <input type="date" name="finPeriodeEssai" defaultValue={iso(s.finPeriodeEssai)} className={champClass} />
          </label>
          <label className={libelleClass}>
            Fin du contrat (CDD)
            <input type="date" name="finContrat" defaultValue={iso(s.finContrat)} className={champClass} />
          </label>
          <label className={libelleClass}>
            Dernier extrait B3 consulté le
            <input type="date" name="casierVuLe" defaultValue={iso(s.casierVuLe)} className={champClass} />
          </label>
          <fieldset className="grid gap-3 rounded-md border border-slate-200 p-3 sm:col-span-2 sm:grid-cols-3">
            <legend className="px-1 text-xs font-medium text-slate-600">Salarié étranger hors Union européenne : titre de séjour</legend>
            <label className={libelleClass}>
              Type
              <input name="titreSejourType" defaultValue={s.titreSejourType ?? ""} placeholder="Carte de séjour pluriannuelle" className={champClass} />
            </label>
            <label className={libelleClass}>
              Numéro
              <input name="titreSejourNumero" defaultValue={s.titreSejourNumero ?? ""} className={champClass} />
            </label>
            <label className={libelleClass}>
              Valable jusqu&apos;au
              <input type="date" name="titreSejourFin" defaultValue={iso(s.titreSejourFin)} className={champClass} />
            </label>
          </fieldset>
        </FormSante>
        {s.notes && <p className="text-xs italic text-slate-500">Note : {s.notes}</p>}
        <p className="text-xs text-slate-500">La date de sortie se renseigne avec le départ. Les notes et la date de déclaration au service de santé sont dans Visites médicales.</p>
      </section>
    </>
  );
}
