"use client";

import { useState } from "react";
import { IconPlus } from "@tabler/icons-react";
import { ajouterCompteRendu, modifierCompteRendu, retirerCompteRendu } from "@/app/(app)/comptes-rendus/actions";
import { ChoixScan } from "@/components/achats/ChoixScan";
import { FormSante } from "@/components/sante/FormSante";
import { EXTENSIONS_BUREAU, TITRE_MAX, TYPES_COMPTE_RENDU } from "@/lib/comptesRendus";
import { anneeScolaireDebut, libelleAnneeScolaire } from "@/lib/fraisRecap";

const champClass =
  "rounded-md border border-slate-300 bg-white px-3 py-2 text-sm focus:border-brand-accent focus:outline-none focus:ring-2 focus:ring-brand-accent/30";
const etiquette = "flex flex-col gap-1 text-xs font-medium text-slate-600";

export interface FicheCompteRendu {
  id: string;
  type: string;
  titre: string;
  date: string; // AAAA-MM-JJ
  annee: number;
  copieDrive: boolean;
}

// L'année scolaire suit la date, mais reste modifiable : un bilan écrit en septembre porte
// souvent sur l'année qui vient de finir.
function Champs({ fiche, aujourdHui }: { fiche?: FicheCompteRendu; aujourdHui: string }) {
  const [date, setDate] = useState(fiche?.date ?? aujourdHui);
  const [type, setType] = useState<string>(fiche?.type ?? TYPES_COMPTE_RENDU[0].valeur);
  const pourTous = TYPES_COMPTE_RENDU.find((t) => t.valeur === type)?.pourTous ?? true;
  const [choix, setChoix] = useState<number | null>(fiche?.annee ?? null);
  const courante = anneeScolaireDebut(new Date(`${aujourdHui}T00:00:00.000Z`));
  const deLaDate = /^\d{4}-\d{2}-\d{2}$/.test(date) ? anneeScolaireDebut(new Date(`${date}T00:00:00.000Z`)) : courante;
  const annee = choix ?? deLaDate;
  const annees = [...new Set([...Array.from({ length: 16 }, (_, i) => courante + 1 - i), annee])].filter((a) => a >= 1980).sort((a, b) => b - a);
  return (
    <>
      <label className={etiquette}>
        Type
        <select name="type" value={type} onChange={(e) => setType(e.target.value)} className={champClass}>
          {TYPES_COMPTE_RENDU.map((t) => (
            <option key={t.valeur} value={t.valeur}>
              {t.label}
            </option>
          ))}
        </select>
        <span className={pourTous ? "text-xs font-normal text-slate-500" : "text-xs font-normal text-status-occupee"}>
          {pourTous ? "Tous les salariés pourront le lire." : "Réservé à la direction : les salariés ne le verront pas."}
        </span>
      </label>
      <label className={etiquette}>
        Titre
        <input name="titre" required maxLength={TITRE_MAX} defaultValue={fiche?.titre} placeholder="Le Chantoir, réunion de rentrée…" className={champClass} />
      </label>
      <label className={etiquette}>
        Date de la réunion ou du bilan
        <input type="date" name="date" required value={date} onChange={(e) => setDate(e.target.value)} className={champClass} />
      </label>
      <label className={etiquette}>
        Année scolaire
        <select name="annee" value={annee} onChange={(e) => setChoix(Number(e.target.value))} className={champClass}>
          {annees.map((a) => (
            <option key={a} value={a}>
              {libelleAnneeScolaire(a)}
            </option>
          ))}
        </select>
      </label>
    </>
  );
}

export function AjoutCompteRendu({ aujourdHui }: { aujourdHui: string }) {
  const [ouvert, setOuvert] = useState(false);
  if (!ouvert)
    return (
      <button type="button" onClick={() => setOuvert(true)} className="flex w-fit items-center gap-1.5 rounded-md bg-brand-accent px-4 py-2 text-sm font-semibold text-white hover:bg-brand-accent/90">
        <IconPlus size={16} aria-hidden /> Ajouter un document
      </button>
    );
  return (
    <section className="flex flex-col gap-3 rounded-lg bg-white p-4 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-brand-slate">Ajouter un document</h2>
          <p className="text-xs text-slate-500">Qui le verra dépend du type choisi.</p>
        </div>
        <button type="button" onClick={() => setOuvert(false)} className="text-xs text-slate-500 underline">
          Fermer
        </button>
      </div>
      <FormSante action={ajouterCompteRendu} libelle="Mettre en ligne" enCours="Envoi…" vider className="grid gap-3 sm:grid-cols-2">
        <Champs aujourdHui={aujourdHui} />
        <div className="sm:col-span-2">
          <ChoixScan libelle="Document (10 Mo au plus)" autres={EXTENSIONS_BUREAU.map((e) => `.${e}`).join(",")} />
        </div>
      </FormSante>
    </section>
  );
}

export function GererCompteRendu({ fiche, aujourdHui }: { fiche: FicheCompteRendu; aujourdHui: string }) {
  return (
    <details className="w-full">
      <summary className="w-fit cursor-pointer text-xs text-slate-500 hover:text-brand-accent">
        Modifier{!fiche.copieDrive && " (pas encore de copie dans le Drive : enregistrez pour réessayer)"}
      </summary>
      <div className="mt-2 flex flex-col gap-3 rounded-md border border-slate-200 bg-slate-50 p-3">
        <FormSante action={modifierCompteRendu} libelle="Enregistrer" secondaire className="grid gap-3 sm:grid-cols-2">
          <input type="hidden" name="id" value={fiche.id} />
          <Champs fiche={fiche} aujourdHui={aujourdHui} />
        </FormSante>
        <form
          action={retirerCompteRendu}
          onSubmit={(e) => {
            const suite = fiche.copieDrive ? "Sa copie part dans la corbeille du Drive (récupérable 30 jours)." : "Il n'a pas de copie dans le Drive : il sera supprimé définitivement.";
            if (!window.confirm(`Retirer « ${fiche.titre} » ? Il ne sera plus dans l'appli. ${suite}`)) e.preventDefault();
          }}
        >
          <input type="hidden" name="id" value={fiche.id} />
          <button type="submit" className="text-xs text-slate-500 underline hover:text-status-occupee">
            Retirer ce document
          </button>
        </form>
      </div>
    </details>
  );
}
