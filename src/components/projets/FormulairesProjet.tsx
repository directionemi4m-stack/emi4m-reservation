"use client";

import { useActionState, useState } from "react";
import { useRouter } from "next/navigation";
import { IconPaperclip, IconPlus } from "@tabler/icons-react";
import {
  ajouterDocumentProjet,
  ajouterEcheance,
  ajouterVersement,
  creerProjet,
  enregistrerSubvention,
  modifierProjet,
  retirerDocumentProjet,
  type EtatAction,
} from "@/app/(app)/admin/projets/actions";
import { AjoutDocumentScan } from "@/components/documents/AjoutDocumentScan";
import { LIBELLE_STATUT, LIBELLE_SUBVENTION, LIBELLE_TYPE, STATUTS, STATUTS_SUBVENTION, TYPES } from "@/lib/projets";

const champClass =
  "rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm focus:border-brand-accent focus:outline-none focus:ring-2 focus:ring-brand-accent/30";
const etiquette = "flex flex-col gap-1 text-xs text-slate-600";
const boutonPrincipal = "rounded-md bg-brand-accent px-4 py-2 text-sm font-semibold text-white hover:bg-brand-accent/90 disabled:opacity-60";

export interface ProjetModifiable {
  id: string;
  titre: string;
  type: string;
  statut: string;
  partenaires: string;
  contact: string;
  debut: string;
  fin: string;
  depensesPrevues: string;
  recettesPrevues: string;
  notes: string;
}

const VIDE: ProjetModifiable = {
  id: "",
  titre: "",
  type: "ACTION_CULTURELLE",
  statut: "PREPARATION",
  partenaires: "",
  contact: "",
  debut: "",
  fin: "",
  depensesPrevues: "",
  recettesPrevues: "",
  notes: "",
};

// Fiche d'un projet : création (puis ouverture du projet) ou modification.
export function FicheProjet({ projet, onFini }: { projet?: ProjetModifiable; onFini?: () => void }) {
  const p = projet ?? VIDE;
  const router = useRouter();
  const [etat, action, enCours] = useActionState(async (prec: EtatAction, fd: FormData) => {
    const r = await (projet ? modifierProjet : creerProjet)(prec, fd);
    if (r.succes && r.id) router.push(`/admin/projets/${r.id}`);
    else if (r.succes) onFini?.();
    return r;
  }, { succes: true } as EtatAction);

  return (
    <form action={action} className="grid gap-3 sm:grid-cols-2">
      {projet && <input type="hidden" name="id" value={p.id} />}
      <label className={`${etiquette} sm:col-span-2`}>
        Nom du projet
        <input name="titre" required maxLength={120} defaultValue={p.titre} placeholder="Ex. Le Chantoir" className={champClass} />
      </label>
      <label className={etiquette}>
        Type
        <select name="type" defaultValue={p.type} className={champClass}>
          {TYPES.map((t) => (
            <option key={t} value={t}>
              {LIBELLE_TYPE[t]}
            </option>
          ))}
        </select>
      </label>
      <label className={etiquette}>
        Statut
        <select name="statut" defaultValue={p.statut} className={champClass}>
          {STATUTS.map((s) => (
            <option key={s} value={s}>
              {LIBELLE_STATUT[s]}
            </option>
          ))}
        </select>
      </label>
      <label className={etiquette}>
        Début
        <input type="date" name="debut" defaultValue={p.debut} className={champClass} />
      </label>
      <label className={etiquette}>
        Fin
        <input type="date" name="fin" defaultValue={p.fin} className={champClass} />
      </label>
      <label className={`${etiquette} sm:col-span-2`}>
        Partenaires
        <input name="partenaires" maxLength={300} defaultValue={p.partenaires} placeholder="Ex. Collège de Villard, Art'Muz" className={champClass} />
      </label>
      <label className={`${etiquette} sm:col-span-2`}>
        Contact référent
        <input name="contact" maxLength={300} defaultValue={p.contact} placeholder="Nom, téléphone, mail" className={champClass} />
      </label>
      <label className={etiquette}>
        Dépenses prévues (€)
        <input name="depensesPrevues" inputMode="decimal" defaultValue={p.depensesPrevues} placeholder="Ex. 3 000" className={champClass} />
      </label>
      <label className={etiquette}>
        Recettes prévues (€)
        <input name="recettesPrevues" inputMode="decimal" defaultValue={p.recettesPrevues} placeholder="Ex. 3 000" className={champClass} />
      </label>
      <label className={`${etiquette} sm:col-span-2`}>
        Notes
        <textarea name="notes" rows={4} maxLength={5000} defaultValue={p.notes} placeholder="Ce qui a été décidé, ce qu'il reste à faire…" className={champClass} />
      </label>
      <div className="flex items-center gap-3 sm:col-span-2">
        <button type="submit" aria-busy={enCours} disabled={enCours} className={boutonPrincipal}>
          {enCours ? "Enregistrement…" : projet ? "Enregistrer" : "Créer le projet"}
        </button>
        {onFini && (
          <button type="button" onClick={onFini} className="text-sm text-slate-500 hover:underline">
            Annuler
          </button>
        )}
        {etat.message && <p className={`text-sm ${etat.succes ? "text-status-dispo" : "text-status-occupee"}`}>{etat.message}</p>}
      </div>
    </form>
  );
}

