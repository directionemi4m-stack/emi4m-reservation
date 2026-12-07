import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { etatsAccueil } from "@/lib/accueil";
import { estGroupe, etatGroupe, sectionsPour } from "@/lib/navigation";
import { GrilleTuiles, Tuile } from "@/components/navigation/Tuile";

export default async function AccueilPage() {
  const session = await auth();
  const userId = session!.user.id;
  const estAdmin = session!.user.role === "ADMIN" && !session!.user.impersonation;

  // Les lignes d'état des tuiles (une quarantaine de lectures) arrivent dans un second
  // temps : les tuiles s'affichent tout de suite, leurs états les complètent ensuite.
  const etats = etatsAccueil(userId, estAdmin);
  const moi = await db.user.findUnique({ where: { id: userId }, select: { prenom: true } });

  const date = new Date().toLocaleDateString("fr-FR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "Europe/Paris",
  });

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-6">
      <div>
        <h1 className="text-xl font-semibold text-brand-slate">Bonjour {moi?.prenom ?? ""}</h1>
        <p className="text-sm text-slate-500 first-letter:uppercase">{date}</p>
      </div>

      {sectionsPour(estAdmin).map((section) => (
        <section key={section.titre} className="flex flex-col gap-2">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">{section.titre}</h2>
          <GrilleTuiles>
            {section.liens.map((lien) => (
              <Tuile key={lien.href} lien={lien} etat={etats.then((e) => (estGroupe(lien) ? etatGroupe(lien, e) : e[lien.href]))} />
            ))}
          </GrilleTuiles>
        </section>
      ))}
    </div>
  );
}
