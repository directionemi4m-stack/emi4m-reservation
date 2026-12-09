"use client";

import { useEffect, useState } from "react";

const CLE_RECHARGE = "emi4m-recharge-version";

// Une page ouverte avant une mise à jour de l'appli : ses boutons visent l'ancienne version.
const versionPerimee = (e: unknown) => e instanceof Error && (e.name === "UnrecognizedActionError" || /was not found on the server/i.test(e.message));

// Erreur pendant l'affichage d'une page ou un envoi : un message clair au lieu d'un écran
// blanc. Si l'appli a été mise à jour entre-temps, la page se recharge d'elle-même (une fois).
export default function Erreur({ error, retry }: { error: unknown; retry: () => void }) {
  const perimee = versionPerimee(error);
  // Recharger d'office, sauf si on vient déjà de le faire (moins d'une minute) : pas de boucle.
  const [rechargement] = useState(
    () => perimee && typeof window !== "undefined" && Date.now() - Number(sessionStorage.getItem(CLE_RECHARGE) ?? 0) > 60_000
  );

  useEffect(() => {
    console.error(error);
    if (!rechargement) return;
    sessionStorage.setItem(CLE_RECHARGE, String(Date.now()));
    window.location.reload();
  }, [error, rechargement]);

  return (
    <div className="mx-auto flex max-w-md flex-col gap-3 rounded-lg bg-white p-5 text-sm shadow-sm">
      <h1 className="text-base font-semibold text-brand-slate">{perimee ? "L'appli vient d'être mise à jour" : "Quelque chose n'a pas marché"}</h1>
      <p className="text-slate-600">
        {perimee
          ? rechargement
            ? "Rechargement de la page…"
            : "Rechargez la page, puis recommencez : ce que vous veniez d'envoyer n'a pas été enregistré."
          : "Réessayez. Si cela recommence, rechargez la page ; si le problème persiste, notez ce que vous faisiez."}
      </p>
      <div className="flex flex-wrap gap-2">
        {!perimee && (
          <button type="button" onClick={() => retry()} className="rounded-md bg-brand-accent px-4 py-2 font-semibold text-white hover:bg-brand-accent/90">
            Réessayer
          </button>
        )}
        <button type="button" onClick={() => window.location.reload()} className="rounded-md border border-slate-300 px-4 py-2 font-medium text-slate-700 hover:bg-slate-50">
          Recharger la page
        </button>
      </div>
    </div>
  );
}
