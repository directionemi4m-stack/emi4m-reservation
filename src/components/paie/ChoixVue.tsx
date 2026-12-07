"use client";

import { useRouter } from "next/navigation";

const champClass =
  "rounded-md border border-slate-300 bg-white px-3 py-2 text-sm focus:border-brand-accent focus:outline-none focus:ring-2 focus:ring-brand-accent/30";

// Retrouver vite un bulletin : un mois pour tous, ou tout l'historique d'un salarié.
export function ChoixVue({ mois, salaries, moisChoisi, salarieChoisi }: { mois: { cle: string; libelle: string }[]; salaries: { id: string; nom: string }[]; moisChoisi: string; salarieChoisi: string }) {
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
        <select value={salarieChoisi} onChange={(e) => e.target.value && router.push(`/admin/paie?salarie=${e.target.value}`)} className={champClass}>
          <option value="">Choisir un salarié…</option>
          {salaries.map((s) => (
            <option key={s.id} value={s.id}>
              {s.nom}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}
