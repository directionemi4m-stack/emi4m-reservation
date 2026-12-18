"use client";

import { useState } from "react";
import { ajouterDocuments, creerFormation, envoyerDocument, retirerDocument } from "@/app/(app)/formations/actions";
import { champClass, FormSante, libelleClass } from "@/components/sante/FormSante";
import { estNominatif, TYPES_DOCUMENT_FORMATION, type TypeDocumentFormation } from "@/lib/formations";

export function NouvelleFormation() {
  return (
    <details className="rounded-lg bg-white p-4 shadow-sm">
      <summary className="cursor-pointer text-sm font-semibold text-brand-slate">Ajouter une formation</summary>
      <FormSante action={creerFormation} libelle="Créer" vider className="mt-3 grid gap-3 sm:grid-cols-2">
        <label className={libelleClass}>
          Titre
          <input name="titre" required maxLength={120} className={champClass} />
        </label>
        <label className={libelleClass}>
          Date
          <input type="date" name="date" required className={champClass} />
        </label>
        <label className={libelleClass}>
          Horaires
          <input name="horaires" placeholder="de 9 h à 12 h" className={champClass} />
        </label>
        <label className={libelleClass}>
          Lieu
          <input name="lieu" className={champClass} />
        </label>
        <label className={libelleClass}>
          Organisme
          <input name="organisme" className={champClass} />
        </label>
      </FormSante>
    </details>
  );
}

export function AjoutDocuments({ formationId, salaries }: { formationId: string; salaries: { id: string; nom: string }[] }) {
  const [type, setType] = useState<TypeDocumentFormation>("CONVOCATION");
  return (
    <details>
      <summary className="w-fit cursor-pointer text-sm text-brand-accent">Ajouter des documents</summary>
      <FormSante action={ajouterDocuments} libelle="Déposer" enCours="Envoi…" vider className="mt-2 grid gap-3 rounded-md border border-slate-200 bg-slate-50 p-3 sm:grid-cols-2">
        <input type="hidden" name="formationId" value={formationId} />
        <label className={libelleClass}>
          Type
          <select name="type" value={type} onChange={(e) => setType(e.target.value as TypeDocumentFormation)} className={champClass}>
            {TYPES_DOCUMENT_FORMATION.map((t) => (
              <option key={t.valeur} value={t.valeur}>
                {t.label}
              </option>
            ))}
          </select>
        </label>
        {estNominatif(type) && (
          <label className={libelleClass}>
            Salarié
            <select name="userId" defaultValue="" className={champClass}>
              <option value="">Reconnu au nom de chaque fichier</option>
              {salaries.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.nom}
                </option>
              ))}
            </select>
          </label>
        )}
        <label className={`${libelleClass} sm:col-span-2`}>
          PDF (plusieurs à la fois possible)
          <input type="file" name="fichiers" multiple required accept="application/pdf,.pdf" className={champClass} />
        </label>
      </FormSante>
    </details>
  );
}

export function ActionsDocument({ id, envoyable, envoye, nom }: { id: string; envoyable: boolean; envoye: boolean; nom: string }) {
  const bouton = "text-xs text-slate-500 underline hover:text-brand-accent";
  return (
    <span className="flex gap-3">
      {envoyable && (
        <form action={envoyerDocument} onSubmit={(e) => { if (!window.confirm(`${envoye ? "Renvoyer" : "Envoyer"} par mail à ${nom} ?`)) e.preventDefault(); }}>
          <input type="hidden" name="id" value={id} />
          <button type="submit" className={bouton}>{envoye ? "Renvoyer" : "Envoyer par mail"}</button>
        </form>
      )}
      <form action={retirerDocument} onSubmit={(e) => { if (!window.confirm("Retirer ce document de l'appli ?")) e.preventDefault(); }}>
        <input type="hidden" name="id" value={id} />
        <button type="submit" className={bouton}>Retirer</button>
      </form>
    </span>
  );
}
