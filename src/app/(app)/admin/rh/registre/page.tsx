import Link from "next/link";
import { IconFileTypePdf } from "@tabler/icons-react";
import { lignesRegistre } from "@/lib/rhServeur";

const jour = (d: Date | null) => (d ? d.toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "UTC" }) : "");

// Registre unique du personnel, tenu à jour à partir des fiches (art. L1221-13 du Code du travail).
export default async function RegistrePage() {
  const lignes = await lignesRegistre();
  const incomplets = lignes.filter((l) => l.manquants.length > 0);

  return (
    <section className="flex flex-col gap-3 rounded-lg bg-white p-4 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-brand-slate">Registre unique du personnel ({lignes.length})</h2>
        <a href="/api/rh/registre" target="_blank" rel="noopener" className="inline-flex items-center gap-1 rounded-md bg-brand-accent px-3 py-1.5 text-xs font-semibold text-white hover:opacity-90">
          <IconFileTypePdf size={14} aria-hidden /> Télécharger en PDF
        </a>
      </div>
      <p className="text-xs text-slate-500">
        Obligatoire dès le premier salarié, à présenter en cas de contrôle (inspection du travail, URSSAF). Tenu à jour tout seul à partir des fiches : les salariés y sont
        dans l&apos;ordre des embauches et y restent 5 ans après leur départ.
      </p>
      {incomplets.length > 0 && (
        <p className="rounded-md bg-status-attente/10 p-3 text-sm text-slate-700">
          {incomplets.length} fiche{incomplets.length > 1 ? "s" : ""} à compléter :{" "}
          {incomplets.map((l, i) => (
            <span key={l.id}>
              {i > 0 && ", "}
              <Link href={`/admin/rh/${l.id}`} className="text-brand-accent hover:underline">
                {l.ligne.prenom} {l.ligne.nom}
              </Link>{" "}
              <span className="text-xs text-slate-500">({l.manquants.join(", ")})</span>
            </span>
          ))}
        </p>
      )}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] text-left text-xs">
          <thead className="text-slate-500">
            <tr>
              <th className="py-1.5 pr-2">N°</th>
              <th className="py-1.5 pr-2">Nom et prénom</th>
              <th className="py-1.5 pr-2">Emploi</th>
              <th className="py-1.5 pr-2">Contrat</th>
              <th className="py-1.5 pr-2">Entrée</th>
              <th className="py-1.5">Sortie</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-slate-700">
            {lignes.map((l, i) => (
              <tr key={l.id}>
                <td className="py-1.5 pr-2">{i + 1}</td>
                <td className="py-1.5 pr-2">
                  <Link href={`/admin/rh/${l.id}`} className="text-brand-accent hover:underline">
                    {l.ligne.nom.toUpperCase()} {l.ligne.prenom}
                  </Link>
                </td>
                <td className="py-1.5 pr-2">{l.ligne.poste}</td>
                <td className="py-1.5 pr-2">{l.ligne.contrat}</td>
                <td className="py-1.5 pr-2">{jour(l.ligne.embaucheLe)}</td>
                <td className="py-1.5">{jour(l.ligne.sortieLe)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
