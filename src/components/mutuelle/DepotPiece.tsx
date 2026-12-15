"use client";

import { useState } from "react";
import { useSoumission, type EtatSoumission } from "@/lib/useSoumission";
import { ChoixScan } from "@/components/achats/ChoixScan";
import { LIBELLE_PIECE, PIECES_NOMMEES, type TypePiece } from "@/lib/mutuelle";

// Dépôt d'une pièce du dossier mutuelle depuis le téléphone : un PDF, ou des photos passées
// au scanner (feuille repérée, redressée, nettoyée), réunies en un PDF.
export function DepotPiece({
  action,
  types,
  dossierId,
  personnes = [],
  compact = false,
}: {
  action: (e: EtatSoumission, fd: FormData) => Promise<EtatSoumission>;
  types: TypePiece[];
  dossierId?: string;
  personnes?: string[]; // prénoms des personnes à couvrir, pour nommer la pièce
  compact?: boolean;
}) {
  const [etat, soumettre, enCours] = useSoumission(action, { succes: true });
  const [type, setType] = useState<TypePiece>(types[0]);
  const [cle, setCle] = useState(0); // remet le choix de fichiers à zéro après un dépôt réussi

  return (
    <form
      key={cle}
      onSubmit={soumettre}
      className={`flex flex-col gap-2 ${compact ? "" : "rounded-lg bg-slate-50 p-3"}`}
    >
      {dossierId && <input type="hidden" name="dossierId" value={dossierId} />}
      <label className="flex flex-col gap-1 text-xs font-medium text-slate-600">
        Document
        <select name="type" value={type} onChange={(e) => setType(e.target.value as TypePiece)} className="w-fit rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm text-slate-800">
          {types.map((t) => (
            <option key={t} value={t}>
              {LIBELLE_PIECE[t]}
            </option>
          ))}
        </select>
      </label>
      {type === "AUTRE" && (
        <input name="libelle" maxLength={60} placeholder="De quel document s'agit-il ?" className="rounded-md border border-slate-300 px-2 py-1.5 text-sm" />
      )}
      {PIECES_NOMMEES.includes(type) && (
        <label className="flex flex-col gap-1 text-xs font-medium text-slate-600">
          Pour qui ? Un envoi par personne, pour ne pas les mélanger.
          {personnes.length > 0 ? (
            <select name="libelle" className="w-fit rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm text-slate-800">
              {personnes.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          ) : (
            <input name="libelle" maxLength={60} placeholder="Prénom de la personne" className="rounded-md border border-slate-300 px-2 py-1.5 text-sm" />
          )}
        </label>
      )}
      <ChoixScan libelle="Fichier" />
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" aria-busy={enCours} disabled={enCours} className="rounded-md bg-brand-accent px-3 py-1.5 text-sm font-semibold text-white hover:bg-brand-accent/90 disabled:opacity-60">
          {enCours ? "Envoi…" : "Envoyer"}
        </button>
        {etat.message && (
          <p className={`text-sm ${etat.succes ? "text-status-dispo" : "text-status-occupee"}`}>
            {etat.message}{" "}
            {etat.succes && (
              <button type="button" onClick={() => setCle((c) => c + 1)} className="text-xs text-slate-500 underline">
                envoyer un autre document
              </button>
            )}
          </p>
        )}
      </div>
    </form>
  );
}
