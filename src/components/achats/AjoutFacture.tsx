"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { IconCamera, IconFileTypePdf, IconPhoto, IconX } from "@tabler/icons-react";
import { analyserFacture, archiverFacture } from "@/app/(app)/admin/achats/actions";
import { normaliserNomFichier } from "@/lib/factures";
import { useScanner } from "@/components/scan/EditeurScan";
import { erreurTaille } from "@/lib/envoi";
import { joindreFichiers } from "@/lib/envoiClient";

const champClass =
  "rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-brand-accent focus:outline-none focus:ring-2 focus:ring-brand-accent/30";
const boutonSecondaire =
  "flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-60";

export interface OptionBien {
  id: string;
  libelle: string;
}

// Choix de biens de l'inventaire à rattacher à une facture (étiquettes retirables).
export function ChoixBiens({
  biens,
  choisis,
  onChange,
}: {
  biens: OptionBien[];
  choisis: string[];
  onChange: (ids: string[]) => void;
}) {
  const restants = biens.filter((b) => !choisis.includes(b.id));
  return (
    <div className="flex flex-col gap-1">
      {choisis.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {choisis.map((id) => (
            <span key={id} className="flex items-center gap-1 rounded-full bg-slate-100 py-0.5 pl-2 pr-1 text-xs text-slate-700">
              {biens.find((b) => b.id === id)?.libelle ?? "?"}
              <button type="button" onClick={() => onChange(choisis.filter((c) => c !== id))} aria-label="Retirer">
                <IconX size={12} aria-hidden />
              </button>
              <input type="hidden" name="articleIds" value={id} />
            </span>
          ))}
        </div>
      )}
      <select value="" onChange={(e) => e.target.value && onChange([...choisis, e.target.value])} className={`${champClass} py-1.5`}>
        <option value="">Rattacher à un bien de l&apos;inventaire…</option>
        {restants.map((b) => (
          <option key={b.id} value={b.id}>
            {b.libelle}
          </option>
        ))}
      </select>
    </div>
  );
}


type Fichiers = { type: "pdf"; fichier: File } | { type: "photos"; pages: Blob[] };

