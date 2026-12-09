import Link from "next/link";
import { notFound } from "next/navigation";
import { IconAlertTriangle, IconArrowLeft, IconBrandGoogleDrive, IconExternalLink, IconPlus, IconSquare, IconSquareCheck } from "@tabler/icons-react";
import { db } from "@/lib/db";
import { etatDevis, euros, LIBELLE_ETAT, totalDocument } from "@/lib/devis";
import { COULEUR_STATUT, COULEUR_SUBVENTION, LIBELLE_STATUT, LIBELLE_SUBVENTION, LIBELLE_TYPE, montantSaisi } from "@/lib/projets";
import { aujourdHuiUTC, syntheseProjet } from "@/lib/projetsServeur";
import { TYPES_EVENEMENT_SAISON } from "@/lib/saison";
import { acceptePassages } from "@/lib/programmes";
import { basculerEcheance, lierAuProjet, ouvrirDossierProjet, retirerVersement, supprimerEcheance, supprimerProjet, supprimerSubvention } from "../actions";
import {
  DocumentsProjet,
  FormConfirme,
  ModifierProjet,
  ModifierSubvention,
  NouveauVersement,
  NouvelleEcheance,
  NouvelleSubvention,
} from "@/components/projets/FormulairesProjet";

const dateLongue = (d: Date) => d.toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const dateCourte = (d: Date) => d.toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const iso = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : "");
const carte = "flex flex-col gap-3 rounded-lg bg-white p-4 shadow-sm";
const titreCarte = "text-sm font-semibold text-brand-slate";
const typeEvenement = (t: string) => TYPES_EVENEMENT_SAISON.find((x) => x.valeur === t)?.label ?? "Événement";
const boutonLien = "flex items-center gap-1 rounded-md border border-brand-accent px-3 py-1.5 text-sm font-medium text-brand-accent hover:bg-brand-accent/5";

