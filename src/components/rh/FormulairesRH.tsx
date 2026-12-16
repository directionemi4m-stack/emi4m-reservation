"use client";

import { useState } from "react";
import { ChoixScan } from "@/components/achats/ChoixScan";
import { champClass, FormSante, libelleClass } from "@/components/sante/FormSante";
import { ajouterEntretien, creerAttestation, enregistrerAbsence, enregistrerDepart, envoyerAttestation, envoyerAuCabinet } from "@/app/(app)/admin/rh/actions";
import {
  dernierJourPropose,
  LIBELLE_MOTIF_DEPART,
  LIBELLE_NOTIFICATION,
  LIBELLE_TYPE_ABSENCE,
  LIBELLE_TYPE_ENTRETIEN,
  MOTIFS_DEPART,
  preavisPropose,
  ruptureConventionnelleAuPlusTot,
  TYPES_ABSENCE,
  type CategoriePreavis,
  type MotifDepart,
  type TypeAbsence,
} from "@/lib/rh";

const jourLong = (d: Date) => d.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const lire = (t: string) => (/^\d{4}-\d{2}-\d{2}$/.test(t) ? new Date(`${t}T00:00:00.000Z`) : null);

export interface AbsenceFormulaire {
  id: string;
  type: TypeAbsence;
  debut: string;
  fin: string;
  prolongation: boolean;
  commentaire: string;
  aPdf: boolean;
}

// Arrêt de travail ou absence, saisi par la direction (ou corrigé).
export function FormAbsence({ salarieId, absence }: { salarieId: string; absence?: AbsenceFormulaire }) {
  return (
    <FormSante action={enregistrerAbsence} libelle={absence ? "Enregistrer" : "Ajouter l'absence"} vider={!absence} className="grid gap-3 sm:grid-cols-2">
      <input type="hidden" name="salarieId" value={salarieId} />
      {absence && <input type="hidden" name="id" value={absence.id} />}
      <label className={`${libelleClass} sm:col-span-2`}>
        Type
        <select name="type" defaultValue={absence?.type ?? "MALADIE"} className={champClass}>
          {TYPES_ABSENCE.map((t) => (
            <option key={t} value={t}>
              {LIBELLE_TYPE_ABSENCE[t]}
            </option>
          ))}
        </select>
      </label>
      <label className={libelleClass}>
        Premier jour
        <input type="date" name="debut" required defaultValue={absence?.debut} className={champClass} />
      </label>
      <label className={libelleClass}>
        Dernier jour (inclus)
        <input type="date" name="fin" required defaultValue={absence?.fin} className={champClass} />
      </label>
      <label className="flex items-center gap-2 text-sm text-slate-700 sm:col-span-2">
        <input type="checkbox" name="prolongation" defaultChecked={absence?.prolongation} className="accent-brand-accent" />
        C&apos;est une prolongation
      </label>
      <label className={`${libelleClass} sm:col-span-2`}>
        Commentaire (facultatif, jamais de motif médical)
        <input name="commentaire" defaultValue={absence?.commentaire} className={champClass} />
      </label>
      <div className="sm:col-span-2">
        <ChoixScan libelle={absence?.aPdf ? "Remplacer l'arrêt (PDF ou photos)" : "Arrêt de travail ou justificatif (PDF ou photos, facultatif)"} />
      </div>
    </FormSante>
  );
}

