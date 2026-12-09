import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { SupprimerClasseBouton } from "@/components/presences/SupprimerClasseBouton";
import { PresencesSousNav } from "@/components/presences/PresencesSousNav";
import { libelleJourCours } from "@/lib/joursSemaine";
import { aujourdHuiUTC, seancesSansAppel } from "@/lib/appelsServeur";
import { AppelsAFaire } from "@/components/presences/AppelsAFaire";

export default async function PresencesPage() {
  const session = await auth();
  // Session expirée : le layout renvoie vers la connexion, la page ne doit pas planter avant.
  if (!session?.user) redirect("/login");

  const estAdmin = session.user.role === "ADMIN";
  const aujourdHui = aujourdHuiUTC();
  const [classes, mesAppels, tousLesAppels] = await Promise.all([
    db.classe.findMany({
      where: { profId: session.user.id, actif: true },
      include: { eleves: true },
      // L'enum JourSemaine se trie dans son ordre de déclaration (lundi → dimanche).
      orderBy: [{ jourSemaine: "asc" }, { creeLe: "desc" }],
    }),
    seancesSansAppel(aujourdHui, session.user.id),
    estAdmin ? seancesSansAppel(aujourdHui) : Promise.resolve([]),
  ]);

  return (
    <div>
      <PresencesSousNav />
      <AppelsAFaire seances={mesAppels} />
      {estAdmin && <AppelsAFaire seances={tousLesAppels.filter((s) => s.enRetard)} tousLesProfs />}
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold text-brand-slate">Mes cours</h1>
        <Link
          href="/presences/nouveau"
          className="rounded-md bg-brand-accent px-4 py-2 text-sm font-semibold text-white hover:bg-brand-accent/90"
        >
          + Nouveau cours
        </Link>
      </div>

      {classes.length === 0 && (
        <p className="mt-6 text-sm text-slate-500">
          Aucun cours pour l&apos;instant. Crée ton premier cours puis ajoute tes élèves.
        </p>
      )}

      <div className="mt-6 grid gap-3 sm:grid-cols-2">
        {classes.map((classe) => (
          <div key={classe.id} className="relative rounded-lg bg-white p-4 shadow-sm">
            <Link href={`/presences/${classe.id}`} className="flex items-center gap-3 pr-8">
              <span className="text-2xl">{classe.emoji}</span>
              <div>
                <p className="text-sm font-medium text-slate-700">{classe.nom}</p>
                <p className="text-xs text-slate-500">
                  {[
                    libelleJourCours(classe),
                    `${classe.eleves.length} élève${classe.eleves.length !== 1 ? "s" : ""}`,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </div>
            </Link>
            <div className="absolute right-2 top-2">
              <SupprimerClasseBouton id={classe.id} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