// Archive une facture dans le Drive : 1) choisir le PDF scanné ou photographier le papier,
// 2) vérifier ou taper le nom du fichier (pré-rempli « année-mois-jour_entreprise »),
// 3) valider. Rien n'est enregistré avant la validation.
export function AjoutFacture({
  biens,
  fournisseurs,
  biensInitiaux = [],
}: {
  biens: OptionBien[];
  fournisseurs: string[];
  biensInitiaux?: string[];
}) {
  const [fichiers, setFichiers] = useState<Fichiers | null>(null);
  const [nom, setNom] = useState("");
  const [montant, setMontant] = useState("");
  const [objet, setObjet] = useState("");
  const [payee, setPayee] = useState(false);
  const [payeeLe, setPayeeLe] = useState("");
  const [articleIds, setArticleIds] = useState<string[]>(biensInitiaux);
  const [details, setDetails] = useState(biensInitiaux.length > 0);
  const [apercu, setApercu] = useState<string | null>(null);
  const [lu, setLu] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; texte: string } | null>(null);
  const { scanner, editeurScan } = useScanner();
  const [analyse, demarrerAnalyse] = useTransition();
  const [envoi, demarrerEnvoi] = useTransition();
  const pdfRef = useRef<HTMLInputElement>(null);
  const photoRef = useRef<HTMLInputElement>(null);
  const galerieRef = useRef<HTMLInputElement>(null);
  const nomRef = useRef<HTMLInputElement>(null);

  useEffect(() => () => {
    if (apercu) URL.revokeObjectURL(apercu);
  }, [apercu]);

  function reinitialiser() {
    setFichiers(null);
    setNom("");
    setMontant("");
    setObjet("");
    setPayee(false);
    setPayeeLe("");
    setArticleIds(biensInitiaux);
    setDetails(biensInitiaux.length > 0);
    setApercu(null);
    setLu(false);
  }

  // Curseur à la fin du nom proposé, prêt à compléter l'entreprise.
  function placerCurseur() {
    requestAnimationFrame(() => {
      const champ = nomRef.current;
      if (!champ) return;
      champ.focus();
      const fin = champ.value.replace(/\.pdf$/i, "").length;
      champ.setSelectionRange(fin, fin);
    });
  }

  function choisirPdf(f: File | undefined) {
    if (!f) return;
    setMessage(null);
    setFichiers({ type: "pdf", fichier: f });
    setApercu(URL.createObjectURL(f));
    const donnees = new FormData();
    demarrerAnalyse(async () => {
      try {
        await joindreFichiers(donnees, "fichiers", [{ contenu: f, nom: f.name }]);
      } catch {
        // Lecture impossible : le nom sera simplement à compléter à la main.
      }
      const p = await analyserFacture(donnees);
      setNom(p.nomFichier.replace(/\.pdf$/i, ""));
      setLu(p.lu);
      if (p.montantCentimes != null) setMontant((p.montantCentimes / 100).toFixed(2).replace(".", ","));
      placerCurseur();
    });
  }

  async function ajouterPhotos(liste: FileList | null) {
    if (!liste?.length) return;
    setMessage(null);
    try {
      const reduites = await scanner([...liste]);
      if (reduites.length === 0) return;
      const avant = fichiers?.type === "photos" ? fichiers.pages : [];
      setFichiers({ type: "photos", pages: [...avant, ...reduites] });
      if (avant.length === 0) {
        setNom(`${new Date().toLocaleDateString("fr-CA")}_`);
        placerCurseur();
      }
    } catch {
      setMessage({ ok: false, texte: "Cette photo n'a pas pu être lue (format non pris en charge)." });
    }
  }

  function archiver() {
    if (!fichiers) return;
    const trop = erreurTaille(fichiers.type === "pdf" ? fichiers.fichier.size : fichiers.pages.reduce((s, p) => s + p.size, 0));
    if (trop) {
      setMessage({ ok: false, texte: trop });
      return;
    }
    const donnees = new FormData();
    const liste =
      fichiers.type === "pdf" ? [{ contenu: fichiers.fichier, nom: fichiers.fichier.name }] : fichiers.pages.map((p, i) => ({ contenu: p, nom: `page-${i + 1}.jpg` }));
    donnees.set("nomFichier", normaliserNomFichier(nom));
    donnees.set("montant", montant);
    donnees.set("objet", objet);
    if (payee) {
      donnees.set("payee", "1");
      donnees.set("payeeLe", payeeLe);
    }
    articleIds.forEach((id) => donnees.append("articleIds", id));
    demarrerEnvoi(async () => {
      try {
        await joindreFichiers(donnees, "fichiers", liste);
      } catch (e) {
        setMessage({ ok: false, texte: e instanceof Error ? e.message : "L'envoi du fichier a échoué." });
        return;
      }
      const r = await archiverFacture(donnees);
      setMessage({ ok: r.succes, texte: r.message ?? "" });
      if (r.succes) reinitialiser();
    });
  }

  const inputs = (
    <>
      <input ref={pdfRef} type="file" accept="application/pdf" hidden onChange={(e) => { choisirPdf(e.target.files?.[0]); e.target.value = ""; }} />
      {editeurScan}
      <input ref={photoRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { ajouterPhotos(e.target.files); e.target.value = ""; }} />
      <input ref={galerieRef} type="file" accept="image/*" multiple hidden onChange={(e) => { ajouterPhotos(e.target.files); e.target.value = ""; }} />
    </>
  );

  if (!fichiers) {
    return (
      <div className="flex flex-col gap-2">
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
        {inputs}
        {message && <p className={`text-sm ${message.ok ? "text-status-dispo" : "text-status-occupee"}`}>{message.texte}</p>}
      </div>
    );
  }

  // Le nom saisi suit-il le format conseillé ? (simple aide visuelle, pas bloquant)
  const normé = /^\d{4}-\d{2}-\d{2}_\S/.test(nom.trim());

  return (
    <div className="flex flex-col gap-3 rounded-md border border-brand-accent/30 bg-sky-50/40 p-3">
      {inputs}
      <div className="flex flex-wrap items-center gap-2 text-sm text-slate-600">
        {fichiers.type === "pdf" ? (
          <>
            <IconFileTypePdf size={18} aria-hidden />
            <span className="truncate">{fichiers.fichier.name}</span>
            {apercu && (
              <a href={apercu} target="_blank" rel="noreferrer" className="text-xs text-brand-accent underline">
                Voir
              </a>
            )}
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
      </div>

      {analyse ? (
        <p className="text-sm text-slate-500">Préparation du nom…</p>
      ) : (
        <>
          <label className="flex flex-col gap-1 text-xs text-slate-500">
            Nom du fichier
            <div className="flex items-center gap-1">
              <input
                ref={nomRef}
                list="fournisseurs-noms"
                value={nom}
                onChange={(e) => setNom(e.target.value)}
                placeholder="2026-10-28_Thomann"
                className={`${champClass} min-w-0 flex-1 font-mono`}
              />
              <span className="font-mono text-sm text-slate-400">.pdf</span>
            </div>
            <datalist id="fournisseurs-noms">
              {fournisseurs.map((f) => (
                <option key={f} value={`${nom.match(/^\d{4}-\d{2}-\d{2}_/)?.[0] ?? ""}${f}`} />
              ))}
            </datalist>
            <span className={normé ? "text-slate-400" : "text-amber-700"}>
              {lu
                ? "Proposé d'après le texte du PDF : modifiez-le si besoin."
                : normé
                  ? "Format année-mois-jour_entreprise."
                  : "Conseillé : année-mois-jour_entreprise (ex. 2026-10-28_Thomann)."}
            </span>
          </label>

          {details ? (
            <div className="flex flex-col gap-2">
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <input inputMode="decimal" value={montant} onChange={(e) => setMontant(e.target.value)} placeholder="Montant TTC (€), facultatif" className={champClass} />
                <input value={objet} onChange={(e) => setObjet(e.target.value)} placeholder="Objet, facultatif" className={champClass} />
              </div>
              <ChoixBiens biens={biens} choisis={articleIds} onChange={setArticleIds} />
            </div>
          ) : (
            <button type="button" onClick={() => setDetails(true)} className="w-fit text-xs text-slate-500 underline">
              Ajouter montant, objet ou bien de l&apos;inventaire (facultatif)
            </button>
          )}

          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={payee}
              onChange={(e) => {
                setPayee(e.target.checked);
                if (e.target.checked && !payeeLe) setPayeeLe(new Date().toLocaleDateString("fr-CA"));
              }}
              className="h-4 w-4"
            />
            Déjà réglée
            {payee ? (
              <input
                type="date"
                aria-label="Date du règlement"
                value={payeeLe}
                onChange={(e) => setPayeeLe(e.target.value)}
                className="rounded-md border border-slate-300 px-2 py-1 text-xs"
              />
            ) : (
              <span className="text-xs text-slate-400">(sinon, rappel par mail dans 7 jours)</span>
            )}
          </label>

          <div className="flex gap-2">
            <button
              type="button"
              aria-busy={envoi}
              disabled={envoi || !nom.trim()}
              onClick={archiver}
              className="rounded-md bg-brand-accent px-4 py-2 text-sm font-semibold text-white hover:bg-brand-accent/90 disabled:opacity-60"
            >
              {envoi ? "Archivage…" : "Archiver dans le Drive"}
            </button>
            <button type="button" disabled={envoi} onClick={reinitialiser} className={boutonSecondaire}>
              Annuler
            </button>
          </div>
        </>
      )}
      {message && <p className={`text-sm ${message.ok ? "text-status-dispo" : "text-status-occupee"}`}>{message.texte}</p>}
    </div>
  );
}
