import { db } from "@/lib/db";
import { envoyerAlerteDirection } from "@/lib/mail";
import { envoyerPush } from "@/lib/push";
import { dateARappeler, doitRappeler } from "@/lib/projets";
import { aujourdHuiUTC } from "@/lib/projetsServeur";

const jourLong = (d: Date) => d.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });

// Rappel quotidien (cf. /api/cron/rappels-projets) : un seul mail à la direction, avec une
// notification, pour les dates à tenir des projets en cours ou en préparation : échéances
// libres, dépôt d'un dossier de subvention, bilan à rendre. 7 jours avant, la veille, puis
// tous les 3 jours en retard (cf. doitRappeler).
export async function envoyerRappelsProjets(urlBase: string) {
  const aujourdHui = aujourdHuiUTC();
  const actifs = { statut: { in: ["PREPARATION" as const, "EN_COURS" as const] } };
  const [echeances, subventions] = await Promise.all([
    db.echeanceProjet.findMany({
      where: { faiteLe: null, projet: actifs },
      select: { id: true, libelle: true, date: true, rappelLe: true, projet: { select: { id: true, titre: true } } },
    }),
    db.subventionProjet.findMany({
      where: { projet: actifs, statut: { in: ["A_DEPOSER", "ACCORDEE"] } },
      select: { id: true, financeur: true, statut: true, dateLimite: true, bilanAvant: true, bilanRenduLe: true, rappelLe: true, projet: { select: { id: true, titre: true } } },
    }),
  ]);

  type Ligne = { date: Date; quoi: string; projet: { id: string; titre: string } };
  const lignes: Ligne[] = [];
  const echeancesRappelees = echeances.filter((e) => doitRappeler(e.date, aujourdHui, e.rappelLe));
  for (const e of echeancesRappelees) lignes.push({ date: e.date, quoi: e.libelle, projet: e.projet });
  const subventionsRappelees = subventions.flatMap((s) => {
    const a = dateARappeler(s);
    if (!a || !doitRappeler(a.date, aujourdHui, s.rappelLe)) return [];
    lignes.push({ date: a.date, quoi: a.quoi, projet: s.projet });
    return [s.id];
  });
  if (lignes.length === 0) return { envoye: false };

  lignes.sort((a, b) => a.date.getTime() - b.date.getTime());
  const texteLigne = (l: Ligne) => {
    const retard = l.date < aujourdHui;
    return `- ${l.projet.titre} : ${l.quoi}, ${retard ? `prévu le ${jourLong(l.date)} (en retard)` : `avant le ${jourLong(l.date)}`}`;
  };
  const n = lignes.length;
  const unSeulProjet = new Set(lignes.map((l) => l.projet.id)).size === 1;
  const chemin = unSeulProjet ? `/admin/projets/${lignes[0].projet.id}` : "/admin/projets";

  await envoyerAlerteDirection({
    sujet: n > 1 ? `Projets : ${n} dates à tenir` : `Projet ${lignes[0].projet.titre} : ${lignes[0].quoi}`,
    titre: "Projets : dates à tenir",
    texte: `${n > 1 ? "Ces dates approchent ou sont dépassées" : "Cette date approche ou est dépassée"} :\n${lignes.map(texteLigne).join("\n")}\n\nUne fois fait, cochez-le dans la fiche du projet (ou mettez la subvention à jour) pour ne plus recevoir ce rappel.`,
    url: `${urlBase}${chemin}`,
    libelleBouton: unSeulProjet ? "Ouvrir le projet" : "Ouvrir les projets",
  });
  const direction = await db.user.findMany({ where: { role: "ADMIN", actif: true }, select: { id: true } });
  await envoyerPush(direction.map((u) => u.id), {
    titre: "Projets : dates à tenir",
    corps: n > 1 ? `${n} dates approchent ou sont dépassées.` : `${lignes[0].projet.titre} : ${lignes[0].quoi}.`,
    url: chemin,
  }).catch(() => 0);
  await Promise.all([
    db.echeanceProjet.updateMany({ where: { id: { in: echeancesRappelees.map((e) => e.id) } }, data: { rappelLe: aujourdHui } }),
    db.subventionProjet.updateMany({ where: { id: { in: subventionsRappelees } }, data: { rappelLe: aujourdHui } }),
  ]);
  return { envoye: true, rappels: n };
}
