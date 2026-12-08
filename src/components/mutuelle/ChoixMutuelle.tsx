"use client";

import { useState } from "react";
import { useSoumission } from "@/lib/useSoumission";
import { choisirMutuelle, type EtatAction } from "@/app/(app)/mutuelle/actions";
import { MOTIFS_DISPENSE, type Choix, type Motif } from "@/lib/mutuelle";

// Affiliation (cas général) ou dispense, avec le motif : modifiable tant que rien n'est signé.
export function ChoixMutuelle({ choix, motif }: { choix: Choix; motif: Motif | null }) {
  const [etat, soumettre, enCours] = useSoumission(choisirMutuelle, { succes: true } as EtatAction);
  const [valeur, setValeur] = useState<Choix>(choix);
  const carte = (actif: boolean) =>
    `flex cursor-pointer items-start gap-3 rounded-lg border-2 p-3 text-sm ${actif ? "border-brand-accent bg-brand-accent/5" : "border-slate-200 bg-white"}`;

  return (
    <form onSubmit={soumettre} className="flex flex-col gap-3">
      <label className={carte(valeur === "AFFILIATION")}>
        <input type="radio" name="choix" value="AFFILIATION" checked={valeur === "AFFILIATION"} onChange={() => setValeur("AFFILIATION")} className="mt-1 h-4 w-4 accent-brand-accent" />
        <span>
          <span className="block font-semibold text-brand-slate">Je m&apos;affilie à la mutuelle de l&apos;école</span>
          <span className="text-slate-600">C&apos;est le cas général : l&apos;employeur paie au moins la moitié de la cotisation de base.</span>
        </span>
      </label>
      <label className={carte(valeur === "DISPENSE")}>
        <input type="radio" name="choix" value="DISPENSE" checked={valeur === "DISPENSE"} onChange={() => setValeur("DISPENSE")} className="mt-1 h-4 w-4 accent-brand-accent" />
        <span>
          <span className="block font-semibold text-brand-slate">Je demande une dispense</span>
          <span className="text-slate-600">Seulement dans l&apos;un des cas prévus par la loi, avec un justificatif.</span>
        </span>
      </label>

      {valeur === "DISPENSE" && (
        <fieldset className="flex flex-col gap-2 rounded-lg bg-slate-50 p-3">
          <legend className="px-1 text-sm font-medium text-slate-700">Votre situation</legend>
          {MOTIFS_DISPENSE.map((m) => (
            <label key={m.motif} className="flex items-start gap-2 text-sm text-slate-700">
              <input type="radio" name="motif" value={m.motif} defaultChecked={m.motif === motif} className="mt-1 h-4 w-4 shrink-0 accent-brand-accent" />
              <span>{m.texte}</span>
            </label>
          ))}
        </fieldset>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" aria-busy={enCours} disabled={enCours || valeur === "A_DECIDER"} className="rounded-md bg-brand-accent px-4 py-2 text-sm font-semibold text-white hover:bg-brand-accent/90 disabled:opacity-60">
          {enCours ? "Enregistrement…" : "Valider mon choix"}
        </button>
        {etat.message && <p className={`text-sm ${etat.succes ? "text-status-dispo" : "text-status-occupee"}`}>{etat.message}</p>}
      </div>
    </form>
  );
}