// Bouton qui déplie la fiche pour la modifier.
export function ModifierProjet({ projet }: { projet: ProjetModifiable }) {
  const [ouvert, setOuvert] = useState(false);
  if (!ouvert) {
    return (
      <button type="button" onClick={() => setOuvert(true)} className="text-sm font-medium text-brand-accent hover:underline">
        Modifier la fiche
      </button>
    );
  }
  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
      <FicheProjet projet={projet} onFini={() => setOuvert(false)} />
    </div>
  );
}

export function NouveauProjet() {
  const [ouvert, setOuvert] = useState(false);
  if (!ouvert) {
    return (
      <button type="button" onClick={() => setOuvert(true)} className={`${boutonPrincipal} flex w-fit items-center gap-1`}>
        <IconPlus size={16} aria-hidden /> Nouveau projet
      </button>
    );
  }
  return (
    <section className="flex flex-col gap-3 rounded-lg bg-white p-4 shadow-sm">
      <h2 className="text-sm font-semibold text-brand-slate">Nouveau projet</h2>
      <FicheProjet onFini={() => setOuvert(false)} />
    </section>
  );
}

// --- Documents ---

export interface DocumentVue {
  id: string;
  libelle: string;
  nomFichier: string;
  url: string;
  ajouteLe: string;
}

const LIBELLES_DOCUMENTS = [
  "Convention",
  "Compte rendu de réunion",
  "Dossier de demande de subvention",
  "Notification d'attribution",
  "Budget prévisionnel",
  "Bilan",
  "Courrier",
  "Programme",
  "Photos",
];

