"use client";

import { useRef, useState, useTransition } from "react";
import { IconCamera, IconFileTypePdf, IconPaperclip, IconPhoto, IconX } from "@tabler/icons-react";
import { ajouterPieceFacture, retirerPieceFacture } from "@/app/(app)/admin/achats/actions";
import { useScanner } from "@/components/scan/EditeurScan";

export interface PieceVue {
  id: string;
  libelle: string;
  nomFichier: string;
  url: string;
}

const champClass =
  "rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm focus:border-brand-accent focus:outline-none focus:ring-2 focus:ring-brand-accent/30";
const boutonSecondaire =
  "flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-60";
const LIBELLES = ["Chèque", "Preuve de virement", "Reçu", "Bon de livraison", "Avoir"];

type Fichiers = { type: "pdf"; fichier: File } | { type: "photos"; pages: Blob[] };

// Ajout d'un document à une facture : un nom court (« Chèque »), puis un PDF ou des photos
// (plusieurs pages possibles). On peut en ajouter autant qu'il faut, l'un après l'autre.
function AjoutPiece({ factureId, onFini }: { factureId: string; onFini: () => void }) {
  const [libelle, setLibelle] = useState("");
  const [fichiers, setFichiers] = useState<Fichiers | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; texte: string } | null>(null);
  const [envoi, demarrer] = useTransition();
  const { scanner, editeurScan } = useScanner();
  const pdfRef = useRef<HTMLInputElement>(null);
  const photoRef = useRef<HTMLInputElement>(null);
  const galerieRef = useRef<HTMLInputElement>(null);

  async function ajouterPhotos(liste: FileList | null) {
    if (!liste?.length) return;
    setMessage(null);
    try {
      const pages = await scanner([...liste]);
      if (pages.length === 0) return;
      setFichiers((f) => ({ type: "photos", pages: [...(f?.type === "photos" ? f.pages : []), ...pages] }));
    } catch {
      setMessage({ ok: false, texte: "Cette photo n'a pas pu être lue (format non pris en charge)." });
    }
  }

  function envoyer() {
    if (!fichiers) return;
    const donnees = new FormData();
    donnees.set("factureId", factureId);
    donnees.set("libelle", libelle);
    if (fichiers.type === "pdf") donnees.append("fichiers", fichiers.fichier);
    else fichiers.pages.forEach((p, i) => donnees.append("fichiers", p, `page-${i + 1}.jpg`));
    demarrer(async () => {
      const r = await ajouterPieceFacture(donnees);
      setMessage({ ok: r.succes, texte: r.message ?? "" });
      if (r.succes) {
        setFichiers(null);
        setLibelle("");
      }
    });
  }

  return (
    <div className="flex flex-col gap-2 rounded-md border border-brand-accent/30 bg-sky-50/40 p-3">
      <input ref={pdfRef} type="file" accept="application/pdf" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) { setFichiers({ type: "pdf", fichier: f }); setMessage(null); } e.target.value = ""; }} />
      <input ref={photoRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { ajouterPhotos(e.target.files); e.target.value = ""; }} />
      <input ref={galerieRef} type="file" accept="image/*" multiple hidden onChange={(e) => { ajouterPhotos(e.target.files); e.target.value = ""; }} />
      {editeurScan}
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-semibold text-brand-slate">Ajouter un document</p>
        <button type="button" onClick={onFini} aria-label="Fermer" className="text-slate-400 hover:text-slate-600">
          <IconX size={16} aria-hidden />
        </button>
      </div>
      <label className="flex flex-col gap-1 text-xs text-slate-500">
        Nom du document
        <input
          list={`libelles-${factureId}`}
          value={libelle}
          onChange={(e) => setLibelle(e.target.value)}
          placeholder="Chèque, preuve de virement, reçu…"
          maxLength={60}
          className={champClass}
        />
        <datalist id={`libelles-${factureId}`}>
          {LIBELLES.map((l) => (
            <option key={l} value={l} />
          ))}
        </datalist>
      </label>
      {fichiers ? (
        <div className="flex flex-wrap items-center gap-2 text-sm text-slate-600">
          {fichiers.type === "pdf" ? (
            <>
              <IconFileTypePdf size={18} aria-hidden />
              <span className="truncate">{fichiers.fichier.name}</span>
            </>
          ) : (
            <>
              <span>
                {fichiers.pages.length} page{fichiers.pages.length > 1 ? "s" : ""} photographiée{fichiers.pages.length > 1 ? "s" : ""}
              </span>
              <button type="button" onClick={() => photoRef.current?.click()} className={boutonSecondaire}>
                <IconCamera size={14} aria-hidden /> Page suivante
              </button>
            </>
          )}
          <button type="button" onClick={() => setFichiers(null)} className="text-xs text-slate-500 underline">
            Changer
          </button>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => pdfRef.current?.click()} className={boutonSecondaire}>
            <IconFileTypePdf size={16} aria-hidden /> PDF scanné
          </button>
          <button type="button" onClick={() => photoRef.current?.click()} className={boutonSecondaire}>
            <IconCamera size={16} aria-hidden /> Photographier
          </button>
          <button type="button" onClick={() => galerieRef.current?.click()} className={boutonSecondaire}>
            <IconPhoto size={16} aria-hidden /> Choisir des photos
          </button>
        </div>
      )}
      {message && <p className={`text-sm ${message.ok ? "text-status-dispo" : "text-status-occupee"}`}>{message.texte}</p>}
      {fichiers && (
        <button
          type="button"
          aria-busy={envoi}
          disabled={envoi}
          onClick={envoyer}
          className="w-fit rounded-md bg-brand-accent px-4 py-2 text-sm font-semibold text-white hover:bg-brand-accent/90 disabled:opacity-60"
        >
          {envoi ? "Envoi…" : "Ajouter à la facture"}
        </button>
      )}
    </div>
  );
}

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
        <AjoutPiece factureId={factureId} onFini={() => setAjout(false)} />
      ) : (
        <button type="button" onClick={() => setAjout(true)} className="flex w-fit items-center gap-1 text-xs font-medium text-brand-accent hover:underline">
          <IconPaperclip size={14} aria-hidden /> Ajouter un document (chèque, virement…)
        </button>
      )}
    </>
  );
}