export default async function ProjetPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const aujourdHui = aujourdHuiUTC();
  const [projet, factures, devisRecus, devisEmis, facturesEmises, evenements] = await Promise.all([
    db.projet.findUnique({
      where: { id },
      include: {
        documents: { orderBy: { ajouteLe: "desc" } },
        subventions: { orderBy: { creeLe: "asc" }, include: { versements: { orderBy: { date: "asc" } } } },
        echeances: { orderBy: [{ date: "asc" }, { creeLe: "asc" }] },
        evenements: { orderBy: { date: "asc" }, select: { id: true, type: true, titre: true, date: true, lieuPrecis: true, lieu: { select: { nom: true } } } },
        factures: { orderBy: { date: "desc" }, select: { id: true, date: true, fournisseur: true, objet: true, montantCentimes: true, nomFichier: true, url: true, payeeLe: true } },
        devisRecus: { orderBy: { date: "desc" }, select: { id: true, date: true, fournisseur: true, objet: true, montantCentimes: true, statut: true, url: true, factureId: true } },
        devisEmis: { orderBy: { dateDevis: "desc" }, select: { id: true, numero: true, clientNom: true, objet: true, statut: true, valableJusquAu: true, lignes: { select: { quantite: true, prixUnitaireCentimes: true } } } },
        facturesEmises: { orderBy: { dateFacture: "desc" }, select: { id: true, numero: true, clientNom: true, objet: true, payeeLe: true, echeance: true, lignes: { select: { quantite: true, prixUnitaireCentimes: true } } } },
      },
    }),
    // Ce qui peut encore être rattaché (pas déjà dans un projet).
    db.facture.findMany({ where: { projetId: null }, orderBy: { date: "desc" }, take: 150, select: { id: true, nomFichier: true } }),
    db.devisRecu.findMany({ where: { projetId: null }, orderBy: { date: "desc" }, take: 100, select: { id: true, date: true, fournisseur: true, objet: true } }),
    db.devisEmis.findMany({ where: { projetId: null }, orderBy: { dateDevis: "desc" }, take: 100, select: { id: true, numero: true, clientNom: true } }),
    db.factureEmise.findMany({ where: { projetId: null }, orderBy: { dateFacture: "desc" }, take: 100, select: { id: true, numero: true, clientNom: true } }),
    // Événements de la Saison des six derniers mois et à venir, pas encore dans un projet.
    db.evenementSaison.findMany({
      where: { projetId: null, date: { gte: new Date(aujourdHui.getTime() - 183 * 86_400_000) } },
      orderBy: { date: "asc" },
      take: 150,
      select: { id: true, type: true, titre: true, date: true },
    }),
  ]);
  if (!projet) notFound();

  const { bilan, alertes } = syntheseProjet(projet, aujourdHui);
  const ecart = (prevu: number | null, reel: number) =>
    prevu == null ? null : <span className={reel > prevu ? "text-status-occupee" : "text-slate-500"}>{reel > prevu ? "+" : ""}{euros(reel - prevu)}</span>;
  const vide = projet.documents.length === 0 && projet.subventions.length === 0;
  const detacher = (genre: string, elementId: string) => (
    <form action={lierAuProjet}>
      <input type="hidden" name="genre" value={genre} />
      <input type="hidden" name="elementId" value={elementId} />
      <input type="hidden" name="retour" value={projet.id} />
      <button type="submit" className="text-xs text-slate-400 hover:text-status-occupee">
        Détacher
      </button>
    </form>
  );

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-5">
      <Link href="/admin/projets" className="flex w-fit items-center gap-1 text-sm text-slate-500 hover:text-brand-accent">
        <IconArrowLeft size={16} aria-hidden /> Tous les projets
      </Link>

      {/* Fiche */}
      <section className={carte}>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h1 className="text-xl font-semibold text-brand-slate">{projet.titre}</h1>
            <p className="text-sm text-slate-500">
              {[
                LIBELLE_TYPE[projet.type],
                projet.debut && (projet.fin ? `du ${dateLongue(projet.debut)} au ${dateLongue(projet.fin)}` : `à partir du ${dateLongue(projet.debut)}`),
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
          </div>
          <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${COULEUR_STATUT[projet.statut]}`}>{LIBELLE_STATUT[projet.statut]}</span>
        </div>
        {(projet.partenaires || projet.contact) && (
          <dl className="grid gap-1 text-sm sm:grid-cols-[auto_1fr] sm:gap-x-4">
            {projet.partenaires && (
              <>
                <dt className="text-slate-500">Partenaires</dt>
                <dd className="text-slate-800">{projet.partenaires}</dd>
              </>
            )}
            {projet.contact && (
              <>
                <dt className="text-slate-500">Contact</dt>
                <dd className="text-slate-800">{projet.contact}</dd>
              </>
            )}
          </dl>
        )}
        {projet.notes && <p className="whitespace-pre-wrap rounded-md bg-slate-50 p-3 text-sm text-slate-700">{projet.notes}</p>}
        <div className="flex flex-wrap items-center gap-4">
          <ModifierProjet
            projet={{
              id: projet.id,
              titre: projet.titre,
              type: projet.type,
              statut: projet.statut,
              partenaires: projet.partenaires ?? "",
              contact: projet.contact ?? "",
              debut: iso(projet.debut),
              fin: iso(projet.fin),
              depensesPrevues: montantSaisi(projet.depensesPrevuesCentimes),
              recettesPrevues: montantSaisi(projet.recettesPrevuesCentimes),
              notes: projet.notes ?? "",
            }}
          />
          <form action={ouvrirDossierProjet}>
            <input type="hidden" name="id" value={projet.id} />
            <button type="submit" className="flex items-center gap-1 text-sm font-medium text-brand-accent hover:underline">
              <IconBrandGoogleDrive size={16} aria-hidden /> Dossier Drive
            </button>
          </form>
        </div>
        {alertes.map((a) => (
          <p key={a.texte} className={`flex items-center gap-1 text-sm font-medium ${a.enRetard ? "text-status-occupee" : "text-status-attente"}`}>
            <IconAlertTriangle size={16} aria-hidden /> {a.texte}
          </p>
        ))}
      </section>

      {/* Échéances */}
      <section className={carte}>
        <h2 className={titreCarte}>Échéances</h2>
        {projet.echeances.length === 0 && <p className="text-sm text-slate-500">Aucune échéance. Ajoutez les dates à ne pas manquer : envoi d&apos;une convention, réunion, répétition générale…</p>}
        <ul className="flex flex-col divide-y divide-slate-100 text-sm">
          {projet.echeances.map((e) => {
            const jours = Math.round((e.date.getTime() - aujourdHui.getTime()) / 86_400_000);
            const couleur = e.faiteLe ? "text-slate-400" : jours < 0 ? "text-status-occupee" : jours <= 15 ? "text-status-attente" : "text-slate-500";
            return (
              <li key={e.id} className="flex items-center gap-2 py-1.5">
                <form action={basculerEcheance}>
                  <input type="hidden" name="id" value={e.id} />
                  <button type="submit" aria-label={e.faiteLe ? "Marquer à faire" : "Marquer faite"} title={e.faiteLe ? "Marquer à faire" : "Marquer faite"} className="text-slate-400 hover:text-brand-accent">
                    {e.faiteLe ? <IconSquareCheck size={20} className="text-status-dispo" aria-hidden /> : <IconSquare size={20} aria-hidden />}
                  </button>
                </form>
                <span className={`min-w-0 flex-1 ${e.faiteLe ? "text-slate-400 line-through" : "text-slate-800"}`}>{e.libelle}</span>
                <span className={`text-xs tabular-nums ${couleur}`}>
                  {dateCourte(e.date)}
                  {!e.faiteLe && jours < 0 && " · en retard"}
                </span>
                <FormConfirme action={supprimerEcheance} champs={{ id: e.id }} confirmation={`Retirer l'échéance « ${e.libelle} » ?`}>
                  Retirer
                </FormConfirme>
              </li>
            );
          })}
        </ul>
        <NouvelleEcheance projetId={projet.id} />
        <p className="text-xs text-slate-400">
          Rappel par mail et notification 7 jours avant, la veille, puis tous les 3 jours en retard, tant que ce n&apos;est pas coché. Les dates des
          subventions (dépôt, bilan) sont rappelées de la même façon.
        </p>
      </section>

      {/* Bilan */}
      <section className={carte}>
        <h2 className={titreCarte}>Bilan</h2>
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-slate-500">
              <th className="font-normal" />
              <th className="text-right font-normal">Prévu</th>
              <th className="text-right font-normal">Réel</th>
              <th className="text-right font-normal">Écart</th>
            </tr>
          </thead>
          <tbody className="tabular-nums">
            <tr>
              <td className="py-1 text-slate-700">Dépenses</td>
              <td className="text-right text-slate-500">{bilan.depensesPrevues != null ? euros(bilan.depensesPrevues) : "—"}</td>
              <td className="text-right font-semibold text-slate-800">{euros(bilan.depenses + bilan.depensesEngagees)}</td>
              <td className="text-right">{ecart(bilan.depensesPrevues, bilan.depenses + bilan.depensesEngagees)}</td>
            </tr>
            <tr>
              <td className="py-1 text-slate-700">Recettes</td>
              <td className="text-right text-slate-500">{bilan.recettesPrevues != null ? euros(bilan.recettesPrevues) : "—"}</td>
              <td className="text-right font-semibold text-slate-800">{euros(bilan.recettes)}</td>
              <td className="text-right text-slate-500">{bilan.recettesPrevues != null ? euros(bilan.recettes - bilan.recettesPrevues) : ""}</td>
            </tr>
            <tr className="border-t border-slate-100">
              <td className="py-1 font-medium text-slate-700">Solde</td>
              <td />
              <td className={`text-right font-semibold ${bilan.solde < 0 ? "text-status-occupee" : "text-status-dispo"}`}>{euros(bilan.solde)}</td>
              <td />
            </tr>
          </tbody>
        </table>
        <ul className="flex flex-col gap-0.5 text-xs text-slate-500">
          <li>
            Dépenses : {euros(bilan.depenses)} facturés ({euros(bilan.depensesReglees)} réglés)
            {bilan.depensesEngagees > 0 && ` + ${euros(bilan.depensesEngagees)} de devis signés pas encore facturés`}
            {bilan.facturesSansMontant > 0 && ` · ${bilan.facturesSansMontant} facture${bilan.facturesSansMontant > 1 ? "s" : ""} sans montant`}
          </li>
          <li>
            Recettes : {euros(bilan.facture)} facturés ({euros(bilan.encaisse)} encaissés) + {euros(bilan.subventionsAccordees)} de subventions accordées (
            {euros(bilan.subventionsVersees)} versés)
          </li>
          {bilan.subventionsDemandees > 0 && <li>En attente de décision : {euros(bilan.subventionsDemandees)} de subventions demandées</li>}
        </ul>
      </section>

      {/* Subventions */}
      <section className={carte}>
        <h2 className={titreCarte}>Subventions</h2>
        {projet.subventions.length === 0 && <p className="text-sm text-slate-500">Aucune subvention demandée pour ce projet.</p>}
        <ul className="flex flex-col gap-3">
          {projet.subventions.map((s) => {
            const verse = s.versements.reduce((t, v) => t + v.montantCentimes, 0);
            const attendu = s.accordeCentimes ?? s.demandeCentimes;
            return (
              <li key={s.id} className="flex flex-col gap-2 rounded-md border border-slate-200 p-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-medium text-slate-800">{s.financeur}</p>
                    {s.dispositif && <p className="text-xs text-slate-500">{s.dispositif}</p>}
                  </div>
                  <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${COULEUR_SUBVENTION[s.statut]}`}>{LIBELLE_SUBVENTION[s.statut]}</span>
                </div>
                <ul className="grid gap-x-4 gap-y-0.5 text-xs text-slate-600 sm:grid-cols-2">
                  {s.demandeCentimes != null && <li>Demandé : {euros(s.demandeCentimes)}</li>}
                  {s.accordeCentimes != null && <li>Accordé : {euros(s.accordeCentimes)}</li>}
                  {s.dateLimite && <li>Date limite de dépôt : {dateCourte(s.dateLimite)}</li>}
                  {s.deposeeLe && <li>Déposé le {dateCourte(s.deposeeLe)}</li>}
                  {s.decideeLe && <li>Décision le {dateCourte(s.decideeLe)}</li>}
                  {s.bilanAvant && <li>Bilan à rendre avant le {dateCourte(s.bilanAvant)}</li>}
                  {s.bilanRenduLe && <li>Bilan rendu le {dateCourte(s.bilanRenduLe)}</li>}
                </ul>
                {s.statut === "ACCORDEE" && (
                  <div className="flex flex-col gap-1 rounded-md bg-slate-50 p-2 text-xs">
                    <p className="font-medium text-slate-700">
                      Versé : {euros(verse)}
                      {attendu != null && verse < attendu && <span className="text-status-attente"> · reste {euros(attendu - verse)} à recevoir</span>}
                      {attendu != null && verse >= attendu && verse > 0 && <span className="text-status-dispo"> · tout est versé</span>}
                    </p>
                    {s.versements.map((v) => (
                      <div key={v.id} className="flex items-center justify-between gap-2 text-slate-600">
                        <span>
                          {dateCourte(v.date)} · {euros(v.montantCentimes)}
                          {v.libelle && ` · ${v.libelle}`}
                        </span>
                        <FormConfirme action={retirerVersement} champs={{ id: v.id }} confirmation="Retirer ce versement ?">
                          Retirer
                        </FormConfirme>
                      </div>
                    ))}
                    <NouveauVersement subventionId={s.id} aujourdHui={iso(aujourdHui)} />
                  </div>
                )}
                {s.notes && <p className="whitespace-pre-wrap text-xs text-slate-500">{s.notes}</p>}
                <div className="flex items-center gap-4">
                  <ModifierSubvention
                    projetId={projet.id}
                    subvention={{
                      id: s.id,
                      financeur: s.financeur,
                      dispositif: s.dispositif ?? "",
                      statut: s.statut,
                      dateLimite: iso(s.dateLimite),
                      deposeeLe: iso(s.deposeeLe),
                      demande: montantSaisi(s.demandeCentimes),
                      decideeLe: iso(s.decideeLe),
                      accorde: montantSaisi(s.accordeCentimes),
                      bilanAvant: iso(s.bilanAvant),
                      bilanRenduLe: iso(s.bilanRenduLe),
                      notes: s.notes ?? "",
                    }}
                  />
                  <FormConfirme action={supprimerSubvention} champs={{ id: s.id }} confirmation={`Supprimer la subvention ${s.financeur} et ses versements ?`}>
                    Supprimer
                  </FormConfirme>
                </div>
              </li>
            );
          })}
        </ul>
        <NouvelleSubvention projetId={projet.id} />
        <p className="text-xs text-slate-400">Le dossier de demande, la notification et le bilan se rangent dans les documents ci-dessous.</p>
      </section>

      {/* Documents */}
      <section className={carte}>
        <h2 className={titreCarte}>Documents</h2>
        <DocumentsProjet
          projetId={projet.id}
          documents={projet.documents.map((d) => ({ id: d.id, libelle: d.libelle, nomFichier: d.nomFichier, url: d.url, ajouteLe: dateCourte(d.ajouteLe) }))}
        />
      </section>

      {/* Événements de la Saison */}
      <section className={carte}>
        <h2 className={titreCarte}>Événements de la Saison</h2>
        {projet.evenements.length === 0 && <p className="text-sm text-slate-500">Aucun concert ni événement rattaché.</p>}
        <ul className="flex flex-col divide-y divide-slate-100 text-sm">
          {projet.evenements.map((ev) => (
            <li key={ev.id} className="flex flex-wrap items-center justify-between gap-2 py-1.5">
              <Link href={acceptePassages(ev.type) ? `/saison/${ev.id}` : "/saison"} className="min-w-0 text-slate-700 hover:text-brand-accent">
                {dateCourte(ev.date)} · {typeEvenement(ev.type)} · {ev.titre}
                {(ev.lieuPrecis || ev.lieu) && <span className="text-xs text-slate-400"> · {[ev.lieuPrecis, ev.lieu?.nom].filter(Boolean).join(", ")}</span>}
              </Link>
              {detacher("evenement", ev.id)}
            </li>
          ))}
        </ul>
        {evenements.length > 0 && (
          <form action={lierAuProjet} className="flex flex-wrap items-center gap-2">
            <input type="hidden" name="projetId" value={projet.id} />
            <select name="element" required defaultValue="" aria-label="Événement à rattacher" className="min-w-0 max-w-full flex-1 rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm">
              <option value="" disabled>
                Rattacher un événement de la Saison…
              </option>
              {evenements.map((ev) => (
                <option key={ev.id} value={`evenement:${ev.id}`}>
                  {dateCourte(ev.date)} · {typeEvenement(ev.type)} · {ev.titre}
                </option>
              ))}
            </select>
            <button type="submit" className="rounded-md border border-brand-accent px-3 py-1.5 text-sm font-medium text-brand-accent hover:bg-brand-accent/5">
              Rattacher
            </button>
          </form>
        )}
        <p className="text-xs text-slate-400">
          Un nouveau concert se crée dans la <Link href="/saison" className="underline">Saison</Link> ; rattachez-le ensuite ici.
        </p>
      </section>

      {/* Devis et factures */}
      <section className={carte}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className={titreCarte}>Devis et factures</h2>
          <div className="flex flex-wrap gap-2">
            <Link href={`/admin/devis/nouveau?projet=${projet.id}`} className={boutonLien}>
              <IconPlus size={15} aria-hidden /> Nouveau devis
            </Link>
            <Link href={`/admin/devis/factures/nouvelle?projet=${projet.id}`} className={boutonLien}>
              <IconPlus size={15} aria-hidden /> Nouvelle facture
            </Link>
          </div>
        </div>
        <div className="flex flex-col gap-1">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-400">Dépenses</h3>
          {projet.factures.length + projet.devisRecus.length === 0 && <p className="text-sm text-slate-500">Aucune facture ni devis de fournisseur.</p>}
          <ul className="flex flex-col divide-y divide-slate-100 text-sm">
            {projet.devisRecus.map((d) => (
              <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 py-1.5">
                <a href={d.url} target="_blank" rel="noopener" className="flex min-w-0 items-center gap-1 text-slate-700 hover:text-brand-accent">
                  Devis {d.fournisseur}
                  {d.objet && <span className="truncate text-xs text-slate-400">· {d.objet}</span>}
                  <IconExternalLink size={13} aria-hidden />
                </a>
                <span className="flex items-center gap-3 text-xs">
                  <span className="text-slate-500">{d.statut === "SIGNE" ? (d.factureId ? "signé, facturé" : "signé") : d.statut === "ABANDONNE" ? "abandonné" : "en attente"}</span>
                  {d.montantCentimes != null && <span className="font-semibold tabular-nums text-slate-700">{euros(d.montantCentimes)}</span>}
                  {detacher("devisRecu", d.id)}
                </span>
              </li>
            ))}
            {projet.factures.map((f) => (
              <li key={f.id} className="flex flex-wrap items-center justify-between gap-2 py-1.5">
                <a href={f.url} target="_blank" rel="noopener" className="flex min-w-0 items-center gap-1 text-slate-700 hover:text-brand-accent">
                  Facture {f.fournisseur} · {dateCourte(f.date)}
                  <IconExternalLink size={13} aria-hidden />
                </a>
                <span className="flex items-center gap-3 text-xs">
                  <span className={f.payeeLe ? "text-status-dispo" : "text-status-attente"}>{f.payeeLe ? "réglée" : "à régler"}</span>
                  <span className="font-semibold tabular-nums text-slate-700">{f.montantCentimes != null ? euros(f.montantCentimes) : "montant ?"}</span>
                  {detacher("facture", f.id)}
                </span>
              </li>
            ))}
          </ul>
        </div>
        <div className="flex flex-col gap-1">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-400">Recettes</h3>
          {projet.devisEmis.length + projet.facturesEmises.length === 0 && <p className="text-sm text-slate-500">Aucun devis ni facture de l&apos;école.</p>}
          <ul className="flex flex-col divide-y divide-slate-100 text-sm">
            {projet.devisEmis.map((d) => {
              const etat = etatDevis(d.statut, d.valableJusquAu, aujourdHui);
              return (
                <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 py-1.5">
                  <Link href={`/admin/devis/${d.id}`} className="min-w-0 text-slate-700 hover:text-brand-accent">
                    Devis {d.numero} · {d.clientNom}
                  </Link>
                  <span className="flex items-center gap-3 text-xs">
                    <span className="text-slate-500">{LIBELLE_ETAT[etat].toLowerCase()}</span>
                    <span className="font-semibold tabular-nums text-slate-700">{euros(totalDocument(d.lignes))}</span>
                    {detacher("devisEmis", d.id)}
                  </span>
                </li>
              );
            })}
            {projet.facturesEmises.map((f) => (
              <li key={f.id} className="flex flex-wrap items-center justify-between gap-2 py-1.5">
                <Link href={`/admin/devis/factures/${f.id}`} className="min-w-0 text-slate-700 hover:text-brand-accent">
                  Facture {f.numero} · {f.clientNom}
                </Link>
                <span className="flex items-center gap-3 text-xs">
                  <span className={f.payeeLe ? "text-status-dispo" : f.echeance < aujourdHui ? "text-status-occupee" : "text-status-attente"}>
                    {f.payeeLe ? "encaissée" : f.echeance < aujourdHui ? "en retard" : "à encaisser"}
                  </span>
                  <span className="font-semibold tabular-nums text-slate-700">{euros(totalDocument(f.lignes))}</span>
                  {detacher("factureEmise", f.id)}
                </span>
              </li>
            ))}
          </ul>
        </div>
        <form action={lierAuProjet} className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
          <input type="hidden" name="projetId" value={projet.id} />
          <select name="element" required defaultValue="" aria-label="Devis ou facture à rattacher" className="min-w-0 max-w-full flex-1 rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm">
            <option value="" disabled>
              Rattacher un devis ou une facture déjà dans l&apos;appli…
            </option>
            {factures.length > 0 && (
              <optgroup label="Factures d'achat">
                {factures.map((f) => (
                  <option key={f.id} value={`facture:${f.id}`}>
                    {f.nomFichier}
                  </option>
                ))}
              </optgroup>
            )}
            {devisRecus.length > 0 && (
              <optgroup label="Devis de fournisseurs">
                {devisRecus.map((d) => (
                  <option key={d.id} value={`devisRecu:${d.id}`}>
                    {d.fournisseur} · {dateCourte(d.date)}
                    {d.objet ? ` · ${d.objet}` : ""}
                  </option>
                ))}
              </optgroup>
            )}
            {devisEmis.length > 0 && (
              <optgroup label="Devis de l'école">
                {devisEmis.map((d) => (
                  <option key={d.id} value={`devisEmis:${d.id}`}>
                    {d.numero} · {d.clientNom}
                  </option>
                ))}
              </optgroup>
            )}
            {facturesEmises.length > 0 && (
              <optgroup label="Factures de l'école">
                {facturesEmises.map((f) => (
                  <option key={f.id} value={`factureEmise:${f.id}`}>
                    {f.numero} · {f.clientNom}
                  </option>
                ))}
              </optgroup>
            )}
          </select>
          <button type="submit" className="rounded-md border border-brand-accent px-3 py-1.5 text-sm font-medium text-brand-accent hover:bg-brand-accent/5">
            Rattacher
          </button>
        </form>
        <p className="text-xs text-slate-400">
          « Nouveau devis » et « Nouvelle facture » (de l&apos;école) sont rattachés d&apos;office, comme la facture tirée d&apos;un devis du projet. Une
          facture ou un devis de fournisseur s&apos;archive dans <Link href="/admin/achats" className="underline">Achats</Link> ou{" "}
          <Link href="/admin/devis/recus" className="underline">Devis reçus</Link>, puis se rattache ici.
        </p>
      </section>

      <div className="flex justify-end">
        {vide ? (
          <FormConfirme
            action={supprimerProjet}
            champs={{ id: projet.id }}
            confirmation={`Supprimer le projet « ${projet.titre} » ? Les devis et factures rattachés restent dans Achats et Facturation.`}
            className="text-sm text-slate-400 hover:text-status-occupee"
          >
            Supprimer le projet
          </FormConfirme>
        ) : (
          <p className="text-xs text-slate-400">Un projet qui ne se fera pas : passez-le en « Abandonné » (Modifier la fiche).</p>
        )}
      </div>
    </div>
  );
}
