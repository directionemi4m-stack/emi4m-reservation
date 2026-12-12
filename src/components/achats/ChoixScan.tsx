"use client";

import { useEffect, useRef, useState } from "react";
import { IconCamera, IconFile, IconFileTypePdf, IconPhoto } from "@tabler/icons-react";
import { useScanner } from "@/components/scan/EditeurScan";
import { erreurTaille, LIMITE_DIRECTE, SUFFIXE_ENVOI } from "@/lib/envoi";
import { deposerEnMorceaux } from "@/lib/envoiClient";

const bouton = "flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50";

// Choix d'un document papier : un PDF, ou une ou plusieurs photos (converties en JPEG, y
// compris les photos d'iPhone), placés dans un champ caché du formulaire. Au-delà de 3 Mo, le
// fichier part tout de suite en morceaux (cf. lib/envoi.ts) et le formulaire n'emporte que son
// numéro ; tant que ce n'est pas fini, le formulaire refuse de partir. « autres » (liste
// d'extensions, ex. « .docx,.odt ») permet aussi un fichier Word, Excel… envoyé tel quel.
export function ChoixScan({ nom = "fichiers", libelle, autres }: { nom?: string; libelle: string; autres?: string }) {
  const champ = useRef<HTMLInputElement>(null);
  const garde = useRef<HTMLInputElement>(null);
  const pdfRef = useRef<HTMLInputElement>(null);
  const autreRef = useRef<HTMLInputElement>(null);
  const photoRef = useRef<HTMLInputElement>(null);
  const galerieRef = useRef<HTMLInputElement>(null);
  const tour = useRef(0);
  const [fichiers, setFichiers] = useState<File[]>([]);
  const [envois, setEnvois] = useState<string[]>([]);
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const { scanner, editeurScan } = useScanner();

  useEffect(() => {
    garde.current?.setCustomValidity(enCours ? "Patientez : le document est encore en cours d'envoi." : "");
  }, [enCours]);

  function placer(liste: File[]) {
    if (!champ.current) return;
    const dt = new DataTransfer();
    liste.forEach((f) => dt.items.add(f));
    champ.current.files = dt.files;
  }

  async function remplir(liste: File[]) {
    const trop = erreurTaille(liste.reduce((s, f) => s + f.size, 0));
    if (trop) {
      setErreur(trop);
      return;
    }
    const n = ++tour.current;
    setErreur(null);
    setFichiers(liste);
    setEnvois([]);
    if (liste.reduce((s, f) => s + f.size, 0) <= LIMITE_DIRECTE) {
      placer(liste);
      setEnCours(false);
      return;
    }
    placer([]);
    setEnCours(true);
    try {
      const ids: string[] = [];
      for (const f of liste) ids.push(await deposerEnMorceaux(f, f.name));
      if (n !== tour.current) return; // un autre fichier a été choisi entre-temps
      setEnvois(ids);
    } catch (e) {
      if (n !== tour.current) return;
      setErreur(e instanceof Error ? e.message : "L'envoi du document a échoué. Réessayez.");
      setFichiers([]);
    }
    if (n === tour.current) setEnCours(false);
  }

  async function photos(liste: FileList | null) {
    if (!liste?.length) return;
    setErreur(null);
    try {
      const jpeg = await scanner([...liste]);
      if (jpeg.length === 0) return;
      const deja = fichiers.filter((f) => f.type === "image/jpeg");
      remplir([...deja, ...jpeg.map((b, i) => new File([b], `page-${deja.length + i + 1}.jpg`, { type: "image/jpeg" }))]);
    } catch {
      setErreur("Cette photo n'a pas pu être lue.");
    }
  }

  const resume =
    fichiers.length === 0
      ? null
      : fichiers[0].type !== "image/jpeg"
        ? fichiers[0].name
        : `${fichiers.length} page${fichiers.length > 1 ? "s" : ""} photographiée${fichiers.length > 1 ? "s" : ""}`;

  return (
    <div className="flex flex-col gap-1.5">
      {editeurScan}
      <span className="text-xs font-medium text-slate-600">{libelle}</span>
      <input ref={champ} type="file" name={nom} multiple hidden />
      {envois.map((id) => (
        <input key={id} type="hidden" name={nom + SUFFIXE_ENVOI} value={id} />
      ))}
      {/* Champ invisible qui bloque l'envoi du formulaire tant que le document n'est pas arrivé. */}
      <input ref={garde} defaultValue="" tabIndex={-1} aria-hidden className="sr-only" />
      <input ref={pdfRef} type="file" accept="application/pdf" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) remplir([f]); e.target.value = ""; }} />
      {autres && <input ref={autreRef} type="file" accept={autres} hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) remplir([f]); e.target.value = ""; }} />}
      <input ref={photoRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { photos(e.target.files); e.target.value = ""; }} />
      <input ref={galerieRef} type="file" accept="image/*" multiple hidden onChange={(e) => { photos(e.target.files); e.target.value = ""; }} />
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => pdfRef.current?.click()} className={bouton}>
          <IconFileTypePdf size={16} aria-hidden /> PDF
        </button>
        <button type="button" onClick={() => photoRef.current?.click()} className={bouton}>
          <IconCamera size={16} aria-hidden /> {fichiers[0]?.type === "image/jpeg" ? "Page suivante" : "Photographier"}
        </button>
        <button type="button" onClick={() => galerieRef.current?.click()} className={bouton}>
          <IconPhoto size={16} aria-hidden /> Choisir des photos
        </button>
        {autres && (
          <button type="button" onClick={() => autreRef.current?.click()} className={bouton}>
            <IconFile size={16} aria-hidden /> Word, Excel…
          </button>
        )}
      </div>
      {resume && (
        <p className="flex items-center gap-1.5 text-xs text-slate-600">
          {enCours ? (
            <>
              <span aria-hidden className="inline-block h-3 w-3 animate-spin rounded-full border-2 border-slate-300 border-t-brand-accent" />
              {resume} : envoi en cours…
            </>
          ) : (
            <>✓ {resume}</>
          )}{" "}
          <button type="button" onClick={() => remplir([])} className="text-slate-400 underline">
            retirer
          </button>
        </p>
      )}
      {erreur && <p className="text-xs text-status-occupee">{erreur}</p>}
    </div>
  );
}
