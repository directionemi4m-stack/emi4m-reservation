import { IconFileTypePdf } from "@tabler/icons-react";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { libelleMoisMaj, parAnnee } from "@/lib/paie";

// Mes bulletins de paie, du plus récent au plus ancien, année par année.
export default async function MesBulletinsPage() {
  const session = await auth();
  const bulletins = await db.bulletinPaie.findMany({
    where: { salarieId: session!.user.id, mois: { not: null } },
    orderBy: { mois: "desc" },
    select: { id: true, mois: true, pages: true },
  });
  const annees = parAnnee(bulletins);

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4">
      <div>
        <h1 className="text-xl font-semibold text-brand-slate">Mes bulletins de paie</h1>
        <p className="text-sm text-slate-500">Tous vos bulletins de paie de l&apos;EMI4M. Vous seul et la direction y avez accès.</p>
      </div>
      {annees.map(([annee, liste]) => (
        <section key={annee} className="rounded-lg bg-white p-4 shadow-sm">
          <h2 className="text-sm font-semibold text-brand-slate">{annee}</h2>
          <ul className="mt-2 flex flex-col divide-y divide-slate-100">
            {liste.map((b) => (
              <li key={b.id} className="flex items-center justify-between gap-2 py-2">
                <span className="text-sm text-slate-800">{libelleMoisMaj(b.mois!)}</span>
                <a href={`/api/paie/${b.id}`} target="_blank" rel="noopener" className="inline-flex items-center gap-1 rounded-md border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50">
                  <IconFileTypePdf size={14} aria-hidden /> PDF
                </a>
              </li>
            ))}
          </ul>
        </section>
      ))}
      {bulletins.length === 0 && <p className="rounded-lg bg-white p-4 text-sm text-slate-500 shadow-sm">Aucun bulletin pour l&apos;instant.</p>}
    </div>
  );
}
