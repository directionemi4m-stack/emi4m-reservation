import { IconFileTypePdf } from "@tabler/icons-react";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { ActionsDocument, AjoutDocuments, NouvelleFormation } from "@/components/formations/FormulairesFormation";

const dateLongue = (d: Date) => d.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const dateCourte = (d: Date) => d.toLocaleDateString("fr-FR", { day: "numeric", month: "short", timeZone: "Europe/Paris" });

function Lien({ id, texte }: { id: string; texte: string }) {
  return (
    <a href={`/api/formations/document/${id}`} target="_blank" rel="noopener" className="flex min-w-0 items-center gap-1.5 text-sm text-brand-accent hover:underline">
      <IconFileTypePdf size={16} aria-hidden className="shrink-0" />
      <span className="min-w-0 break-words">{texte}</span>
    </a>
  );
}

// La direction voit toutes les formations et tous les documents ; un salarié, les formations où
// il a un document, avec les siens et le programme.
export default async function FormationsPage() {
  const session = await auth();
  if (!session?.user) redirect("/login");
  // En « se connecter en tant que », la direction voit exactement ce que voit le salarié.
  const estDirection = session.user.role === "ADMIN" && !session.user.impersonation;
  const moi = session.user.id;

  const formations = await db.formation.findMany({
    where: estDirection ? {} : { documents: { some: { userId: moi } } },
    orderBy: { date: "desc" },
    select: {
      id: true, titre: true, date: true, horaires: true, lieu: true, organisme: true,
      documents: {
        where: estDirection ? {} : { OR: [{ userId: moi, type: { in: ["CONVOCATION", "ATTESTATION"] } }, { type: "PROGRAMME" }] },
        select: { id: true, type: true, libelle: true, userId: true, envoyeLe: true, user: { select: { nom: true, prenom: true } } },
        orderBy: { libelle: "asc" },
      },
    },
  });
  const salaries = estDirection
    ? (await db.user.findMany({ where: { actif: true, role: { not: "ADMIN" } }, select: { id: true, nom: true, prenom: true }, orderBy: { nom: "asc" } })).map((u) => ({ id: u.id, nom: `${u.prenom} ${u.nom}` }))
    : [];

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-5">
      <div>
        <h1 className="text-xl font-semibold text-brand-slate">{estDirection ? "Formations" : "Mes formations"}</h1>
        <p className="text-sm text-slate-500">
          {estDirection ? "Convocations, attestations et dossier de chaque formation. Chaque salarié ne voit que les siens et le programme." : "Vos convocations, vos attestations et le programme."}
        </p>
      </div>

      {estDirection && <NouvelleFormation />}
      {formations.length === 0 && <p className="rounded-lg bg-white p-4 text-sm text-slate-500 shadow-sm">Aucune formation pour l&apos;instant.</p>}

      {formations.map((f) => {
        const communs = f.documents.filter((d) => !d.userId);
        const participants = new Map<string, { nom: string; docs: typeof f.documents }>();
        for (const d of f.documents) {
          if (!d.userId || !d.user) continue;
          const p = participants.get(d.userId) ?? { nom: `${d.user.prenom} ${d.user.nom}`, docs: [] };
          p.docs.push(d);
          participants.set(d.userId, p);
        }
        const liste = [...participants.entries()].sort((a, b) => a[1].nom.localeCompare(b[1].nom, "fr"));
        return (
          <section key={f.id} className="flex flex-col gap-3 rounded-lg bg-white p-4 shadow-sm">
            <div>
              <h2 className="text-base font-semibold text-brand-slate">{f.titre}</h2>
              <p className="text-sm text-slate-600">{[dateLongue(f.date), f.horaires].filter(Boolean).join(", ")}</p>
              <p className="text-xs text-slate-500">{[f.lieu, f.organisme].filter(Boolean).join(" · ")}</p>
            </div>

            {communs.map((d) => (
              <div key={d.id} className="flex flex-wrap items-center justify-between gap-2">
                <Lien id={d.id} texte={d.libelle} />
                {estDirection && (
                  <span className="flex items-center gap-3">
                    {d.type === "ADMINISTRATIF" && <span className="rounded-full bg-status-attente/15 px-2 py-0.5 text-xs text-amber-800">direction seulement</span>}
                    <ActionsDocument id={d.id} envoyable={false} envoye={false} nom="" />
                  </span>
                )}
              </div>
            ))}

            {estDirection && liste.length > 0 && <h3 className="text-sm font-semibold text-slate-600">Participants ({liste.length})</h3>}
            <ul className="flex flex-col divide-y divide-slate-100">
              {liste.map(([userId, p]) => (
                <li key={userId} className="flex flex-col gap-1 py-2">
                  {estDirection && <span className="text-sm font-medium text-slate-700">{p.nom}</span>}
                  {p.docs.map((d) => (
                    <div key={d.id} className="flex flex-wrap items-center justify-between gap-2">
                      <Lien id={d.id} texte={d.libelle} />
                      {estDirection && (
                        <span className="flex items-center gap-3">
                          <span className="text-xs text-slate-500">{d.envoyeLe ? `envoyée le ${dateCourte(d.envoyeLe)}` : "pas envoyée"}</span>
                          <ActionsDocument id={d.id} envoyable envoye={!!d.envoyeLe} nom={p.nom} />
                        </span>
                      )}
                    </div>
                  ))}
                </li>
              ))}
            </ul>

            {estDirection && <AjoutDocuments formationId={f.id} salaries={salaries} />}
          </section>
        );
      })}
    </div>
  );
}
