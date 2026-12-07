import { IconDownload, IconExternalLink, IconFileTypePdf, IconTrash } from "@tabler/icons-react";
import { db } from "@/lib/db";
import { lienDossierPaie } from "@/lib/drive";
import { cleMois, libelleMois, libelleMoisMaj, lireCleMois, moisPrecedent, parAnnee } from "@/lib/paie";
import { salariesPaie } from "@/lib/paieServeur";
import { ImportBulletins } from "@/components/paie/ImportBulletins";
import { Attribution, BoutonEnvoi } from "@/components/paie/ActionsBulletin";
import { ChoixVue } from "@/components/paie/ChoixVue";
import { supprimerBulletin } from "./actions";

const jour = (d: Date) => d.toLocaleDateString("fr-FR", { day: "numeric", month: "short", timeZone: "Europe/Paris" });
const champs = { id: true, mois: true, nom: true, prenom: true, salarieId: true, pages: true, source: true, driveUrl: true, envoyeLe: true, envoyeA: true, salarie: { select: { email: true } } } as const;

// Bulletins de paie : import des PDF du cabinet, archive par mois et par salarié, envoi par mail.
export default async function PaiePage({ searchParams }: { searchParams: Promise<{ mois?: string; salarie?: string; ancien?: string }> }) {
  const sp = await searchParams;
  const [salaries, aAttribuer, moisDispo, anciens, lienDrive] = await Promise.all([
    salariesPaie(),
    db.bulletinPaie.findMany({ where: { OR: [{ nom: null }, { mois: null }] }, orderBy: { creeLe: "desc" }, select: champs }),
    db.bulletinPaie.findMany({ where: { mois: { not: null }, nom: { not: null } }, distinct: ["mois"], orderBy: { mois: "desc" }, select: { mois: true } }),
    // Anciens salariés sans compte dans l'appli : rangés au nom lu sur leurs bulletins.
    db.bulletinPaie.findMany({ where: { salarieId: null, nom: { not: null }, mois: { not: null } }, distinct: ["nom", "prenom"], orderBy: [{ nom: "asc" }, { prenom: "asc" }], select: { nom: true, prenom: true } }),
    lienDossierPaie().catch(() => null),
  ]);
  const listeSalaries = salaries.map((s) => ({ id: s.id, nom: `${s.nom.toUpperCase()} ${s.prenom}${s.actif ? "" : " (ancien)"}` }));
  const requeteAncien = (a: { nom: string | null; prenom: string | null }) => `ancien=${encodeURIComponent(`${a.nom}|${a.prenom ?? ""}`)}`;
  const personnes = [
    ...listeSalaries.map((s) => ({ requete: `salarie=${s.id}`, nom: s.nom })),
    ...anciens.map((a) => ({ requete: requeteAncien(a), nom: `${a.nom!.toUpperCase()} ${a.prenom ?? ""} (ancien, sans compte)` })),
  ].sort((a, b) => a.nom.localeCompare(b.nom, "fr"));
  const salarie = sp.salarie ? salaries.find((s) => s.id === sp.salarie) : undefined;
  const [ancienNom, ancienPrenom] = (sp.ancien ?? "").split("|");
  const ancien = !salarie && ancienNom ? { nom: ancienNom, prenom: ancienPrenom ?? "" } : undefined;
  const mois = salarie || ancien ? null : (lireCleMois(sp.mois) ?? moisDispo[0]?.mois ?? null);

  const bulletins = salarie
    ? await db.bulletinPaie.findMany({ where: { salarieId: salarie.id, mois: { not: null } }, orderBy: { mois: "desc" }, select: champs })
    : ancien
      ? await db.bulletinPaie.findMany({ where: { salarieId: null, nom: ancien.nom, prenom: ancien.prenom, mois: { not: null } }, orderBy: { mois: "desc" }, select: champs })
      : mois
        ? await db.bulletinPaie.findMany({ where: { mois, nom: { not: null } }, orderBy: [{ nom: "asc" }, { prenom: "asc" }], select: champs })
        : [];
  const sansBulletin = mois ? salaries.filter((s) => s.actif && !bulletins.some((b) => b.salarieId === s.id)) : [];

  const ligne = (b: (typeof bulletins)[number], titre: string) => (
    <li key={b.id} className="flex flex-col gap-2 py-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="text-sm text-slate-800">{titre}</p>
          <p className="text-xs text-slate-500">
            {b.pages} page{b.pages > 1 ? "s" : ""}
            {b.envoyeLe && ` · envoyé le ${jour(b.envoyeLe)} à ${b.envoyeA}`}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <a href={`/api/paie/${b.id}`} target="_blank" rel="noopener" className="inline-flex items-center gap-1 rounded-md border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50">
            <IconFileTypePdf size={14} aria-hidden /> PDF
          </a>
          {b.driveUrl && (
            <a href={b.driveUrl} target="_blank" rel="noopener" className="inline-flex items-center gap-1 text-xs text-brand-accent hover:underline">
              <IconExternalLink size={13} aria-hidden /> Drive
            </a>
          )}
          {b.salarie?.email && b.mois && <BoutonEnvoi id={b.id} destinataire={`${b.prenom} ${b.nom} (${b.salarie.email})`} libelleMois={libelleMois(b.mois)} dejaEnvoye={!!b.envoyeLe} />}
        </div>
      </div>
      <details className="text-xs text-slate-500">
        <summary className="cursor-pointer hover:text-slate-700">Corriger ou retirer</summary>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <Attribution id={b.id} salaries={listeSalaries} salarieId={b.salarieId} mois={b.mois ? cleMois(b.mois) : ""} libelle="Corriger" />
          <form action={supprimerBulletin}>
            <input type="hidden" name="id" value={b.id} />
            <button type="submit" className="inline-flex items-center gap-1 px-1 text-xs text-slate-400 hover:text-status-occupee">
              <IconTrash size={13} aria-hidden /> Retirer de l&apos;archive
            </button>
          </form>
        </div>
      </details>
    </li>
  );

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-brand-slate">Bulletins de paie</h1>
          <p className="text-sm text-slate-500">L&apos;archive de tous les bulletins. Chaque salarié retrouve les siens dans « Mes bulletins de paie ».</p>
        </div>
        {lienDrive && (
          <a href={lienDrive} target="_blank" rel="noopener" className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-50">
            <IconExternalLink size={15} aria-hidden /> Dossier Drive
          </a>
        )}
      </div>

      <ImportBulletins moisParDefaut={cleMois(moisPrecedent(new Date()))} />

      {aAttribuer.length > 0 && (
        <section className="rounded-lg border-2 border-status-attente/50 bg-white p-4 shadow-sm">
          <h2 className="text-sm font-semibold text-brand-slate">À attribuer ({aAttribuer.length})</h2>
          <p className="text-xs text-slate-500">Ouvrez le PDF, puis indiquez le salarié et le mois.</p>
          <ul className="mt-2 flex flex-col divide-y divide-slate-100">
            {aAttribuer.map((b) => (
              <li key={b.id} className="flex flex-col gap-2 py-2">
                <div className="flex flex-wrap items-center gap-2">
                  <a href={`/api/paie/${b.id}`} target="_blank" rel="noopener" className="inline-flex items-center gap-1 rounded-md border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50">
                    <IconFileTypePdf size={14} aria-hidden /> PDF
                  </a>
                  <span className="text-xs text-slate-500">
                    {b.source} · {b.pages} page{b.pages > 1 ? "s" : ""}
                  </span>
                  <form action={supprimerBulletin}>
                    <input type="hidden" name="id" value={b.id} />
                    <button type="submit" className="inline-flex items-center gap-1 px-1 text-xs text-slate-400 hover:text-status-occupee">
                      <IconTrash size={13} aria-hidden /> Retirer
                    </button>
                  </form>
                </div>
                <Attribution id={b.id} salaries={listeSalaries} salarieId={b.salarieId} mois={b.mois ? cleMois(b.mois) : ""} />
              </li>
            ))}
          </ul>
        </section>
      )}

      <ChoixVue
        mois={moisDispo.map((m) => ({ cle: cleMois(m.mois!), libelle: libelleMoisMaj(m.mois!) }))}
        personnes={personnes}
        moisChoisi={mois ? cleMois(mois) : ""}
        personneChoisie={salarie ? `salarie=${salarie.id}` : ancien ? requeteAncien(ancien) : ""}
      />

      {mois && (
        <section className="rounded-lg bg-white p-4 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-brand-slate">
              {libelleMoisMaj(mois)} · {bulletins.length} bulletin{bulletins.length > 1 ? "s" : ""}
            </h2>
            {bulletins.length > 0 && (
              <a href={`/api/paie/mois/${cleMois(mois)}`} className="inline-flex items-center gap-1 rounded-md border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50">
                <IconDownload size={14} aria-hidden /> Tout le mois (ZIP)
              </a>
            )}
          </div>
          <ul className="mt-2 flex flex-col divide-y divide-slate-100">{bulletins.map((b) => ligne(b, `${b.nom?.toUpperCase()} ${b.prenom ?? ""}${b.salarieId ? "" : " (ancien, sans compte)"}`))}</ul>
          {sansBulletin.length > 0 && bulletins.length > 0 && (
            <p className="mt-2 text-xs text-slate-500">Sans bulletin ce mois-ci : {sansBulletin.map((s) => `${s.prenom} ${s.nom}`).join(", ")}.</p>
          )}
        </section>
      )}

      {(salarie || ancien) && (
        <section className="rounded-lg bg-white p-4 shadow-sm">
          <h2 className="text-base font-semibold text-brand-slate">
            {(salarie ?? ancien)!.nom.toUpperCase()} {(salarie ?? ancien)!.prenom} · {bulletins.length} bulletin{bulletins.length > 1 ? "s" : ""}
          </h2>
          {ancien && <p className="text-xs text-slate-500">Ancien salarié sans compte dans l&apos;appli.</p>}
          {parAnnee(bulletins).map(([annee, liste]) => (
            <div key={annee} className="mt-3">
              <h3 className="text-xs font-semibold uppercase text-slate-500">{annee}</h3>
              <ul className="flex flex-col divide-y divide-slate-100">{liste.map((b) => ligne(b, libelleMoisMaj(b.mois!)))}</ul>
            </div>
          ))}
          {bulletins.length === 0 && <p className="mt-2 text-sm text-slate-500">Aucun bulletin pour l&apos;instant.</p>}
        </section>
      )}

      {!mois && !salarie && !ancien && aAttribuer.length === 0 && (
        <p className="rounded-lg bg-white p-4 text-sm text-slate-500 shadow-sm">Aucun bulletin pour l&apos;instant : importez les PDF reçus du cabinet.</p>
      )}
    </div>
  );
}
