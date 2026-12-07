"use client";

import { useRouter } from "next/navigation";

const champClass =
  "rounded-md border border-slate-300 bg-white px-3 py-2 text-sm focus:border-brand-accent focus:outline-none focus:ring-2 focus:ring-brand-accent/30";

// Retrouver vite un bulletin : un mois pour tous, ou tout l'historique d'une personne
// (salarié de l'appli, ou ancien salarié sans compte). Chaque personne porte sa requête
// (« salarie=… » ou « ancien=… »).
export function ChoixVue({ mois, personnes, moisChoisi, personneChoisie }: { mois: { cle: string; libelle: string }[]; personnes: { requete: string; nom: string }[]; moisChoisi: string; personneChoisie: string }) {
  const router = useRouter();
  return (
    <div className="flex flex-wrap items-end gap-3 rounded-lg bg-white p-4 shadow-sm">
      <label className="flex flex-col gap-1 text-xs font-medium text-slate-600">
        Un mois, tous les salariés
        <select value={moisChoisi} onChange={(e) => e.target.value && router.push(`/admin/paie?mois=${e.target.value}`)} className={champClass}>
          <option value="">Choisir un mois…</option>
          {mois.map((m) => (
            <option key={m.cle} value={m.cle}>
              {m.libelle}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1 text-xs font-medium text-slate-600">
        Un salarié, tous ses bulletins
        <select value={personneChoisie} onChange={(e) => e.target.value && router.push(`/admin/paie?${e.target.value}`)} className={champClass}>
          <option value="">Choisir un salarié…</option>
          {personnes.map((p) => (
            <option key={p.requete} value={p.requete}>
              {p.nom}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}
