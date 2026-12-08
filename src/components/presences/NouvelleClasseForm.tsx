"use client";

import { useActionState, useMemo, useState } from "react";
import { creerClasse, type EtatAction } from "@/app/(app)/presences/actions";
import { JOURS_SEMAINE_OPTIONS } from "@/lib/joursSemaine";
import { estDisciplineEnsemble } from "@/lib/agendaEnsemble";

const EMOJIS = ["🎺", "🎻", "🎹", "🥁", "🎸", "🎷", "🪈", "🎤", "🪕", "🎼"];

const etatInitial: EtatAction = { succes: true };

const INDEX_JOUR: Record<string, number> = {
  LUNDI: 0,
  MARDI: 1,
  MERCREDI: 2,
  JEUDI: 3,
  VENDREDI: 4,
  SAMEDI: 5,
  DIMANCHE: 6,
};

// Duplique volontairement lib/presences.ts#premiereOccurrence (pure, mais ce fichier-là
// importe lib/planning.ts qui importe lib/db.ts — pas question d'embarquer pg/pool côté
// client juste pour un petit calcul de date).
function premiereOccurrence(jourSemaine: string, apartirDeStr: string): Date | null {
  if (!jourSemaine || !apartirDeStr) return null;
  const date = new Date(`${apartirDeStr}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime())) return null;
  const actuel = (date.getUTCDay() + 6) % 7;
  const decalage = (INDEX_JOUR[jourSemaine] - actuel + 7) % 7;
  date.setUTCDate(date.getUTCDate() + decalage);
  return date;
}

const champClass =
  "rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-brand-accent focus:outline-none focus:ring-2 focus:ring-brand-accent/30";

interface Lieu {
  id: string;
  nom: string;
}
interface Niveau {
  id: string;
  nom: string;
}
interface Discipline {
  id: string;
  nom: string;
  type: "INSTRUMENT" | "FM";
}

export function NouvelleClasseForm({
  lieux,
  niveaux,
  disciplines,
}: {
  lieux: Lieu[];
  niveaux: Niveau[];
  disciplines: Discipline[];
}) {
  const [etat, action, enCours] = useActionState(creerClasse, etatInitial);
  const [disciplineId, setDisciplineId] = useState("");
  const [emoji, setEmoji] = useState(EMOJIS[0]);
  const aujourdHui = new Date().toISOString().slice(0, 10);
  const [dateDebut, setDateDebut] = useState(aujourdHui);
  const [jourSemaine, setJourSemaine] = useState("");
  const [commencerPlusTard, setCommencerPlusTard] = useState(false);
  // Ensemble : proposé coché pour la chorale, les orchestres, les ensembles et ateliers.
  const [agendaChoisi, setAgendaChoisi] = useState<boolean | null>(null);
  // Le jour de la semaine pilote désormais la génération des dates : la date saisie
  // n'a plus besoin d'être elle-même ce jour-là, on affiche la 1ère séance réelle
  // calculée pour que ce soit vérifiable avant de valider.
  const premiereSeance = premiereOccurrence(jourSemaine, dateDebut);

  const discipline = useMemo(
    () => disciplines.find((d) => d.id === disciplineId) ?? null,
    [disciplines, disciplineId]
  );
  const estFM = discipline?.type === "FM";
  const agendaLibre = agendaChoisi ?? (discipline ? estDisciplineEnsemble(discipline.nom) : false);

  return (
    <form action={action} className="flex flex-col gap-4 rounded-lg bg-white p-6 shadow-sm">
      <input type="hidden" name="emoji" value={estFM ? "🎼" : emoji} />

      <label className="flex flex-col gap-1 text-sm font-medium text-slate-700">
        Discipline
        <select
          name="disciplineId"
          required
          value={disciplineId}
          onChange={(e) => setDisciplineId(e.target.value)}
          className={champClass}
        >
          <option value="" disabled>
            Choisir une discipline…
          </option>
          {disciplines.map((d) => (
            <option key={d.id} value={d.id}>
              {d.nom}
            </option>
          ))}
        </select>
      </label>

      {discipline && !estFM && (
        <div className="flex flex-col gap-1 text-sm font-medium text-slate-700">
          Icône
          <div className="flex flex-wrap gap-2">
            {EMOJIS.map((e) => (
              <button
                key={e}
                type="button"
                onClick={() => setEmoji(e)}
                className={`rounded-md border px-2.5 py-1.5 text-lg ${
                  emoji === e ? "border-brand-accent bg-brand-accent/10" : "border-slate-300"
                }`}
              >
                {e}
              </button>
            ))}
          </div>
        </div>
      )}

      {estFM && (
        <>
          <label className="flex flex-col gap-1 text-sm font-medium text-slate-700">
            Niveau
            <select name="niveauFMId" required defaultValue="" className={champClass}>
              <option value="" disabled>
                Choisir un niveau…
              </option>
              {niveaux.map((n) => (
                <option key={n.id} value={n.id}>
                  {n.nom}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm font-medium text-slate-700">
            Lieu
            <select name="lieuId" defaultValue="" className={champClass}>
              <option value="">—</option>
              {lieux.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.nom}
                </option>
              ))}
            </select>
          </label>
        </>
      )}

      <label className="flex flex-col gap-1 text-sm font-medium text-slate-700">
        Jour de la semaine
        <select
          name="jourSemaine"
          required
          value={jourSemaine}
          onChange={(e) => setJourSemaine(e.target.value)}
          className={champClass}
        >
          <option value="" disabled>
            Choisir un jour…
          </option>
          {JOURS_SEMAINE_OPTIONS.map((j) => (
            <option key={j.valeur} value={j.valeur}>
              {j.label}
            </option>
          ))}
        </select>
      </label>

      <label className="flex flex-col gap-1 text-sm font-medium text-slate-700">
        Horaire, salle… (facultatif)
        <input type="text" name="jour" placeholder="Ex. 17h - 17h45, 5ème CHAM" className={champClass} />
      </label>

      {commencerPlusTard ? (
        <label className="flex flex-col gap-1 text-sm font-medium text-slate-700">
          Rentrée (à partir du)
          <input
            type="date"
            name="dateDebut"
            required
            value={dateDebut}
            onChange={(e) => setDateDebut(e.target.value)}
            className={champClass}
          />
        </label>
      ) : (
        <>
          <input type="hidden" name="dateDebut" value={aujourdHui} />
          <button
            type="button"
            onClick={() => setCommencerPlusTard(true)}
            className="self-start text-xs font-medium text-brand-accent hover:underline"
          >
            Commencer plus tard qu&apos;aujourd&apos;hui…
          </button>
        </>
      )}
      <label className="flex items-start gap-2 rounded-md bg-slate-50 p-3 text-sm text-slate-700">
        <input
          type="checkbox"
          name="agendaLibre"
          checked={agendaLibre}
          onChange={(e) => setAgendaChoisi(e.target.checked)}
          className="mt-0.5 h-4 w-4 accent-brand-accent"
        />
        <span>
          <strong>Ensemble : agenda à la carte</strong>
          <span className="block text-xs text-slate-500">
            Chorale, orchestre, atelier… : pas de séance chaque semaine, vous cochez vos dates de l&apos;année sur un calendrier.
          </span>
        </span>
      </label>

      {premiereSeance && !agendaLibre && (
        <span className="text-xs font-normal text-brand-accent">
          → 1ère séance :{" "}
          {premiereSeance.toLocaleDateString("fr-FR", {
            weekday: "long",
            day: "numeric",
            month: "long",
            timeZone: "UTC",
          })}
        </span>
      )}
      <p className="text-xs text-slate-400">
        {agendaLibre
          ? "Après la création, le calendrier de l'année s'ouvre pour cocher vos dates."
          : "30 séances générées automatiquement (une par semaine, même jour), vacances scolaires (zone A) exclues."}
      </p>

      {etat.message && <p className="text-sm text-status-occupee">{etat.message}</p>}

      <button
        type="submit"
        aria-busy={enCours}
        disabled={enCours}
        className="self-start rounded-md bg-brand-accent px-4 py-2 text-sm font-semibold text-white transition hover:bg-brand-accent/90 disabled:opacity-60"
      >
        {enCours ? "Création…" : "Créer le cours"}
      </button>
    </form>
  );
}
