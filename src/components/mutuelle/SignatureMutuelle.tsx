"use client";

import { useActionState } from "react";
import { IconFileTypePdf } from "@tabler/icons-react";
import { signerMutuelle, type EtatAction } from "@/app/(app)/mutuelle/actions";
import { PadSignature } from "@/components/bulletins/PadSignature";

// Signature du bulletin d'affiliation ou de la demande de dispense : relire, cocher
// « Lu et approuvé », signer au doigt.
export function SignatureMutuelle({ dispense, lienPdf, bloque }: { dispense: boolean; lienPdf: string; bloque: boolean }) {
  const [etat, action, enCours] = useActionState(signerMutuelle, { succes: true } as EtatAction);
  if (etat.succes && etat.message) return <p className="rounded-md bg-status-dispo/10 p-3 text-sm font-medium text-emerald-800">✓ {etat.message}</p>;
  return (
    <form action={action} className="flex flex-col gap-3">
      <a href={lienPdf} target="_blank" rel="noopener" className="inline-flex w-fit items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">
        <IconFileTypePdf size={16} aria-hidden /> 1. Relire {dispense ? "la demande de dispense" : "mon bulletin pré-rempli"}
      </a>
      {!dispense && (
        <p className="text-xs text-slate-500">
          Vérifiez vos informations (adresse, numéro de sécurité sociale, ayants droit). S&apos;il y a une erreur, prévenez la direction avant de signer.
        </p>
      )}
      <label className="flex items-start gap-2 text-sm text-slate-800">
        <input type="checkbox" name="lu" required disabled={bloque} className="mt-0.5 h-5 w-5 shrink-0 accent-brand-accent" />
        <span>
          <strong>2. Lu et approuvé{dispense ? ", je demande à être dispensé(e) d'adhésion." : "."}</strong>{" "}
          {dispense ? "J'ai lu la demande et ses conséquences." : "Les informations de mon bulletin sont exactes."}
        </span>
      </label>
      <div className="flex flex-col gap-1">
        <span className="text-sm font-medium text-slate-700">3. Ma signature, avec le doigt ou la souris</span>
        <PadSignature nom="signature" desactive={bloque} />
      </div>
      {bloque && <p className="text-xs text-slate-500">Signature impossible en mode « connecté en tant que ».</p>}
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" aria-busy={enCours} disabled={enCours || bloque} className="rounded-md bg-brand-accent px-5 py-3 text-base font-semibold text-white hover:bg-brand-accent/90 disabled:opacity-60">
          {enCours ? "Signature…" : "Signer"}
        </button>
        {etat.message && !etat.succes && <p className="text-sm text-status-occupee">{etat.message}</p>}
      </div>
    </form>
  );
}
