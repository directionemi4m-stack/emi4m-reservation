"use client";

import { useState } from "react";
import { useSoumission, type EtatSoumission } from "@/lib/useSoumission";
import { ChoixScan } from "@/components/achats/ChoixScan";
import { PadSignature } from "@/components/bulletins/PadSignature";
import { ajouterDossier, demanderVolet2Salarie, modifierDossier, relancer, signerCoteEmployeur } from "@/app/(app)/admin/mutuelle/actions";
import { LIBELLE_CHOIX, MOTIFS_DISPENSE, type Choix, type Motif } from "@/lib/mutuelle";

const champ = "rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm text-slate-800";
const boutonPrincipal = "rounded-md bg-brand-accent px-3 py-1.5 text-sm font-semibold text-white hover:bg-brand-accent/90 disabled:opacity-60";

function Message({ etat }: { etat: EtatSoumission }) {
  if (!etat.message) return null;
  return <p className={`text-xs ${etat.succes ? "text-status-dispo" : "text-status-occupee"}`}>{etat.message}</p>;
}

// Réglages d'un dossier salarié par la direction : choix, motif, note, envoi à APICIL.
export function FormDossier(props: {
  id: string;
  choix: Choix;
  motif: Motif | null;
  situation: string | null;
  envoyeApicilLe: string | null; // AAAA-MM-JJ
  signe: boolean;
}) {
  const [etat, soumettre, enCours] = useSoumission(modifierDossier, { succes: true });
  const [choix, setChoix] = useState<Choix>(props.choix);
  return (
    <form onSubmit={soumettre} className="flex flex-col gap-2">
      <input type="hidden" name="id" value={props.id} />
      <div className="flex flex-wrap gap-2">
        <label className="flex flex-col gap-0.5 text-xs text-slate-500">
          Choix
          <select name="choix" value={choix} onChange={(e) => setChoix(e.target.value as Choix)} disabled={props.signe} className={champ}>
            {(Object.keys(LIBELLE_CHOIX) as Choix[]).map((c) => (
              <option key={c} value={c}>
                {LIBELLE_CHOIX[c]}
              </option>
            ))}
          </select>
          {props.signe && <input type="hidden" name="choix" value={choix} />}
        </label>
        {choix === "DISPENSE" && (
          <label className="flex min-w-0 flex-1 flex-col gap-0.5 text-xs text-slate-500">
            Motif
            <select name="motif" defaultValue={props.motif ?? ""} disabled={props.signe} className={champ}>
              <option value="">À préciser</option>
              {MOTIFS_DISPENSE.map((m) => (
                <option key={m.motif} value={m.motif}>
                  {m.court}
                </option>
              ))}
            </select>
          </label>
        )}
        {choix !== "DISPENSE" && (
          <label className="flex flex-col gap-0.5 text-xs text-slate-500">
            Envoyé à APICIL le
            <input type="date" name="envoyeApicilLe" defaultValue={props.envoyeApicilLe ?? ""} className={champ} />
          </label>
        )}
      </div>
      <label className="flex flex-col gap-0.5 text-xs text-slate-500">
        Suivi (visible de la direction seulement)
        <textarea name="situation" rows={2} defaultValue={props.situation ?? ""} className={champ} />
      </label>
      <div className="flex items-center gap-3">
        <button type="submit" aria-busy={enCours} disabled={enCours} className="w-fit rounded-md border border-slate-300 px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60">
          {enCours ? "…" : "Enregistrer"}
        </button>
        <Message etat={etat} />
      </div>
    </form>
  );
}

// Suivi d'un retraité (loi Évin) : date de départ, date d'information, note.
export function FormRetraite(props: { id: string; situation: string | null; departRetraiteLe: string | null; informeLe: string | null }) {
  const [etat, soumettre, enCours] = useSoumission(modifierDossier, { succes: true });
  return (
    <form onSubmit={soumettre} className="flex flex-col gap-2">
      <input type="hidden" name="id" value={props.id} />
      <div className="flex flex-wrap gap-2">
        <label className="flex flex-col gap-0.5 text-xs text-slate-500">
          Départ en retraite
          <input type="date" name="departRetraiteLe" defaultValue={props.departRetraiteLe ?? ""} className={champ} />
        </label>
        <label className="flex flex-col gap-0.5 text-xs text-slate-500">
          Informé(e) le
          <input type="date" name="informeLe" defaultValue={props.informeLe ?? ""} className={champ} />
        </label>
      </div>
      <label className="flex flex-col gap-0.5 text-xs text-slate-500">
        Suivi
        <textarea name="situation" rows={2} defaultValue={props.situation ?? ""} className={champ} />
      </label>
      <div className="flex items-center gap-3">
        <button type="submit" aria-busy={enCours} disabled={enCours} className="w-fit rounded-md border border-slate-300 px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60">
          {enCours ? "…" : "Enregistrer"}
        </button>
        <Message etat={etat} />
      </div>
    </form>
  );
}

