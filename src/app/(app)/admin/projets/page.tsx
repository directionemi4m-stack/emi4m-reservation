import Link from "next/link";
import { IconAlertTriangle, IconPaperclip } from "@tabler/icons-react";
import { euros } from "@/lib/devis";
import { COULEUR_STATUT, LIBELLE_STATUT, LIBELLE_TYPE, type StatutProjet } from "@/lib/projets";
import { projetsAvecBilan } from "@/lib/projetsServeur";
import { NouveauProjet } from "@/components/projets/FormulairesProjet";

const moisAnnee = (d: Date) => d.toLocaleDateString("fr-FR", { month: "short", year: "numeric", timeZone: "UTC" });
const GROUPES: { statuts: StatutProjet[]; titre: string }[] = [
  { statuts: ["EN_COURS"], titre: "En cours" },
  { statuts: ["PREPARATION"], titre: "En préparation" },
  { statuts: ["TERMINE"], titre: "Terminés" },
  { statuts: ["ABANDONNE"], titre: "Abandonnés" },
];

// Projets de l'école (direction seulement, cf. admin/layout.tsx) : chacun rassemble ses
// documents, ses subventions, ses devis et ses factures.
export default async function ProjetsPage() {
  const projets = await projetsAvecBilan();

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-brand-slate">Projets</h1>
          <p className="text-sm text-slate-500">
            Chaque projet rassemble ses documents (rangés dans le Drive, dossier « Projets »), ses subventions, ses devis et ses
            factures, avec le bilan des dépenses et des recettes.
          </p>
        </div>
        <NouveauProjet />
      </div>

      {projets.length === 0 && (
        <p className="rounded-lg bg-white p-4 text-sm text-slate-500 shadow-sm">Aucun projet pour l&apos;instant : créez le premier avec « Nouveau projet ».</p>
      )}

      {GROUPES.map((g) => {
        const liste = projets.filter((p) => g.statuts.includes(p.statut));
        if (liste.length === 0) return null;
        const replie = g.statuts.includes("ABANDONNE") || g.statuts.includes("TERMINE");
        const contenu = (
          <ul className="flex flex-col gap-2">
            {liste.map((p) => (
              <li key={p.id}>
                <Link href={`/admin/projets/${p.id}`} className="flex flex-col gap-1.5 rounded-lg bg-white px-4 py-3 shadow-sm hover:ring-1 hover:ring-brand-accent/40">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-medium text-slate-800">{p.titre}</p>
                    <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${COULEUR_STATUT[p.statut]}`}>{LIBELLE_STATUT[p.statut]}</span>
                  </div>
                  <p className="text-xs text-slate-500">
                    {[
                      LIBELLE_TYPE[p.type],
                      p.partenaires,
                      p.debut && (p.fin && moisAnnee(p.fin) !== moisAnnee(p.debut) ? `${moisAnnee(p.debut)} → ${moisAnnee(p.fin)}` : moisAnnee(p.debut)),
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                  <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                    <span>Dépenses {euros(p.bilan.depenses + p.bilan.depensesEngagees)}</span>
                    <span>Recettes {euros(p.bilan.recettes)}</span>
                    {p.subventions.length > 0 && <span>{p.subventions.length} subvention{p.subventions.length > 1 ? "s" : ""}</span>}
                    {p._count.evenements > 0 && <span>{p._count.evenements} événement{p._count.evenements > 1 ? "s" : ""}</span>}
                    {p._count.documents > 0 && (
                      <span className="flex items-center gap-0.5">
                        <IconPaperclip size={13} aria-hidden /> {p._count.documents}
                      </span>
                    )}
                  </p>
                  {p.alertes.map((a) => (
                    <p key={a.texte} className={`flex items-center gap-1 text-xs font-medium ${a.enRetard ? "text-status-occupee" : "text-status-attente"}`}>
                      <IconAlertTriangle size={14} aria-hidden /> {a.texte}
                    </p>
                  ))}
                </Link>
              </li>
            ))}
          </ul>
        );
        return (
          <section key={g.titre} className="flex flex-col gap-2">
            {replie ? (
              <details>
                <summary className="cursor-pointer text-sm font-semibold text-brand-slate">
                  {g.titre} ({liste.length})
                </summary>
                <div className="mt-2">{contenu}</div>
              </details>
            ) : (
              <>
                <h2 className="text-sm font-semibold text-brand-slate">
                  {g.titre} ({liste.length})
                </h2>
                {contenu}
              </>
            )}
          </section>
        );
      })}
    </div>
  );
}
