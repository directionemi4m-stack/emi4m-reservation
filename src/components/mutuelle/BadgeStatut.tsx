import { COULEUR_STATUT, LIBELLE_STATUT, type Statut } from "@/lib/mutuelle";

const STYLE = {
  gris: "bg-slate-100 text-slate-600",
  ambre: "bg-amber-100 text-amber-800",
  vert: "bg-emerald-100 text-emerald-800",
  bleu: "bg-sky-100 text-sky-800",
} as const;

export function BadgeStatut({ statut }: { statut: Statut }) {
  return <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${STYLE[COULEUR_STATUT[statut]]}`}>{LIBELLE_STATUT[statut]}</span>;
}