// Départ : motif, date, préavis proposé (à vérifier) et dernier jour.
export function FormDepart({
  salarieId,
  categorie,
  embaucheLe,
  depart,
}: {
  salarieId: string;
  categorie: CategoriePreavis;
  embaucheLe: string | null;
  depart?: { motif: MotifDepart; notifieLe: string; dernierJour: string; preavisMois: number | null; preavisDispense: boolean; notes: string; aPdf: boolean };
}) {
  const [motif, setMotif] = useState<MotifDepart>(depart?.motif ?? "DEMISSION");
  const [notifieLe, setNotifieLe] = useState(depart?.notifieLe ?? "");
  const [preavis, setPreavis] = useState(depart?.preavisMois != null && !depart.preavisDispense ? String(depart.preavisMois) : "");
  const [dispense, setDispense] = useState(depart?.preavisDispense ?? false);
  const date = lire(notifieLe);
  const propose = date ? preavisPropose(motif, categorie, embaucheLe ? lire(embaucheLe) : null, date) : null;
  const mois = dispense ? 0 : preavis !== "" ? Number(preavis) : propose;
  const fin = date && mois !== null && Number.isInteger(mois) ? dernierJourPropose(date, mois) : null;

  return (
    <FormSante action={enregistrerDepart} libelle="Enregistrer le départ" className="grid gap-3 sm:grid-cols-2">
      <input type="hidden" name="salarieId" value={salarieId} />
      <label className={libelleClass}>
        Motif
        <select name="motif" value={motif} onChange={(e) => setMotif(e.target.value as MotifDepart)} className={champClass}>
          {MOTIFS_DEPART.map((m) => (
            <option key={m} value={m}>
              {LIBELLE_MOTIF_DEPART[m]}
            </option>
          ))}
        </select>
      </label>
      <label className={libelleClass}>
        {LIBELLE_NOTIFICATION[motif]}
        <input type="date" name="notifieLe" required value={notifieLe} onChange={(e) => setNotifieLe(e.target.value)} className={champClass} />
      </label>
      {motif !== "RUPTURE_CONVENTIONNELLE" && motif !== "FIN_CDD" && (
        <>
          <label className={libelleClass}>
            Préavis (en mois)
            <input
              name="preavisMois"
              inputMode="numeric"
              value={preavis}
              onChange={(e) => setPreavis(e.target.value.replace(/\D/g, "").slice(0, 1))}
              disabled={dispense}
              placeholder={propose !== null ? `${propose} (proposé)` : "—"}
              className={champClass}
            />
          </label>
          <label className="flex items-end gap-2 pb-2 text-sm text-slate-700">
            <input type="checkbox" name="preavisDispense" checked={dispense} onChange={(e) => setDispense(e.target.checked)} className="accent-brand-accent" />
            Dispense de préavis
          </label>
        </>
      )}
      <p className="text-xs text-slate-500 sm:col-span-2">
        {motif === "DEMISSION" && "Convention ÉCLAT : 1 mois (employés), 2 mois (professeurs, animateurs techniciens, techniciens et agents de maîtrise), 3 mois (cadres), à compter de la première présentation de la lettre. "}
        {motif === "RUPTURE_CONVENTIONNELLE" && date && `15 jours de rétractation puis 15 jours ouvrables d'homologation : fin du contrat au plus tôt le ${jourLong(ruptureConventionnelleAuPlusTot(date))} (jours fériés non comptés). `}
        {motif === "FIN_CDD" && "Le dernier jour est le terme prévu au contrat. "}
        {fin && !(motif === "RUPTURE_CONVENTIONNELLE" || motif === "FIN_CDD") && `Dernier jour calculé : ${jourLong(fin)}. `}
        Vérifiez avec le contrat et le cabinet en cas de doute.
      </p>
      <label className={libelleClass}>
        Dernier jour {motif === "RUPTURE_CONVENTIONNELLE" || motif === "FIN_CDD" ? "" : "(laisser vide pour le calcul)"}
        <input type="date" name="dernierJour" defaultValue={depart?.dernierJour} required={motif === "RUPTURE_CONVENTIONNELLE" || motif === "FIN_CDD" || motif === "AUTRE" || motif === "FIN_PERIODE_ESSAI"} className={champClass} />
      </label>
      <label className={libelleClass}>
        Notes (facultatif)
        <input name="notes" defaultValue={depart?.notes} className={champClass} />
      </label>
      <div className="sm:col-span-2">
        <ChoixScan libelle={depart?.aPdf ? "Remplacer la lettre (PDF ou photos)" : "Lettre de démission, convention… (PDF ou photos, facultatif)"} />
      </div>
    </FormSante>
  );
}

export function FormEntretien({ salarieId }: { salarieId: string }) {
  return (
    <FormSante action={ajouterEntretien} libelle="Ajouter l'entretien" vider className="grid gap-3 sm:grid-cols-2">
      <input type="hidden" name="salarieId" value={salarieId} />
      <label className={libelleClass}>
        Type
        <select name="type" defaultValue="PARCOURS" className={champClass}>
          <option value="PARCOURS">{LIBELLE_TYPE_ENTRETIEN.PARCOURS}</option>
          <option value="BILAN">{LIBELLE_TYPE_ENTRETIEN.BILAN}</option>
        </select>
      </label>
      <label className={libelleClass}>
        Date
        <input type="date" name="date" required className={champClass} />
      </label>
      <label className={`${libelleClass} sm:col-span-2`}>
        Commentaire (facultatif)
        <input name="commentaire" className={champClass} />
      </label>
      <div className="sm:col-span-2">
        <ChoixScan libelle="Compte rendu signé (PDF ou photos, facultatif)" />
      </div>
    </FormSante>
  );
}

