import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { ID_ENVOI, TAILLE_MAX_ENVOI, TAILLE_MORCEAU } from "@/lib/envoi";
import { effacerEnvoisAnciens } from "@/lib/envoiServeur";

const refus = (erreur: string, status: number) => Response.json({ erreur }, { status });

// Réception d'un morceau de fichier (cf. lib/envoi.ts) : en-têtes x-envoi (numéro d'envoi),
// x-rang (0, 1, 2…), x-nom, x-type ; le corps est le morceau lui-même.
export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user) return refus("Session expirée : reconnectez-vous.", 401);
  const envoiId = req.headers.get("x-envoi") ?? "";
  const rang = Number(req.headers.get("x-rang"));
  if (!ID_ENVOI.test(envoiId) || !Number.isInteger(rang) || rang < 0 || rang > 10) return refus("Envoi invalide.", 400);
  let nom = "fichier";
  try {
    nom = decodeURIComponent(req.headers.get("x-nom") ?? "").slice(0, 200) || "fichier";
  } catch {}
  const type = (req.headers.get("x-type") ?? "").slice(0, 100) || "application/octet-stream";

  const contenu = new Uint8Array(await req.arrayBuffer());
  if (contenu.length === 0 || contenu.length > TAILLE_MORCEAU) return refus("Morceau invalide.", 400);
  const deja = await db.envoiMorceau.findMany({ where: { envoiId }, select: { rang: true, utilisateurId: true, taille: true } });
  if (deja.some((m) => m.utilisateurId !== session.user.id)) return refus("Envoi invalide.", 403);
  const total = deja.filter((m) => m.rang !== rang).reduce((s, m) => s + m.taille, 0) + contenu.length;
  if (total > TAILLE_MAX_ENVOI) return refus("Fichier trop lourd (10 Mo au plus).", 413);

  // Un morceau renvoyé (connexion coupée puis reprise) remplace le précédent.
  await db.envoiMorceau.upsert({
    where: { envoiId_rang: { envoiId, rang } },
    create: { envoiId, rang, utilisateurId: session.user.id, nom, type, taille: contenu.length, contenu },
    update: { nom, type, taille: contenu.length, contenu },
  });
  if (rang === 0) await effacerEnvoisAnciens();
  return Response.json({ ok: true });
}
