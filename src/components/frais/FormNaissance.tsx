"use client";

import { champClass, FormSante, libelleClass } from "@/components/sante/FormSante";
import { enregistrerNaissance } from "@/app/(app)/frais/identite/actions";

// Date de naissance, demandée pour le registre unique du personnel.
export function FormNaissance({ dateNaissance }: { dateNaissance: string }) {
  return (
    <FormSante action={enregistrerNaissance} libelle="Enregistrer" className="flex flex-wrap items-end gap-3">
      <label className={libelleClass}>
        Date de naissance
        <input type="date" name="dateNaissance" required defaultValue={dateNaissance} className={champClass} />
      </label>
    </FormSante>
  );
}
