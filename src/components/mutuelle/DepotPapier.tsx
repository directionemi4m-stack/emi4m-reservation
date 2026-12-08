"use client";

import { useState } from "react";
import { IconPrinter } from "@tabler/icons-react";
import { useSoumission } from "@/lib/useSoumission";
import { ChoixScan } from "@/components/achats/ChoixScan";
import { deposerDocumentPapier, type EtatAction } from "@/app/(app)/mutuelle/actions";

// Pour qui préfère le papier : imprimer le bulletin (ou la demande de dispense), le remplir,
// le signer à la main, puis le déposer ici en PDF ou en photos.
export function DepotPapier({ dossierId, choix, aBulletin }: { dossierId: string; choix: "A_DECIDER" | "AFFILIATION" | "DISPENSE"; aBulletin: boolean }) {
  const [etat, soumettre, enCours] = useSoumission(deposerDocumentPapier, { succes: true } as EtatAction);
  const [quoi, setQuoi] = useState<"AFFILIATION" | "DISPENSE">(choix === "DISPENSE" || !aBulletin ? "DISPENSE" : "AFFILIATION");
  if (etat.succes && etat.message) return <p className="rounded-md bg-status-dispo/10 p-3 text-sm font-medium text-emerald-800">✓ {etat.message}</p>;
  const lien = (v: string) => `/api/mutuelle/document/${dossierId}?version=${v}`;

  return (
    <form onSubmit={soumettre} className="flex flex-col gap-3">
      <div className="flex flex-col gap-1 text-sm text-slate-700">
        <span>1. Imprimez le document, remplissez-le et signez-le à la main avec la mention « Lu et approuvé » :</span>
        <div className="flex flex-wrap gap-2">
          {aBulletin && (
            <a href={lien("bulletin")} target="_blank" rel="noopener" className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50">
              <IconPrinter size={15} aria-hidden /> Mon bulletin d&apos;affiliation
            </a>
          )}
          <a href={lien("dispense")} target="_blank" rel="noopener" className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50">
            <IconPrinter size={15} aria-hidden /> La demande de dispense
          </a>
        </div>
      </div>
      <fieldset className="flex flex-col gap-1 text-sm text-slate-700">
        <legend className="mb-1">2. Le document que je dépose :</legend>
        {aBulletin && (
          <label className="flex items-center gap-2">
            <input type="radio" name="quoi" value="AFFILIATION" checked={quoi === "AFFILIATION"} onChange={() => setQuoi("AFFILIATION")} className="h-4 w-4 accent-brand-accent" />
            mon bulletin d&apos;affiliation, signé
          </label>
        )}
        <label className="flex items-center gap-2">
          <input type="radio" name="quoi" value="DISPENSE" checked={quoi === "DISPENSE"} onChange={() => setQuoi("DISPENSE")} className="h-4 w-4 accent-brand-accent" />
          ma demande de dispense, signée
        </label>
      </fieldset>
      <ChoixScan libelle="3. Le PDF, ou une photo de chaque page" />
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" aria-busy={enCours} disabled={enCours} className="w-fit rounded-md bg-brand-accent px-4 py-2 text-sm font-semibold text-white hover:bg-brand-accent/90 disabled:opacity-60">
          {enCours ? "Envoi…" : "Déposer le document signé"}
        </button>
        {etat.message && !etat.succes && <p className="text-sm text-status-occupee">{etat.message}</p>}
      </div>
    </form>
  );
}
