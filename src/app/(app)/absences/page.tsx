import { IconFileTypePdf } from "@tabler/icons-react";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { joursInclus, LIBELLE_TYPE_ABSENCE, type TypeAbsence } from "@/lib/rh";
import { FormDepotArret } from "@/components/rh/FormDepotArret";
import { BoutonConfirme } from "@/components/sante/BoutonConfirme";
import { retirerArret } from "./actions";
import { estCompteDirection } from "@/lib/rhServeur";

const jour = (d: Date) => d.toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

// Mes arrêts de travail : je dépose le volet employeur, la direction le vérifie.
export default async function MesArretsPage() {
  const session = await auth();
  const absences = await db.absenceSalarie.findMany({
    where: { salarie: { userId: session!.user.id } },
    orderBy: { debut: "desc" },
    select: { id: true, type: true, debut: true, fin: true, prolongation: true, statut: true, deposeParSalarie: true, nomFichier: true },
  });

  if (absences.length === 0 && estCompteDirection(session!.user.email)) {
    return (
      <div className="mx-auto flex max-w-2xl flex-col gap-4">
        <h1 className="text-xl font-semibold text-brand-slate">Mes arrêts de travail</h1>
        <p className="rounded-lg bg-white p-4 text-sm text-slate-600 shadow-sm">
          Ce compte est celui de la direction, pas celui d&apos;une personne. Vos propres arrêts se déposent depuis votre compte personnel de salarié ; ceux des
          salariés se gèrent dans Suivi RH.
        </p>
      </div>
    );
  }

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4">
      <div>
        <h1 className="text-xl font-semibold text-brand-slate">Mes arrêts de travail</h1>
        <p className="text-sm text-slate-500">Vous seul et la direction y avez accès. Le motif médical n&apos;est jamais demandé.</p>
      </div>

      <section className="flex flex-col gap-3 rounded-lg bg-white p-4 shadow-sm">
        <h2 className="text-sm font-semibold text-brand-slate">Déposer un arrêt ou une prolongation</h2>
        <p className="text-xs text-slate-500">
          Envoyez ici le volet employeur (volet 3) dès que possible. La direction le reçoit, prévient le cabinet de paie et marque vos cours « absent » dans les présences.
          Les volets 1 et 2 vont à votre CPAM dans les 48 heures, sauf si votre médecin a fait l&apos;arrêt en ligne.
        </p>
        <FormDepotArret />
      </section>

      {absences.length > 0 && (
        <section className="flex flex-col gap-1 rounded-lg bg-white p-4 shadow-sm">
          <h2 className="text-sm font-semibold text-brand-slate">Mes arrêts et absences</h2>
          <ul className="flex flex-col divide-y divide-slate-100">
            {absences.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                <div>
                  <p className="text-sm text-slate-800">
                    {LIBELLE_TYPE_ABSENCE[a.type as TypeAbsence]}
                    {a.prolongation && " (prolongation)"}
                  </p>
                  <p className="text-xs text-slate-500">
                    du {jour(a.debut)} au {jour(a.fin)} · {joursInclus(a.debut, a.fin)} jours ·{" "}
                    {a.statut === "A_VALIDER" ? <span className="text-amber-700">envoyé, en attente de la direction</span> : "pris en compte"}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {a.nomFichier && (
                    <a href={`/api/rh/absence/${a.id}`} target="_blank" rel="noopener" className="inline-flex items-center gap-1 rounded-md border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50">
                      <IconFileTypePdf size={14} aria-hidden /> PDF
                    </a>
                  )}
                  {a.statut === "A_VALIDER" && a.deposeParSalarie && (
                    <BoutonConfirme action={retirerArret} id={a.id} question="Retirer cet arrêt envoyé par erreur ?">
                      Retirer
                    </BoutonConfirme>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
