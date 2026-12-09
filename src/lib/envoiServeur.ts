import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { ID_ENVOI, SUFFIXE_ENVOI } from "@/lib/envoi";

export const DUREE_ENVOI_MS = 6 * 3600 * 1000;

// Les fichiers d'un champ de formulaire : ceux joints directement, puis ceux arrivés en
// morceaux (cf. lib/envoi.ts), rassemblés. Seuls les envois de la personne connectée comptent.
// Les morceaux ne sont pas effacés ici (un formulaire refusé peut être renvoyé tel quel) :
// ils le sont au bout de 6 heures.
export async function fichiersDuFormulaire(fd: FormData, nom: string): Promise<File[]> {
  const directs = fd.getAll(nom).filter((f): f is File => f instanceof File && f.size > 0);
  const ids = [...new Set(fd.getAll(nom + SUFFIXE_ENVOI).map(String))].filter((id) => ID_ENVOI.test(id));
  if (ids.length === 0) return directs;
  const session = await auth();
  if (!session?.user) return directs;
  const morceaux = await db.envoiMorceau.findMany({
    where: { envoiId: { in: ids }, utilisateurId: session.user.id },
    orderBy: { rang: "asc" },
    select: { envoiId: true, rang: true, nom: true, type: true, contenu: true },
  });
  const rassembles: File[] = [];
  for (const id of ids) {
    const liste = morceaux.filter((m) => m.envoiId === id);
    // Un morceau manquant (envoi interrompu) : le fichier est ignoré plutôt que tronqué.
    if (liste.length === 0 || liste.some((m, i) => m.rang !== i)) continue;
    const contenu = new Uint8Array(Buffer.concat(liste.map((m) => Buffer.from(m.contenu))));
    rassembles.push(new File([contenu], liste[0].nom, { type: liste[0].type }));
  }
  return [...directs, ...rassembles];
}

export async function effacerEnvoisAnciens() {
  await db.envoiMorceau.deleteMany({ where: { creeLe: { lt: new Date(Date.now() - DUREE_ENVOI_MS) } } });
}
