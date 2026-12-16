import { IconDownload, IconFileText, IconFileTypePdf } from "@tabler/icons-react";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { grouperParAnnee, lisibleParTous } from "@/lib/comptesRendus";
import { libelleAnneeScolaire } from "@/lib/fraisRecap";
import { AjoutCompteRendu, GererCompteRendu } from "@/components/documents/ComptesRendus";

const dateLongue = (d: Date) => d.toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

// Bilans des projets et comptes rendus de réunions, classés par année scolaire, déposés par
// la direction. Les bilans et les réunions d'équipe sont lus par tous les salariés ; les
// rendez-vous avec les partenaires n'apparaissent que pour la direction.
export default async function ComptesRendusPage() {
  const session = await auth();
  const estDirection = session?.user.role === "ADMIN";
  const documents = await db.compteRendu.findMany({
    select: { id: true, type: true, titre: true, date: true, annee: true, extension: true, driveFileId: true },
    ...(estDirection ? {} : { where: { type: { in: ["BILAN_PROJET", "REUNION"] } } }),
  });
  const annees = grouperParAnnee(documents);
  const aujourdHui = new Date().toLocaleDateString("fr-CA", { timeZone: "Europe/Paris" });

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-5">
      <div>
        <h1 className="text-xl font-semibold text-brand-slate">Bilans et comptes rendus</h1>
        <p className="text-sm text-slate-500">
          Les bilans des projets et les comptes rendus de réunions, par année scolaire.
          {estDirection && " Les rendez-vous avec les partenaires ne sont visibles que par vous."}
        </p>
      </div>

      {estDirection && <AjoutCompteRendu aujourdHui={aujourdHui} />}

      {annees.length === 0 && <p className="rounded-lg bg-white p-4 text-sm text-slate-500 shadow-sm">Aucun document pour l&apos;instant.</p>}

      {annees.map(({ annee, groupes }, i) => (
        <details key={annee} open={i === 0} className="rounded-lg bg-white p-4 shadow-sm">
          <summary className="cursor-pointer text-base font-semibold text-brand-slate">
            {libelleAnneeScolaire(annee)}{" "}
            <span className="text-xs font-normal text-slate-500">
              ({groupes.reduce((s, g) => s + g.documents.length, 0)} document{groupes.reduce((s, g) => s + g.documents.length, 0) > 1 ? "s" : ""})
            </span>
          </summary>
          <div className="mt-3 flex flex-col gap-4">
            {groupes.map((g) => (
              <section key={g.type} className="flex flex-col gap-1">
                <h2 className="text-sm font-semibold text-slate-600">
                  {g.titre}
                  {!lisibleParTous(g.type) && <span className="ml-2 rounded-full bg-status-attente/15 px-2 py-0.5 text-xs font-normal text-amber-800">direction seulement</span>}
                </h2>
                <ul className="flex flex-col divide-y divide-slate-100">
                  {g.documents.map((d) => (
                    <li key={d.id} className="flex flex-col gap-1 py-2">
                      <a href={`/api/comptes-rendus/${d.id}`} target="_blank" rel="noopener" className="flex min-w-0 items-center gap-2 text-sm text-brand-accent hover:underline">
                        {d.extension === "pdf" ? <IconFileTypePdf size={18} aria-hidden className="shrink-0" /> : <IconFileText size={18} aria-hidden className="shrink-0" />}
                        <span className="min-w-0 font-medium break-words">{d.titre}</span>
                        <span className="shrink-0 text-xs text-slate-500">{dateLongue(d.date)}</span>
                        {d.extension !== "pdf" && (
                          <span className="flex shrink-0 items-center gap-0.5 text-xs text-slate-500">
                            <IconDownload size={13} aria-hidden /> {d.extension}
                          </span>
                        )}
                      </a>
                      {estDirection && (
                        <GererCompteRendu
                          key={`${d.type}-${d.annee}-${d.titre}-${d.date.getTime()}`}
                          aujourdHui={aujourdHui}
                          fiche={{ id: d.id, type: d.type, titre: d.titre, date: d.date.toISOString().slice(0, 10), annee: d.annee, copieDrive: !!d.driveFileId }}
                        />
                      )}
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        </details>
      ))}
    </div>
  );
}