export function DocumentsProjet({ projetId, documents }: { projetId: string; documents: DocumentVue[] }) {
  const [ajout, setAjout] = useState(false);
  return (
    <div className="flex flex-col gap-2">
      {documents.length > 0 ? (
        <ul className="flex flex-col divide-y divide-slate-100">
          {documents.map((d) => (
            <li key={d.id} className="flex min-w-0 items-center justify-between gap-3 py-1.5 text-sm">
              <a href={d.url} target="_blank" rel="noreferrer" className="flex min-w-0 items-center gap-1.5 text-brand-accent hover:underline">
                <IconPaperclip size={15} aria-hidden className="shrink-0" />
                <span className="font-medium">{d.libelle}</span>
                <span className="truncate text-xs text-slate-400">{d.ajouteLe}</span>
              </a>
              <form
                action={retirerDocumentProjet}
                onSubmit={(e) => {
                  if (!window.confirm(`Retirer « ${d.libelle} » ? Le fichier part dans la corbeille du Drive (récupérable 30 jours).`)) e.preventDefault();
                }}
              >
                <input type="hidden" name="id" value={d.id} />
                <button type="submit" className="text-xs text-slate-400 hover:text-status-occupee">
                  Retirer
                </button>
              </form>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-slate-500">Aucun document pour l&apos;instant.</p>
      )}
      {ajout ? (
        <AjoutDocumentScan
          action={ajouterDocumentProjet}
          champs={{ projetId }}
          libelles={LIBELLES_DOCUMENTS}
          placeholder="Convention, compte rendu, courrier…"
          boutonEnvoi="Ajouter au projet"
          autreFichier
          onFini={() => setAjout(false)}
        />
      ) : (
        <button type="button" onClick={() => setAjout(true)} className="flex w-fit items-center gap-1 text-sm font-medium text-brand-accent hover:underline">
          <IconPaperclip size={15} aria-hidden /> Ajouter un document
        </button>
      )}
    </div>
  );
}

// --- Subventions ---

export interface SubventionModifiable {
  id: string;
  financeur: string;
  dispositif: string;
  statut: string;
  dateLimite: string;
  deposeeLe: string;
  demande: string;
  decideeLe: string;
  accorde: string;
  bilanAvant: string;
  bilanRenduLe: string;
  notes: string;
}

export function FormulaireSubvention({ projetId, subvention, onFini }: { projetId: string; subvention?: SubventionModifiable; onFini: () => void }) {
  const s = subvention;
  const [statut, setStatut] = useState(s?.statut ?? "A_DEPOSER");
  const [etat, action, enCours] = useActionState(async (prec: EtatAction, fd: FormData) => {
    const r = await enregistrerSubvention(prec, fd);
    if (r.succes) onFini();
    return r;
  }, { succes: true } as EtatAction);
  const apresDepot = statut !== "A_DEPOSER";
  const accordee = statut === "ACCORDEE";

  return (
    <form action={action} className="grid gap-3 rounded-md border border-slate-200 bg-slate-50 p-3 sm:grid-cols-2">
      <input type="hidden" name="projetId" value={projetId} />
      {s && <input type="hidden" name="id" value={s.id} />}
      <label className={etiquette}>
        Financeur
        <input name="financeur" required maxLength={120} defaultValue={s?.financeur} placeholder="Ex. Département de l'Isère" className={champClass} />
      </label>
      <label className={etiquette}>
        Dispositif ou appel à projets
        <input name="dispositif" maxLength={200} defaultValue={s?.dispositif} placeholder="Facultatif" className={champClass} />
      </label>
      <label className={etiquette}>
        Où en est-on ?
        <select name="statut" value={statut} onChange={(e) => setStatut(e.target.value)} className={champClass}>
          {STATUTS_SUBVENTION.map((x) => (
            <option key={x} value={x}>
              {LIBELLE_SUBVENTION[x]}
            </option>
          ))}
        </select>
      </label>
      <label className={etiquette}>
        Montant demandé (€)
        <input name="demande" inputMode="decimal" defaultValue={s?.demande} placeholder="Ex. 2 000" className={champClass} />
      </label>
      <label className={etiquette}>
        Date limite de dépôt
        <input type="date" name="dateLimite" defaultValue={s?.dateLimite} className={champClass} />
      </label>
      {apresDepot && (
        <label className={etiquette}>
          Déposé le
          <input type="date" name="deposeeLe" defaultValue={s?.deposeeLe} className={champClass} />
        </label>
      )}
      {(accordee || statut === "REFUSEE") && (
        <label className={etiquette}>
          Décision reçue le
          <input type="date" name="decideeLe" defaultValue={s?.decideeLe} className={champClass} />
        </label>
      )}
      {accordee && (
        <>
          <label className={etiquette}>
            Montant accordé (€)
            <input name="accorde" inputMode="decimal" defaultValue={s?.accorde} placeholder="Ex. 1 500" className={champClass} />
          </label>
          <label className={etiquette}>
            Bilan à rendre avant le
            <input type="date" name="bilanAvant" defaultValue={s?.bilanAvant} className={champClass} />
          </label>
          <label className={etiquette}>
            Bilan rendu le
            <input type="date" name="bilanRenduLe" defaultValue={s?.bilanRenduLe} className={champClass} />
          </label>
        </>
      )}
      {/* Les champs masqués gardent leur valeur enregistrée. */}
      {!apresDepot && s?.deposeeLe && <input type="hidden" name="deposeeLe" value={s.deposeeLe} />}
      {!(accordee || statut === "REFUSEE") && s?.decideeLe && <input type="hidden" name="decideeLe" value={s.decideeLe} />}
      {!accordee && (
        <>
          {s?.accorde && <input type="hidden" name="accorde" value={s.accorde} />}
          {s?.bilanAvant && <input type="hidden" name="bilanAvant" value={s.bilanAvant} />}
          {s?.bilanRenduLe && <input type="hidden" name="bilanRenduLe" value={s.bilanRenduLe} />}
        </>
      )}
      <label className={`${etiquette} sm:col-span-2`}>
        Notes
        <textarea name="notes" rows={2} maxLength={2000} defaultValue={s?.notes} placeholder="Pièces demandées, interlocuteur, conditions…" className={champClass} />
      </label>
      <div className="flex items-center gap-3 sm:col-span-2">
        <button type="submit" aria-busy={enCours} disabled={enCours} className={boutonPrincipal}>
          {enCours ? "Enregistrement…" : "Enregistrer"}
        </button>
        <button type="button" onClick={onFini} className="text-sm text-slate-500 hover:underline">
          Annuler
        </button>
        {etat.message && !etat.succes && <p className="text-sm text-status-occupee">{etat.message}</p>}
      </div>
    </form>
  );
}

export function NouvelleSubvention({ projetId }: { projetId: string }) {
  const [ouvert, setOuvert] = useState(false);
  if (ouvert) return <FormulaireSubvention projetId={projetId} onFini={() => setOuvert(false)} />;
  return (
    <button type="button" onClick={() => setOuvert(true)} className="flex w-fit items-center gap-1 text-sm font-medium text-brand-accent hover:underline">
      <IconPlus size={15} aria-hidden /> Ajouter une subvention
    </button>
  );
}

export function ModifierSubvention({ projetId, subvention }: { projetId: string; subvention: SubventionModifiable }) {
  const [ouvert, setOuvert] = useState(false);
  if (ouvert) return <FormulaireSubvention projetId={projetId} subvention={subvention} onFini={() => setOuvert(false)} />;
  return (
    <button type="button" onClick={() => setOuvert(true)} className="text-xs font-medium text-brand-accent hover:underline">
      Modifier
    </button>
  );
}

export function NouveauVersement({ subventionId, aujourdHui }: { subventionId: string; aujourdHui: string }) {
  const [ouvert, setOuvert] = useState(false);
  const [etat, action, enCours] = useActionState(async (prec: EtatAction, fd: FormData) => {
    const r = await ajouterVersement(prec, fd);
    if (r.succes) setOuvert(false);
    return r;
  }, { succes: true } as EtatAction);
  if (!ouvert) {
    return (
      <button type="button" onClick={() => setOuvert(true)} className="text-xs font-medium text-brand-accent hover:underline">
        + Versement reçu
      </button>
    );
  }
  return (
    <form action={action} className="flex flex-wrap items-end gap-2 rounded-md bg-slate-50 p-2">
      <input type="hidden" name="subventionId" value={subventionId} />
      <label className={etiquette}>
        Date
        <input type="date" name="date" required defaultValue={aujourdHui} className={champClass} />
      </label>
      <label className={etiquette}>
        Montant (€)
        <input name="montant" required inputMode="decimal" placeholder="Ex. 750" className={`${champClass} w-28`} />
      </label>
      <label className={etiquette}>
        Libellé
        <input name="libelle" maxLength={80} list="libelles-versement" placeholder="Acompte, solde…" className={`${champClass} w-36`} />
        <datalist id="libelles-versement">
          <option value="Acompte" />
          <option value="Solde" />
          <option value="Versement unique" />
        </datalist>
      </label>
      <button type="submit" aria-busy={enCours} disabled={enCours} className="rounded-md bg-brand-accent px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-60">
        {enCours ? "…" : "Enregistrer"}
      </button>
      <button type="button" onClick={() => setOuvert(false)} className="text-xs text-slate-500 hover:underline">
        Annuler
      </button>
      {etat.message && !etat.succes && <p className="w-full text-xs text-status-occupee">{etat.message}</p>}
    </form>
  );
}

// Nouvelle échéance libre : ce qu'il faut faire, et pour quand.
export function NouvelleEcheance({ projetId }: { projetId: string }) {
  const [ouvert, setOuvert] = useState(false);
  const [etat, action, enCours] = useActionState(async (prec: EtatAction, fd: FormData) => {
    const r = await ajouterEcheance(prec, fd);
    if (r.succes) setOuvert(false);
    return r;
  }, { succes: true } as EtatAction);
  if (!ouvert) {
    return (
      <button type="button" onClick={() => setOuvert(true)} className="flex w-fit items-center gap-1 text-sm font-medium text-brand-accent hover:underline">
        <IconPlus size={16} aria-hidden /> Ajouter une échéance
      </button>
    );
  }
  return (
    <form action={action} className="flex flex-wrap items-end gap-2 rounded-md bg-slate-50 p-2">
      <input type="hidden" name="projetId" value={projetId} />
      <label className={`${etiquette} min-w-48 flex-1`}>
        À faire
        <input name="libelle" required maxLength={120} autoFocus placeholder="Ex. Envoyer la convention signée au collège" className={champClass} />
      </label>
      <label className={etiquette}>
        Pour le
        <input type="date" name="date" required className={champClass} />
      </label>
      <button type="submit" aria-busy={enCours} disabled={enCours} className="rounded-md bg-brand-accent px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-60">
        {enCours ? "…" : "Ajouter"}
      </button>
      <button type="button" onClick={() => setOuvert(false)} className="text-xs text-slate-500 hover:underline">
        Annuler
      </button>
      {etat.message && !etat.succes && <p className="w-full text-xs text-status-occupee">{etat.message}</p>}
    </form>
  );
}

// Formulaire de suppression avec confirmation.
export function FormConfirme({
  action,
  champs,
  confirmation,
  children,
  className = "text-xs text-slate-400 hover:text-status-occupee",
}: {
  action: (fd: FormData) => Promise<void>;
  champs: Record<string, string>;
  confirmation: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <form action={action} onSubmit={(e) => { if (!window.confirm(confirmation)) e.preventDefault(); }}>
      {Object.entries(champs).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      <button type="submit" className={className}>
        {children}
      </button>
    </form>
  );
}
