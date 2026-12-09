"use client";

import { useId, useRef, useState, useTransition } from "react";
import { IconCamera, IconFile, IconFileTypePdf, IconPhoto, IconX } from "@tabler/icons-react";
import { useScanner } from "@/components/scan/EditeurScan";
import { erreurTaille } from "@/lib/envoi";
import { joindreFichiers } from "@/lib/envoiClient";

type EtatAction = { succes: boolean; message?: string };

const champClass =
  "rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm focus:border-brand-accent focus:outline-none focus:ring-2 focus:ring-brand-accent/30";
const boutonSecondaire =
  "flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-60";

type Fichiers = { type: "fichier"; fichier: File } | { type: "photos"; pages: Blob[] };

// Ajout d'un document : un nom court, puis un PDF, des photos (plusieurs pages possibles,
// redressées puis assemblées en PDF côté serveur) ou, si permis, un autre fichier (Word,
// Excel…). Le panneau reste ouvert après l'envoi pour en ajouter d'autres.
export function AjoutDocumentScan({
  action,
  champs,
  libelles,
  placeholder,
  boutonEnvoi,
  autreFichier = false,
  onFini,
}: {
  action: (fd: FormData) => Promise<EtatAction>;
  champs: Record<string, string>; // champs cachés (identifiant de la facture, du projet…)
  libelles: string[];
  placeholder: string;
  boutonEnvoi: string;
  autreFichier?: boolean;
  onFini: () => void;
}) {
  const idListe = useId();
  const [libelle, setLibelle] = useState("");
  const [fichiers, setFichiers] = useState<Fichiers | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; texte: string } | null>(null);
  const [envoi, demarrer] = useTransition();
  const { scanner, editeurScan } = useScanner();
  const pdfRef = useRef<HTMLInputElement>(null);
  const autreRef = useRef<HTMLInputElement>(null);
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

  function choisirFichier(f: File | undefined) {
    if (!f) return;
    setFichiers({ type: "fichier", fichier: f });
    setMessage(null);
    if (autreFichier && !libelle) setLibelle(f.name.replace(/\.[a-z0-9]{1,5}$/i, "").slice(0, 80));
  }

  function envoyer() {
    if (!fichiers) return;
    const trop = erreurTaille(fichiers.type === "fichier" ? fichiers.fichier.size : fichiers.pages.reduce((s, p) => s + p.size, 0));
    if (trop) {
      setMessage({ ok: false, texte: trop });
      return;
    }
    const donnees = new FormData();
    for (const [cle, valeur] of Object.entries(champs)) donnees.set(cle, valeur);
    donnees.set("libelle", libelle);
    const liste =
      fichiers.type === "fichier" ? [{ contenu: fichiers.fichier, nom: fichiers.fichier.name }] : fichiers.pages.map((p, i) => ({ contenu: p, nom: `page-${i + 1}.jpg` }));
    demarrer(async () => {
      try {
        await joindreFichiers(donnees, "fichiers", liste);
      } catch (e) {
        setMessage({ ok: false, texte: e instanceof Error ? e.message : "L'envoi du fichier a échoué." });
        return;
      }
      const r = await action(donnees);
      setMessage({ ok: r.succes, texte: r.message ?? "" });
      if (r.succes) {
        setFichiers(null);
        setLibelle("");
      }
    });
  }

  return (
    <div className="flex flex-col gap-2 rounded-md border border-brand-accent/30 bg-sky-50/40 p-3">
      <input ref={pdfRef} type="file" accept="application/pdf" hidden onChange={(e) => { choisirFichier(e.target.files?.[0]); e.target.value = ""; }} />
      <input ref={autreRef} type="file" hidden onChange={(e) => { choisirFichier(e.target.files?.[0]); e.target.value = ""; }} />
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
        <input list={idListe} value={libelle} onChange={(e) => setLibelle(e.target.value)} placeholder={placeholder} maxLength={80} className={champClass} />
        <datalist id={idListe}>
          {libelles.map((l) => (
            <option key={l} value={l} />
          ))}
        </datalist>
      </label>
      {fichiers ? (
        <div className="flex flex-wrap items-center gap-2 text-sm text-slate-600">
          {fichiers.type === "fichier" ? (
            <>
              {fichiers.fichier.type === "application/pdf" ? <IconFileTypePdf size={18} aria-hidden /> : <IconFile size={18} aria-hidden />}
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
          {autreFichier && (
            <button type="button" onClick={() => autreRef.current?.click()} className={boutonSecondaire}>
              <IconFile size={16} aria-hidden /> Autre fichier (Word, Excel…)
            </button>
          )}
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
          {envoi ? "Envoi…" : boutonEnvoi}
        </button>
      )}
    </div>
  );
}
