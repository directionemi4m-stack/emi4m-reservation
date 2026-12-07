import { auth } from "@/lib/auth";
import { etatsAccueil } from "@/lib/accueil";
import type { GroupeNav } from "@/lib/navigation";
import { GrilleTuiles, Tuile } from "@/components/navigation/Tuile";

// Page d'un regroupement (« Mes demandes », « Mon dossier », « Documents ») : ses pages en
// tuiles, avec les mêmes lignes d'état que l'accueil (qui arrivent juste après les tuiles).
export async function PageGroupe({ groupe }: { groupe: GroupeNav }) {
  const session = await auth();
  const estAdmin = session!.user.role === "ADMIN" && !session!.user.impersonation;
  const etats = etatsAccueil(session!.user.id, estAdmin);

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-4">
      <div>
        <h1 className="text-xl font-semibold text-brand-slate">{groupe.label}</h1>
        <p className="text-sm text-slate-500">{groupe.description}</p>
      </div>
      <GrilleTuiles>
        {groupe.sousLiens.map((lien) => (
          <Tuile key={lien.href} lien={lien} etat={etats.then((e) => e[lien.href])} />
        ))}
      </GrilleTuiles>
    </div>
  );
}
