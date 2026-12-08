"use client";

import { useState } from "react";
import { IconPaperclip } from "@tabler/icons-react";
import { ajouterPieceFacture, retirerPieceFacture } from "@/app/(app)/admin/achats/actions";
import { AjoutDocumentScan } from "@/components/documents/AjoutDocumentScan";

export interface PieceVue {
  id: string;
  libelle: string;
  nomFichier: string;
  url: string;
}

const LIBELLES = ["Chèque", "Preuve de virement", "Reçu", "Bon de livraison", "Avoir"];

// Documents joints à une facture, avec le bouton pour en ajouter.
export function PiecesFacture({ factureId, pieces }: { factureId: string; pieces: PieceVue[] }) {
  const [ajout, setAjout] = useState(false);
  return (
    <>
      {pieces.length > 0 && (
        <ul className="flex flex-col gap-1">
          {pieces.map((p) => (
            <li key={p.id} className="flex min-w-0 items-center gap-2 text-xs">
              <a href={p.url} target="_blank" rel="noreferrer" className="flex min-w-0 items-center gap-1 text-brand-accent hover:underline">
                <IconPaperclip size={14} aria-hidden className="shrink-0" />
                <span className="font-medium">{p.libelle}</span>
                <span className="truncate font-mono text-slate-400">{p.nomFichier}</span>
              </a>
              <form
                action={retirerPieceFacture}
                onSubmit={(e) => {
                  if (!window.confirm(`Retirer « ${p.libelle} » ? Le fichier part dans la corbeille du Drive (récupérable 30 jours).`)) e.preventDefault();
                }}
              >
                <input type="hidden" name="id" value={p.id} />
                <button type="submit" className="text-slate-400 hover:text-status-occupee">
                  Retirer
                </button>
              </form>
            </li>
          ))}
        </ul>
      )}
      {ajout ? (
        <AjoutDocumentScan
          action={ajouterPieceFacture}
          champs={{ factureId }}
          libelles={LIBELLES}
          placeholder="Chèque, preuve de virement, reçu…"
          boutonEnvoi="Ajouter à la facture"
          onFini={() => setAjout(false)}
        />
      ) : (
        <button type="button" onClick={() => setAjout(true)} className="flex w-fit items-center gap-1 text-xs font-medium text-brand-accent hover:underline">
          <IconPaperclip size={14} aria-hidden /> Ajouter un document (chèque, virement…)
        </button>
      )}
    </>
  );
}
