"use client";

import { useActionState } from "react";
import { attribuerBulletin, envoyerBulletin, type EtatAction } from "@/app/(app)/admin/paie/actions";

const champClass =
  "rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm focus:border-brand-accent focus:outline-none focus:ring-2 focus:ring-brand-accent/30";

// Envoi du bulletin au salarié par mail, après confirmation (document personnel).
export function BoutonEnvoi({ id, destinataire, libelleMois, dejaEnvoye }: { id: string; destinataire: string; libelleMois: string; dejaEnvoye: boolean }) {
  const [etat, envoyer, enCours] = useActionState(envoyerBulletin, { succes: true } as EtatAction);
  return (
    <form
      action={envoyer}
      onSubmit={(e) => {
        if (!confirm(`Envoyer le bulletin de ${libelleMois} à ${destinataire} ?`)) e.preventDefault();
      }}
      className="flex items-center gap-2"
    >
      <input type="hidden" name="id" value={id} />
      <button type="submit" aria-busy={enCours} disabled={enCours} className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60">
        {enCours ? "Envoi…" : dejaEnvoye ? "Renvoyer" : "Envoyer par mail"}
      </button>
      {etat.message && <span className={`text-xs ${etat.succes ? "text-status-dispo" : "text-status-occupee"}`}>{etat.message}</span>}
    </form>
  );
}

// Attribution (ou correction) du salarié et du mois d'un bulletin.
export function Attribution({
  id,
  salaries,
  salarieId,
  mois,
  libelle = "Enregistrer",
}: {
  id: string;
  salaries: { id: string; nom: string }[];
  salarieId: string | null;
  mois: string;
  libelle?: string;
}) {
  const [etat, envoyer, enCours] = useActionState(attribuerBulletin, { succes: true } as EtatAction);
  return (
    <form action={envoyer} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="id" value={id} />
      <select name="salarieId" defaultValue={salarieId ?? ""} required className={champClass}>
        <option value="" disabled>
          Salarié…
        </option>
        {salaries.map((s) => (
          <option key={s.id} value={s.id}>
            {s.nom}
          </option>
        ))}
      </select>
      <input type="month" name="mois" defaultValue={mois} required className={champClass} />
      <button type="submit" aria-busy={enCours} disabled={enCours} className="rounded-md bg-brand-accent px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-accent/90 disabled:opacity-60">
        {enCours ? "…" : libelle}
      </button>
      {etat.message && <span className={`text-xs ${etat.succes ? "text-status-dispo" : "text-status-occupee"}`}>{etat.message}</span>}
    </form>
  );
}