// Attestation de travail : l'appli l'écrit, la signe avec la signature de la direction et la
// range dans le Drive. Les champs sont pré-remplis avec la fiche du salarié.
export function FormAttestation({ salarieId, fonction, enPoste, debut, fin, aujourdHui }: { salarieId: string; fonction: string; enPoste: boolean; debut: string; fin: string; aujourdHui: string }) {
  const [encore, setEncore] = useState(enPoste);
  return (
    <FormSante action={creerAttestation} libelle="Créer l'attestation" vider className="grid gap-3 sm:grid-cols-2">
      <input type="hidden" name="salarieId" value={salarieId} />
      <label className={`${libelleClass} sm:col-span-2`}>
        Fonction, telle qu&apos;elle apparaîtra
        <input name="fonction" required defaultValue={fonction} placeholder="professeure de violoncelle" className={champClass} />
      </label>
      <label className={libelleClass}>
        Situation
        <select name="enPoste" defaultValue={enPoste ? "oui" : "non"} onChange={(e) => setEncore(e.target.value === "oui")} className={champClass}>
          <option value="oui">Exerce aujourd&apos;hui</option>
          <option value="non">A exercé (ancien salarié)</option>
        </select>
      </label>
      <label className={libelleClass}>
        Date de l&apos;attestation
        <input type="date" name="emiseLe" defaultValue={aujourdHui} className={champClass} />
      </label>
      <label className={libelleClass}>
        Depuis le (facultatif)
        <input type="date" name="debut" defaultValue={debut} className={champClass} />
      </label>
      <label className={libelleClass}>
        {encore ? "Jusqu'au (laisser vide)" : "Dernier jour travaillé"}
        <input type="date" name="fin" defaultValue={fin} required={!encore} className={champClass} />
      </label>
      <label className={`${libelleClass} sm:col-span-2`}>
        Phrase à ajouter (facultatif)
        <input name="precisions" maxLength={600} placeholder="Elle y est employée en contrat à durée indéterminée intermittent." className={champClass} />
      </label>
      <p className="text-xs text-slate-500 sm:col-span-2">
        La signature enregistrée de la direction est apposée d&apos;office, et l&apos;attestation est rangée dans le Drive (Dossiers du personnel).
      </p>
    </FormSante>
  );
}

// Envoi de l'attestation au salarié ou à l'ancien salarié, en pièce jointe.
export function FormEnvoiAttestation({ id, email, prenom }: { id: string; email: string; prenom: string }) {
  return (
    <FormSante action={envoyerAttestation} libelle="Envoyer par mail" enCours="Envoi…" className="flex flex-col gap-3">
      <input type="hidden" name="id" value={id} />
      <label className={libelleClass}>
        À
        <input name="email" type="email" required defaultValue={email} placeholder="adresse du salarié" className={champClass} />
      </label>
      <label className={libelleClass}>
        Message
        <textarea
          name="message"
          rows={4}
          defaultValue={`Vous trouverez ci-joint l'attestation de travail que vous avez demandée.\n\nN'hésitez pas à me dire s'il y manque une précision.`}
          className={champClass}
        />
      </label>
      <p className="text-xs text-slate-500">
        Le mail part à {prenom} avec le PDF en pièce jointe, copie à la boîte de la direction.
      </p>
    </FormSante>
  );
}

// Mail au cabinet de paie, prêt à partir : la direction le relit, le corrige et l'envoie.
export function FormMailCabinet({ genre, id, a, sujet, message, piece }: { genre: "absence" | "depart"; id: string; a: string; sujet: string; message: string; piece: string | null }) {
  return (
    <FormSante action={envoyerAuCabinet} libelle="Envoyer au cabinet" enCours="Envoi…" className="flex flex-col gap-3">
      <input type="hidden" name="genre" value={genre} />
      <input type="hidden" name="id" value={id} />
      <label className={libelleClass}>
        À
        <input name="a" type="email" required defaultValue={a} placeholder="adresse du cabinet de paie" className={champClass} />
      </label>
      <label className={libelleClass}>
        Objet
        <input name="sujet" required defaultValue={sujet} className={champClass} />
      </label>
      <label className={libelleClass}>
        Message
        <textarea name="message" required rows={16} defaultValue={message} className={`${champClass} font-mono text-[13px] leading-relaxed`} />
      </label>
      {piece && (
        <label className="flex items-center gap-2 text-sm text-slate-700">
          <input type="checkbox" name="joindre" defaultChecked className="accent-brand-accent" />
          Joindre « {piece} »
        </label>
      )}
      <p className="text-xs text-slate-500">Copie à la boîte de la direction ; le cabinet répondra à la direction.</p>
    </FormSante>
  );
}
