import Link from "next/link";
import { IconAlertTriangle, IconChevronRight, IconFileTypePdf } from "@tabler/icons-react";
import { db } from "@/lib/db";
import { profsSansFiche } from "@/lib/santeTravailServeur";
import { aujourdHuiUTC, champsEcheances, echeancesDe, parametresRH } from "@/lib/rhServeur";
import { ajouterJours, COULEUR_ETAT_RH, ecart, echeanceVisible, etatRH, LIBELLE_ETAT_RH, LIBELLE_TYPE_ABSENCE, type TypeAbsence } from "@/lib/rh";
import { champClass, FormSante, libelleClass } from "@/components/sante/FormSante";
import { importerProfs } from "@/app/(app)/admin/sante/actions";
import { ajouterAnciensDepuisPaie, enregistrerCabinet } from "./actions";

const jour = (d: Date) => d.toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

// Suivi du personnel : arrêts déposés à vérifier, dates à tenir, état de chaque salarié.
export default async function PersonnelPage() {
  const aujourdHui = aujourdHuiUTC();
  const [salaries, aValider, cabinet, sansFiche, anciensPaie] = await Promise.all([
    db.salarieSante.findMany({
      select: {
        ...champsEcheances,
        absences: { where: { statut: "VALIDEE", fin: { gte: ajouterJours(aujourdHui, -60) } }, select: { id: true, type: true, debut: true, fin: true, statut: true } },
      },
      orderBy: [{ nom: "asc" }, { prenom: "asc" }],
    }),
    db.absenceSalarie.findMany({
      where: { statut: "A_VALIDER" },
      orderBy: { creeLe: "asc" },
      select: { id: true, type: true, debut: true, fin: true, prolongation: true, nomFichier: true, salarie: { select: { id: true, prenom: true, nom: true } } },
    }),
    parametresRH(),
    profsSansFiche(),
    db.bulletinPaie.findMany({ where: { salarieId: null, nom: { not: null } }, distinct: ["nom", "prenom"], select: { nom: true, prenom: true } }),
  ]);

  const lignes = salaries.map((s) => {
    const etat = etatRH(s, s.absences.map((a) => ({ ...a, type: a.type as TypeAbsence })), s.depart, aujourdHui);
    const echeances = echeancesDe(s, aujourdHui).filter((e) => echeanceVisible(e, aujourdHui));
    return { s, etat, echeances };
  });
  const connus = new Set(salaries.map((s) => `${s.nom.toLowerCase()}|${s.prenom.toLowerCase()}`));
  const anciensSansFiche = anciensPaie.filter((a) => !connus.has(`${a.nom!.toLowerCase()}|${(a.prenom ?? "").toLowerCase()}`)).length;
  const actuels = lignes.filter((l) => l.etat.etat !== "PARTI");
  const partis = lignes.filter((l) => l.etat.etat === "PARTI");
  const aFaire = lignes
    .flatMap((l) => l.echeances)
    .sort((a, b) => (a.date?.getTime() ?? Infinity) - (b.date?.getTime() ?? Infinity));

  const ligneSalarie = ({ s, etat, echeances }: (typeof lignes)[number]) => (
    <li key={s.id}>
      <Link href={`/admin/rh/${s.id}`} className="flex items-center justify-between gap-3 py-2.5 hover:bg-slate-50">
        <div className="min-w-0">
          <p className="text-sm font-medium text-slate-800">
            {s.prenom} {s.nom}
          </p>
          <p className="text-xs text-slate-500">
            {[
              s.poste,
              etat.etat === "ABSENT" && etat.type && `${LIBELLE_TYPE_ABSENCE[etat.type].toLowerCase()} jusqu'au ${jour(etat.jusquAu!)}`,
              etat.etat === "PREAVIS" && `dernier jour le ${jour(etat.jusquAu!)}`,
              etat.etat === "PARTI" && etat.jusquAu && `parti le ${jour(etat.jusquAu)}`,
              echeances.length > 0 && `${echeances.length} chose${echeances.length > 1 ? "s" : ""} à faire`,
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>
        <span className="flex shrink-0 items-center gap-1">
          <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${COULEUR_ETAT_RH[etat.etat]}`}>{LIBELLE_ETAT_RH[etat.etat]}</span>
          <IconChevronRight size={16} className="text-slate-300" aria-hidden />
        </span>
      </Link>
    </li>
  );

  return (
    <>
      {aValider.length > 0 && (
        <section className="flex flex-col gap-2 rounded-lg border-l-4 border-status-attente bg-white p-4 shadow-sm">
          <h2 className="text-sm font-semibold text-brand-slate">Arrêts déposés par les salariés, à vérifier ({aValider.length})</h2>
          <ul className="flex flex-col divide-y divide-slate-100">
            {aValider.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <p className="text-sm text-slate-800">
                  <Link href={`/admin/rh/${a.salarie.id}`} className="font-medium text-brand-accent hover:underline">
                    {a.salarie.prenom} {a.salarie.nom}
                  </Link>{" "}
                  · {LIBELLE_TYPE_ABSENCE[a.type as TypeAbsence]}
                  {a.prolongation && " (prolongation)"} du {jour(a.debut)} au {jour(a.fin)}
                </p>
                {a.nomFichier && (
                  <a href={`/api/rh/absence/${a.id}`} target="_blank" rel="noopener" className="inline-flex items-center gap-1 rounded-md border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50">
                    <IconFileTypePdf size={14} aria-hidden /> Arrêt
                  </a>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {aFaire.length > 0 && (
        <section className="flex flex-col gap-2 rounded-lg bg-white p-4 shadow-sm">
          <h2 className="flex items-center gap-1.5 text-sm font-semibold text-brand-slate">
            <IconAlertTriangle size={16} className="text-status-attente" aria-hidden /> À faire ({aFaire.length})
          </h2>
          <ul className="flex flex-col gap-1.5 text-sm">
            {aFaire.map((e) => {
              const retard = e.date && ecart(aujourdHui, e.date) < 0;
              return (
                <li key={e.cle} className="flex gap-2">
                  <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${retard ? "bg-status-occupee" : e.date ? "bg-status-attente" : "bg-slate-300"}`} aria-hidden />
                  <span>
                    <Link href={`/admin/rh/${e.salarieId}`} className="font-medium text-brand-accent hover:underline">
                      {e.qui}
                    </Link>{" "}
                    : {e.texte}
                    {retard && <span className="text-status-occupee"> (dépassé)</span>}
                  </span>
                </li>
              );
            })}
          </ul>
          <p className="text-xs text-slate-500">Rappel par mail et notification au début de la période, 7 jours avant, la veille, puis chaque semaine une fois la date passée.</p>
        </section>
      )}

      <section className="flex flex-col gap-1 rounded-lg bg-white p-4 shadow-sm">
        <h2 className="text-sm font-semibold text-brand-slate">Salariés ({actuels.length})</h2>
        <ul className="flex flex-col divide-y divide-slate-100">{actuels.map(ligneSalarie)}</ul>
        {sansFiche.length > 0 && (
          <FormSante action={importerProfs} libelle={`Créer la fiche des ${sansFiche.length} profs qui n'en ont pas`} secondaire className="mt-2 flex flex-wrap items-center gap-2" />
        )}
        {partis.length > 0 && (
          <details className="mt-2">
            <summary className="cursor-pointer text-xs font-medium text-brand-accent">Anciens salariés ({partis.length})</summary>
            <ul className="flex flex-col divide-y divide-slate-100">{partis.map(ligneSalarie)}</ul>
          </details>
        )}
        {anciensSansFiche > 0 && (
          <div className="mt-2 border-t border-slate-100 pt-3">
            <p className="mb-2 text-xs text-slate-500">
              Le registre du personnel garde les anciens salariés 5 ans après leur départ. Les bulletins de paie en comptent {anciensSansFiche} sans fiche ici.
            </p>
            <FormSante action={ajouterAnciensDepuisPaie} libelle="Ajouter les anciens salariés des bulletins de paie" secondaire className="flex flex-wrap items-center gap-2" />
          </div>
        )}
      </section>

      <section className="flex flex-col gap-3 rounded-lg bg-white p-4 shadow-sm">
        <h2 className="text-sm font-semibold text-brand-slate">Cabinet de paie</h2>
        <p className="text-xs text-slate-500">Destinataire des mails préparés par l&apos;appli (arrêts de travail, départs), toujours relus par vous avant l&apos;envoi.</p>
        <FormSante action={enregistrerCabinet} libelle="Enregistrer" className="grid gap-3 sm:grid-cols-2">
          <label className={libelleClass}>
            Nom du cabinet
            <input name="cabinetNom" defaultValue={cabinet.cabinetNom ?? ""} className={champClass} />
          </label>
          <label className={libelleClass}>
            Adresse mail
            <input name="cabinetEmail" type="email" defaultValue={cabinet.cabinetEmail ?? ""} className={champClass} />
          </label>
        </FormSante>
      </section>
    </>
  );
}
