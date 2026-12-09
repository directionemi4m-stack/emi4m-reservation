"use client";

import { ChoixScan } from "@/components/achats/ChoixScan";
import { champClass, FormSante, libelleClass } from "@/components/sante/FormSante";
import { deposerArret } from "@/app/(app)/absences/actions";
import { LIBELLE_TYPE_ABSENCE, TYPES_ABSENCE_SALARIE } from "@/lib/rh";

// Dépôt d'un arrêt de travail par le salarié, depuis son espace.
export function FormDepotArret() {
  return (
    <FormSante action={deposerArret} libelle="Envoyer à la direction" enCours="Envoi…" vider className="grid gap-3 sm:grid-cols-2">
      <label className={`${libelleClass} sm:col-span-2`}>
        Type
        <select name="type" defaultValue="MALADIE" className={champClass}>
          {TYPES_ABSENCE_SALARIE.map((t) => (
            <option key={t} value={t}>
              {LIBELLE_TYPE_ABSENCE[t]}
            </option>
          ))}
        </select>
      </label>
      <label className={libelleClass}>
        Premier jour d&apos;arrêt
        <input type="date" name="debut" required className={champClass} />
      </label>
      <label className={libelleClass}>
        Dernier jour (inclus)
        <input type="date" name="fin" required className={champClass} />
      </label>
      <label className="flex items-center gap-2 text-sm text-slate-700 sm:col-span-2">
        <input type="checkbox" name="prolongation" className="accent-brand-accent" />
        C&apos;est une prolongation d&apos;un arrêt précédent
      </label>
      <label className={`${libelleClass} sm:col-span-2`}>
        Message pour la direction (facultatif)
        <input name="commentaire" maxLength={300} className={champClass} />
      </label>
      <div className="sm:col-span-2">
        <ChoixScan libelle="Volet 3 de l'arrêt (celui pour l'employeur) : PDF ou photo" />
      </div>
    </FormSante>
  );
}