export function BoutonRelance({ id, desactive }: { id: string; desactive?: boolean }) {
  const [etat, soumettre, enCours] = useSoumission(relancer, { succes: true });
  return (
    <form onSubmit={soumettre} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="id" value={id} />
      <button type="submit" aria-busy={enCours} disabled={enCours || desactive} className="rounded-md border border-brand-accent/50 px-2.5 py-1 text-xs font-medium text-brand-accent hover:bg-brand-accent/5 disabled:opacity-50">
        {enCours ? "Envoi…" : "Relancer par mail"}
      </button>
      <Message etat={etat} />
    </form>
  );
}

// Demande au salarié de compléter et signer le volet 2 (conjoint, enfants, options).
export function BoutonVolet2({ id, desactive }: { id: string; desactive?: boolean }) {
  const [etat, soumettre, enCours] = useSoumission(demanderVolet2Salarie, { succes: true });
  return (
    <form onSubmit={soumettre} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="id" value={id} />
      <button type="submit" aria-busy={enCours} disabled={enCours || desactive} className="rounded-md border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50">
        {enCours ? "Envoi…" : "Demander le volet 2 (conjoint, enfants, options)"}
      </button>
      <Message etat={etat} />
    </form>
  );
}

// Envoi d'un fichier (PDF ou photos passées au scanner) avec des champs cachés.
export function EnvoiFichier({
  action,
  caches,
  libelle,
  bouton = "Envoyer",
}: {
  action: (e: EtatSoumission, fd: FormData) => Promise<EtatSoumission>;
  caches: Record<string, string>;
  libelle: string;
  bouton?: string;
}) {
  const [etat, soumettre, enCours] = useSoumission(action, { succes: true });
  return (
    <form onSubmit={soumettre} className="flex flex-col gap-2">
      {Object.entries(caches).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      <ChoixScan libelle={libelle} />
      <div className="flex items-center gap-3">
        <button type="submit" aria-busy={enCours} disabled={enCours} className={boutonPrincipal}>
          {enCours ? "Envoi…" : bouton}
        </button>
        <Message etat={etat} />
      </div>
    </form>
  );
}

// Signature de l'employeur sur plusieurs bulletins à la fois.
export function SignatureEmployeur({ bulletins, signataire }: { bulletins: { id: string; nom: string; lien: string }[]; signataire: string }) {
  const [etat, soumettre, enCours] = useSoumission(signerCoteEmployeur, { succes: true });
  if (bulletins.length === 0) return <p className="text-sm text-slate-500">Aucun bulletin n&apos;attend la signature de l&apos;employeur.</p>;
  return (
    <form onSubmit={soumettre} className="flex flex-col gap-3">
      <fieldset className="flex flex-col gap-1">
        <legend className="mb-1 text-xs font-medium text-slate-600">Bulletins à signer (relisez-les avant)</legend>
        {bulletins.map((b) => (
          <label key={b.id} className="flex items-center gap-2 text-sm text-slate-700">
            <input type="checkbox" name="ids" value={b.id} defaultChecked className="h-4 w-4 accent-brand-accent" />
            {b.nom}
            <a href={b.lien} target="_blank" rel="noopener" className="text-xs text-brand-accent underline">
              relire
            </a>
          </label>
        ))}
      </fieldset>
      <label className="flex flex-col gap-0.5 text-xs text-slate-500">
        Signataire (nom, qualité), imprimé sous la signature
        <input name="signataire" defaultValue={signataire} maxLength={120} className={champ} />
      </label>
      <label className="flex items-start gap-2 text-sm text-slate-800">
        <input type="checkbox" name="lu" className="mt-0.5 h-5 w-5 shrink-0 accent-brand-accent" />
        <span>
          <strong>Lu et approuvé.</strong> Nous certifions exactes les informations portées sur ces bulletins.
        </span>
      </label>
      <PadSignature nom="signature" />
      <div className="flex items-center gap-3">
        <button type="submit" aria-busy={enCours} disabled={enCours} className={boutonPrincipal}>
          {enCours ? "Signature…" : "Signer côté employeur"}
        </button>
        <Message etat={etat} />
      </div>
    </form>
  );
}

export function AjoutDossier({ salaries }: { salaries: { id: string; nom: string }[] }) {
  const [etat, soumettre, enCours] = useSoumission(ajouterDossier, { succes: true });
  const [retraite, setRetraite] = useState(salaries.length === 0);
  return (
    <form onSubmit={soumettre} className="flex flex-wrap items-end gap-2">
      <label className="flex flex-col gap-0.5 text-xs text-slate-500">
        Ajouter
        <select value={retraite ? "R" : "S"} onChange={(e) => setRetraite(e.target.value === "R")} className={champ}>
          {salaries.length > 0 && <option value="S">un salarié</option>}
          <option value="R">un retraité (loi Évin)</option>
        </select>
      </label>
      {retraite ? (
        <>
          <input name="prenom" placeholder="Prénom" className={champ} />
          <input name="nom" placeholder="Nom" className={champ} />
        </>
      ) : (
        <select name="userId" className={champ}>
          {salaries.map((s) => (
            <option key={s.id} value={s.id}>
              {s.nom}
            </option>
          ))}
        </select>
      )}
      <button type="submit" disabled={enCours} className={boutonPrincipal}>
        Ajouter
      </button>
      <Message etat={etat} />
    </form>
  );
}
