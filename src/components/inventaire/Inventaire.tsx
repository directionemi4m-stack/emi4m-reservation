"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { IconCamera, IconPhoto, IconPhotoOff } from "@tabler/icons-react";
import { useSoumission } from "@/lib/useSoumission";
import {
  actualiserTableauInventaire,
  ajouterPhotos,
  enregistrerArticle,
  enregistrerNumeroSerie,
  marquerVerifie,
  retirerPhoto,
  supprimerArticle,
  type EtatAction,
} from "@/app/(app)/admin/inventaire/actions";
import { CATEGORIES_INVENTAIRE, ETATS_MATERIEL, formaterEuros, libelleCategorie, libelleEtat } from "@/lib/inventaire";
import { reduirePhoto } from "@/lib/imageNavigateur";
import { lierFacture } from "@/app/(app)/admin/achats/actions";
import { AjoutFacture, type OptionBien } from "@/components/achats/AjoutFacture";

const etatInitial: EtatAction = { succes: true };
const champClass =
  "rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-brand-accent focus:outline-none focus:ring-2 focus:ring-brand-accent/30";
const boutonPrincipal =
  "w-fit rounded-md bg-brand-accent px-4 py-2 text-sm font-semibold text-white transition hover:bg-brand-accent/90 disabled:opacity-60";
const boutonSecondaire =
  "flex items-center gap-1.5 rounded-md border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-60";

export interface ArticleVue {
  id: string;
  numeroImmo: number | null;
  designation: string;
  categorie: string;
  marqueModele: string | null;
  numeroSerie: string | null;
  dateAcquisition: string | null; // AAAA-MM-JJ
  valeurCentimes: number | null;
  lieuId: string | null;
  lieuNom: string | null;
  localisation: string | null;
  etat: string;
  remarques: string | null;
  verifieLe: string | null; // ISO
  dossierDriveUrl: string | null;
  photos: { id: string; url: string }[];
  factures: { id: string; nomFichier: string; url: string }[];
}

// Ce qu'il faut pour rattacher des factures depuis une fiche de l'inventaire.
export interface ContexteFactures {
  biens: OptionBien[];
  fournisseurs: string[];
  factures: { id: string; libelle: string }[];
}

const dateFr = (iso: string) => new Date(iso).toLocaleDateString("fr-FR", { timeZone: "Europe/Paris" });
const miniature = (id: string) => `/api/inventaire/miniature/${id}`;

const COULEURS_ETAT: Record<string, string> = {
  BON: "bg-emerald-50 text-emerald-700",
  A_REVISER: "bg-amber-50 text-amber-700",
  HORS_SERVICE: "bg-red-50 text-status-occupee",
  SORTI: "bg-slate-100 text-slate-500",
};

function Message({ etat }: { etat: EtatAction }) {
  if (!etat.message) return null;
  return <p className={`text-sm ${etat.succes ? "text-status-dispo" : "text-status-occupee"}`}>{etat.message}</p>;
}

export function FormArticle({
  article,
  lieux,
  onFini,
}: {
  article?: ArticleVue;
  lieux: { id: string; nom: string }[];
  onFini?: () => void;
}) {
  const [etat, soumettre, enCours] = useSoumission(enregistrerArticle, etatInitial);
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (!etat.succes || !etat.message) return;
    if (article) onFini?.();
    else formRef.current?.reset();
  }, [etat, article, onFini]);

  const libelle = (texte: string, enfant: React.ReactNode) => (
    <label className="flex flex-col gap-1 text-xs text-slate-500">
      {texte}
      {enfant}
    </label>
  );

  return (
    <form ref={formRef} onSubmit={soumettre} className="flex flex-col gap-3">
      {article && <input type="hidden" name="id" value={article.id} />}
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_7rem]">
        {libelle("Désignation", <input name="designation" required defaultValue={article?.designation} className={champClass} />)}
        {libelle(
          "N° immo.",
          <input name="numeroImmo" inputMode="numeric" defaultValue={article?.numeroImmo ?? ""} placeholder="—" className={champClass} />
        )}
      </div>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        {libelle(
          "Marque / modèle / référence",
          <input name="marqueModele" defaultValue={article?.marqueModele ?? ""} className={champClass} />
        )}
        {libelle(
          "N° de série",
          <input name="numeroSerie" defaultValue={article?.numeroSerie ?? ""} placeholder="S'il y en a un" maxLength={200} className={champClass} />
        )}
        {libelle(
          "Catégorie",
          <select name="categorie" defaultValue={article?.categorie ?? "MUSIQUE"} className={champClass}>
            {CATEGORIES_INVENTAIRE.map((c) => (
              <option key={c.valeur} value={c.valeur}>
                {c.label}
              </option>
            ))}
          </select>
        )}
      </div>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        {libelle(
          "Commune",
          <select name="lieuId" defaultValue={article?.lieuId ?? ""} className={champClass}>
            <option value="">—</option>
            {lieux.map((l) => (
              <option key={l.id} value={l.id}>
                {l.nom}
              </option>
            ))}
          </select>
        )}
        {libelle(
          "Où exactement",
          <input name="localisation" defaultValue={article?.localisation ?? ""} placeholder="Salle, placard, chez un prof…" className={champClass} />
        )}
        {libelle(
          "État",
          <select name="etat" defaultValue={article?.etat ?? "BON"} className={champClass}>
            {ETATS_MATERIEL.map((e) => (
              <option key={e.valeur} value={e.valeur}>
                {e.label}
              </option>
            ))}
          </select>
        )}
      </div>
      <div className="grid grid-cols-2 gap-2">
        {libelle(
          "Date d'acquisition",
          <input name="dateAcquisition" type="date" defaultValue={article?.dateAcquisition ?? ""} className={champClass} />
        )}
        {libelle(
          "Valeur d'achat (€)",
          <input
            name="valeur"
            inputMode="decimal"
            defaultValue={article?.valeurCentimes != null ? (article.valeurCentimes / 100).toFixed(2).replace(".", ",") : ""}
            placeholder="1 250,00"
            className={champClass}
          />
        )}
      </div>
      <textarea name="remarques" rows={2} maxLength={1000} defaultValue={article?.remarques ?? ""} placeholder="Remarques" className={champClass} />
      <Message etat={etat} />
      <div className="flex gap-2">
        <button type="submit" aria-busy={enCours} disabled={enCours} className={boutonPrincipal}>
          {enCours ? "Enregistrement…" : article ? "Enregistrer" : "Ajouter le bien"}
        </button>
        {article && (
          <button type="button" onClick={onFini} className={boutonSecondaire}>
            Annuler
          </button>
        )}
      </div>
    </form>
  );
}

// N° de série saisi directement dans la liste, sans ouvrir toute la fiche.
function SaisieSerie({ article, onFini }: { article: ArticleVue; onFini: () => void }) {
  const [etat, soumettre, enCours] = useSoumission(enregistrerNumeroSerie, etatInitial);
  useEffect(() => {
    if (etat.succes && etat.message) onFini();
  }, [etat, onFini]);
  return (
    <form onSubmit={soumettre} className="flex flex-col gap-1 rounded-md bg-slate-50 p-3">
      <input type="hidden" name="id" value={article.id} />
      <label className="flex flex-col gap-1 text-xs text-slate-500">
        N° de série (plusieurs appareils : séparez par une virgule)
        <input
          name="numeroSerie"
          autoFocus
          autoComplete="off"
          autoCapitalize="characters"
          maxLength={200}
          defaultValue={article.numeroSerie ?? ""}
          className={champClass}
        />
      </label>
      {!etat.succes && <Message etat={etat} />}
      <div className="mt-1 flex gap-2">
        <button type="submit" aria-busy={enCours} disabled={enCours} className={boutonPrincipal}>
          {enCours ? "Enregistrement…" : "Enregistrer"}
        </button>
        <button type="button" onClick={onFini} className={boutonSecondaire}>
          Annuler
        </button>
      </div>
    </form>
  );
}

// Le fichier d'inventaire du Drive, réécrit par l'appli à chaque changement.
export function FichierInventaire({ url, majLe, echec }: { url: string | null; majLe: string | null; echec: boolean }) {
  const [enCours, demarrer] = useTransition();
  const [message, setMessage] = useState<EtatAction | null>(null);
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg bg-white p-3 text-sm shadow-sm">
      {url ? (
        <a href={url} target="_blank" rel="noreferrer" className="font-medium text-brand-accent hover:underline">
          Fichier d&apos;inventaire dans le Drive
        </a>
      ) : (
        <span className="font-medium text-slate-700">Fichier d&apos;inventaire dans le Drive</span>
      )}
      <span className={`text-xs ${echec ? "text-status-occupee" : "text-slate-500"}`}>
        {echec
          ? "La dernière mise à jour a échoué."
          : majLe
            ? `Suit chaque changement · à jour au ${new Date(majLe).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short", timeZone: "Europe/Paris" })}`
            : "Créé au premier changement."}
      </span>
      <button type="button" disabled={enCours} onClick={() => demarrer(async () => setMessage(await actualiserTableauInventaire()))} className={boutonSecondaire}>
        {enCours ? "Mise à jour…" : "Mettre à jour"}
      </button>
      {message && !enCours && <Message etat={message} />}
    </div>
  );
}

// Photos du bien : appareil photo ou galerie. Chaque photo part en deux tailles : 2000 px
// pour le Drive, 400 px pour l'affichage dans l'appli.
function AjoutPhotos({ articleId }: { articleId: string }) {
  const [message, setMessage] = useState<{ ok: boolean; texte: string } | null>(null);
  const [enCours, demarrer] = useTransition();
  const photoRef = useRef<HTMLInputElement>(null);
  const galerieRef = useRef<HTMLInputElement>(null);

  function envoyer(liste: FileList | null) {
    if (!liste?.length) return;
    setMessage(null);
    const fichiers = [...liste];
    demarrer(async () => {
      try {
        const donnees = new FormData();
        donnees.set("articleId", articleId);
        for (const [i, f] of fichiers.entries()) {
          donnees.append("photos", await reduirePhoto(f, 2000), `photo-${i}.jpg`);
          donnees.append("miniatures", await reduirePhoto(f, 400, 0.75), `mini-${i}.jpg`);
        }
        const r = await ajouterPhotos(donnees);
        setMessage({ ok: r.succes, texte: r.message ?? "" });
      } catch {
        setMessage({ ok: false, texte: "Cette photo n'a pas pu être lue (format non pris en charge)." });
      }
    });
  }

  return (
    <div className="flex flex-col gap-1">
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={enCours} onClick={() => photoRef.current?.click()} className={boutonSecondaire}>
          <IconCamera size={16} aria-hidden /> Prendre une photo
        </button>
        <button type="button" disabled={enCours} onClick={() => galerieRef.current?.click()} className={boutonSecondaire}>
          <IconPhoto size={16} aria-hidden /> Choisir des photos
        </button>
      </div>
      <input
        ref={photoRef}
        type="file"
        accept="image/*"
        capture="environment"
        hidden
        onChange={(e) => {
          envoyer(e.target.files);
          e.target.value = "";
        }}
      />
      <input
        ref={galerieRef}
        type="file"
        accept="image/*"
        multiple
        hidden
        onChange={(e) => {
          envoyer(e.target.files);
          e.target.value = "";
        }}
      />
      {enCours && <p className="text-xs text-slate-500">Envoi en cours…</p>}
      {message && <p className={`text-xs ${message.ok ? "text-status-dispo" : "text-status-occupee"}`}>{message.texte}</p>}
    </div>
  );
}

function FacturesArticle({ article, contexte }: { article: ArticleVue; contexte: ContexteFactures }) {
  const deja = new Set(article.factures.map((f) => f.id));
  const autres = contexte.factures.filter((f) => !deja.has(f.id));
  return (
    <div className="flex flex-col gap-2 rounded-md bg-slate-50 p-3">
      {article.factures.length > 0 && (
        <ul className="flex flex-col gap-1">
          {article.factures.map((f) => (
            <li key={f.id} className="flex items-center gap-2 text-sm">
              <a href={f.url} target="_blank" rel="noreferrer" className="min-w-0 flex-1 truncate font-mono text-xs text-brand-accent hover:underline">
                {f.nomFichier}
              </a>
              <form action={lierFacture}>
                <input type="hidden" name="articleId" value={article.id} />
                <input type="hidden" name="factureId" value={f.id} />
                <input type="hidden" name="delier" value="1" />
                <button type="submit" className="text-xs text-slate-400 hover:text-status-occupee" title="La facture reste archivée">
                  Détacher
                </button>
              </form>
            </li>
          ))}
        </ul>
      )}
      {autres.length > 0 && (
        <form action={lierFacture} className="flex gap-2">
          <input type="hidden" name="articleId" value={article.id} />
          <select name="factureId" required defaultValue="" className={`${champClass} min-w-0 flex-1 py-1.5`}>
            <option value="" disabled>
              Rattacher une facture déjà archivée…
            </option>
            {autres.map((f) => (
              <option key={f.id} value={f.id}>
                {f.libelle}
              </option>
            ))}
          </select>
          <button type="submit" className={boutonSecondaire}>
            Rattacher
          </button>
        </form>
      )}
      <p className="text-xs text-slate-500">Ou une nouvelle facture, archivée aussi dans « Factures achats » :</p>
      <AjoutFacture biens={contexte.biens} fournisseurs={contexte.fournisseurs} biensInitiaux={[article.id]} />
    </div>
  );
}

function CarteArticle({
  article,
  lieux,
  contexte,
}: {
  article: ArticleVue;
  lieux: { id: string; nom: string }[];
  contexte: ContexteFactures;
}) {
  const [edition, setEdition] = useState(false);
  const [photos, setPhotos] = useState(false);
  const [factures, setFactures] = useState(false);
  const [serie, setSerie] = useState(false);
  const fermerSerie = useCallback(() => setSerie(false), []);

  if (edition) {
    return (
      <li className="rounded-lg bg-white p-4 shadow-sm">
        <FormArticle article={article} lieux={lieux} onFini={() => setEdition(false)} />
      </li>
    );
  }

  const lieu = [article.lieuNom, article.localisation].filter(Boolean).join(" · ");
  const details = [
    article.marqueModele,
    article.numeroSerie ? `N° série ${article.numeroSerie}` : null,
    article.dateAcquisition ? `acheté le ${dateFr(article.dateAcquisition)}` : null,
    article.valeurCentimes != null ? formaterEuros(article.valeurCentimes) : null,
  ].filter(Boolean);

  return (
    <li className={`flex flex-col gap-2 rounded-lg bg-white p-3 shadow-sm ${article.etat === "SORTI" ? "opacity-60" : ""}`}>
      <div className="flex gap-3">
        <button
          type="button"
          onClick={() => setPhotos((v) => !v)}
          className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-md bg-slate-100"
          aria-label={article.photos.length ? "Voir les photos" : "Ajouter une photo"}
        >
          {article.photos[0] ? (
            // eslint-disable-next-line @next/next/no-img-element -- miniature servie par l'appli, déjà réduite
            <img src={miniature(article.photos[0].id)} alt="" loading="lazy" className="h-full w-full object-cover" />
          ) : (
            <IconPhotoOff size={22} className="text-slate-400" aria-hidden />
          )}
        </button>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-slate-800">
            {article.numeroImmo !== null && <span className="font-normal text-slate-400">N°{article.numeroImmo} · </span>}
            {article.designation}
          </p>
          {details.length > 0 && <p className="text-xs text-slate-500">{details.join(" · ")}</p>}
          <p className="text-xs text-slate-500">{lieu || "Lieu non renseigné"}</p>
          <div className="mt-1 flex flex-wrap gap-1">
            <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${COULEURS_ETAT[article.etat] ?? ""}`}>
              {libelleEtat(article.etat)}
            </span>
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600">
              {article.verifieLe ? `Vu le ${dateFr(article.verifieLe)}` : "Jamais vérifié"}
            </span>
          </div>
        </div>
      </div>

      {article.remarques && <p className="whitespace-pre-line text-sm text-slate-600">{article.remarques}</p>}

      <div className="flex flex-wrap items-center gap-3">
        <form action={marquerVerifie}>
          <input type="hidden" name="id" value={article.id} />
          <button type="submit" className={boutonSecondaire}>
            Vu aujourd&apos;hui
          </button>
        </form>
        <button type="button" onClick={() => setPhotos((v) => !v)} className="text-xs font-medium text-brand-accent">
          {article.photos.length ? `${article.photos.length} photo${article.photos.length > 1 ? "s" : ""}` : "Ajouter une photo"}
        </button>
        <button type="button" onClick={() => setFactures((v) => !v)} className="text-xs font-medium text-brand-accent">
          {article.factures.length
            ? `${article.factures.length} facture${article.factures.length > 1 ? "s" : ""}`
            : "Ajouter une facture"}
        </button>
        <button type="button" onClick={() => setSerie((v) => !v)} className="text-xs font-medium text-brand-accent">
          {article.numeroSerie ? "N° de série" : "Ajouter le n° de série"}
        </button>
        <button type="button" onClick={() => setEdition(true)} className="text-xs font-medium text-slate-600 hover:text-brand-slate">
          Modifier
        </button>
        <form
          action={supprimerArticle}
          onSubmit={(e) => {
            if (
              !window.confirm(
                `Supprimer « ${article.designation} » de l'inventaire ? Pour un bien vendu ou jeté, préférez l'état « Sorti de l'inventaire », qui garde son historique.`
              )
            )
              e.preventDefault();
          }}
        >
          <input type="hidden" name="id" value={article.id} />
          <button type="submit" className="text-xs text-slate-400 hover:text-status-occupee">
            Supprimer
          </button>
        </form>
      </div>

      {serie && <SaisieSerie article={article} onFini={fermerSerie} />}

      {photos && (
        <div className="flex flex-col gap-2 rounded-md bg-slate-50 p-3">
          {article.photos.length > 0 && (
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
              {article.photos.map((p) => (
                <div key={p.id} className="flex flex-col gap-1">
                  <a href={p.url} target="_blank" rel="noreferrer" className="block aspect-square overflow-hidden rounded-md bg-slate-200">
                    {/* eslint-disable-next-line @next/next/no-img-element -- miniature servie par l'appli, déjà réduite */}
                    <img src={miniature(p.id)} alt="" loading="lazy" className="h-full w-full object-cover" />
                  </a>
                  <form
                    action={retirerPhoto}
                    onSubmit={(e) => {
                      if (!window.confirm("Retirer cette photo ? Elle part dans la corbeille du Drive (récupérable 30 jours).")) e.preventDefault();
                    }}
                  >
                    <input type="hidden" name="id" value={p.id} />
                    <button type="submit" className="text-[11px] text-slate-400 hover:text-status-occupee">
                      Retirer
                    </button>
                  </form>
                </div>
              ))}
            </div>
          )}
          {article.dossierDriveUrl && (
            <a href={article.dossierDriveUrl} target="_blank" rel="noreferrer" className="text-xs text-slate-500 underline">
              Ouvrir le dossier dans le Drive
            </a>
          )}
          <AjoutPhotos articleId={article.id} />
        </div>
      )}

      {factures && <FacturesArticle article={article} contexte={contexte} />}
    </li>
  );
}

type Filtre = "tous" | "sans_photo" | "sans_facture" | "sans_serie" | "non_verifie" | "a_reviser";
type Tri = "defaut" | "recent" | "ancien" | "cher" | "nom";

const TRIS: { cle: Tri; label: string }[] = [
  { cle: "defaut", label: "N° d'inventaire" },
  { cle: "recent", label: "Achat le plus récent" },
  { cle: "ancien", label: "Achat le plus ancien" },
  { cle: "cher", label: "Valeur d'achat" },
  { cle: "nom", label: "Désignation (A-Z)" },
];

// Tri de la liste : les biens sans date ou sans valeur passent à la fin.
function comparer(tri: Tri, a: ArticleVue, b: ArticleVue): number {
  if (tri === "nom") return a.designation.localeCompare(b.designation, "fr");
  if (tri === "cher") return (b.valeurCentimes ?? -1) - (a.valeurCentimes ?? -1);
  if (!a.dateAcquisition || !b.dateAcquisition) return Number(!a.dateAcquisition) - Number(!b.dateAcquisition);
  return tri === "recent" ? b.dateAcquisition.localeCompare(a.dateAcquisition) : a.dateAcquisition.localeCompare(b.dateAcquisition);
}

export function ListeInventaire({
  articles,
  lieux,
  debutAnneeScolaire,
  contexte,
}: {
  articles: ArticleVue[];
  lieux: { id: string; nom: string }[];
  debutAnneeScolaire: string; // ISO : « vérifié cette année » = depuis le 1er septembre
  contexte: ContexteFactures;
}) {
  const [recherche, setRecherche] = useState("");
  const [categorie, setCategorie] = useState("");
  const [lieu, setLieu] = useState("");
  const [annee, setAnnee] = useState("");
  const [etat, setEtat] = useState("");
  const [tri, setTri] = useState<Tri>("defaut");
  const [filtre, setFiltre] = useState<Filtre>("tous");
  const [sortis, setSortis] = useState(false);
  const [ajout, setAjout] = useState(false);

  // Années d'achat présentes dans l'inventaire, la plus récente en premier.
  const annees = useMemo(() => [...new Set(articles.map((a) => a.dateAcquisition?.slice(0, 4)).filter(Boolean))].sort().reverse() as string[], [articles]);
  const actifs = articles.filter((a) => sortis || etat === "SORTI" || a.etat !== "SORTI");
  const tests: Record<Filtre, (a: ArticleVue) => boolean> = {
    tous: () => true,
    sans_photo: (a) => a.photos.length === 0,
    sans_facture: (a) => a.factures.length === 0,
    sans_serie: (a) => !a.numeroSerie,
    non_verifie: (a) => !a.verifieLe || a.verifieLe < debutAnneeScolaire,
    a_reviser: (a) => a.etat === "A_REVISER" || a.etat === "HORS_SERVICE",
  };

  const visibles = useMemo(() => {
    const q = recherche.trim().toLowerCase();
    const liste = actifs.filter(
      (a) =>
        tests[filtre](a) &&
        (!categorie || a.categorie === categorie) &&
        (!lieu || a.lieuId === lieu) &&
        (!etat || a.etat === etat) &&
        (!annee || (annee === "SANS" ? !a.dateAcquisition : a.dateAcquisition?.startsWith(annee))) &&
        (!q ||
          [a.designation, a.marqueModele, a.numeroSerie, a.localisation, a.numeroImmo?.toString()]
            .filter(Boolean)
            .some((t) => t!.toLowerCase().includes(q)))
    );
    return tri === "defaut" ? liste : [...liste].sort((a, b) => comparer(tri, a, b));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- tests ne dépend que de debutAnneeScolaire
  }, [actifs, recherche, categorie, lieu, etat, annee, tri, filtre, debutAnneeScolaire]);

  const valeur = visibles.reduce((s, a) => s + (a.valeurCentimes ?? 0), 0);
  const filtres: { cle: Filtre; label: string }[] = [
    { cle: "tous", label: "Tous" },
    { cle: "non_verifie", label: "Pas vus cette année" },
    { cle: "sans_photo", label: "Sans photo" },
    { cle: "sans_facture", label: "Sans facture" },
    { cle: "sans_serie", label: "Sans n° de série" },
    { cle: "a_reviser", label: "À réviser / HS" },
  ];

  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-1">
        {filtres.map((f) => (
          <button
            key={f.cle}
            type="button"
            onClick={() => setFiltre(f.cle)}
            className={`rounded-full px-3 py-1 text-xs font-medium ${
              filtre === f.cle ? "bg-brand-slate text-white" : "bg-white text-slate-600 shadow-sm hover:bg-slate-50"
            }`}
          >
            {f.label} ({actifs.filter(tests[f.cle]).length})
          </button>
        ))}
      </div>
      <input
        type="search"
        value={recherche}
        onChange={(e) => setRecherche(e.target.value)}
        placeholder="Rechercher (désignation, marque, n° de série, n° immo.)"
        className={`${champClass} py-1.5`}
      />
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        <select value={categorie} onChange={(e) => setCategorie(e.target.value)} className={`${champClass} py-1.5`} aria-label="Type de matériel">
          <option value="">Tous les types</option>
          {CATEGORIES_INVENTAIRE.map((c) => (
            <option key={c.valeur} value={c.valeur}>
              {c.label}
            </option>
          ))}
        </select>
        <select value={lieu} onChange={(e) => setLieu(e.target.value)} className={`${champClass} py-1.5`} aria-label="Commune">
          <option value="">Tous les lieux</option>
          {lieux.map((l) => (
            <option key={l.id} value={l.id}>
              {l.nom}
            </option>
          ))}
        </select>
        <select value={etat} onChange={(e) => setEtat(e.target.value)} className={`${champClass} py-1.5`} aria-label="État du matériel">
          <option value="">Tous les états</option>
          {ETATS_MATERIEL.map((e) => (
            <option key={e.valeur} value={e.valeur}>
              {e.label}
            </option>
          ))}
        </select>
        <select value={annee} onChange={(e) => setAnnee(e.target.value)} className={`${champClass} py-1.5`} aria-label="Année d'achat">
          <option value="">Toutes les années d&apos;achat</option>
          {annees.map((a) => (
            <option key={a} value={a}>
              Acheté en {a}
            </option>
          ))}
          <option value="SANS">Sans date d&apos;achat</option>
        </select>
        <select value={tri} onChange={(e) => setTri(e.target.value as Tri)} className={`${champClass} py-1.5`} aria-label="Trier par">
          {TRIS.map((t) => (
            <option key={t.cle} value={t.cle}>
              Trier : {t.label}
            </option>
          ))}
        </select>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
        <span>
          {visibles.length} bien{visibles.length > 1 ? "s" : ""} · valeur d&apos;achat {formaterEuros(valeur)}
          {categorie && ` · ${libelleCategorie(categorie)}`}
          {etat && ` · ${libelleEtat(etat)}`}
          {annee && (annee === "SANS" ? " · sans date d'achat" : ` · achetés en ${annee}`)}
          {(categorie || etat || annee || lieu || recherche || filtre !== "tous") && (
            <button
              type="button"
              onClick={() => {
                setCategorie("");
                setEtat("");
                setAnnee("");
                setLieu("");
                setRecherche("");
                setFiltre("tous");
              }}
              className="ml-2 underline hover:text-brand-slate"
            >
              Tout afficher
            </button>
          )}
        </span>
        <label className="flex items-center gap-1.5">
          <input type="checkbox" checked={sortis} onChange={(e) => setSortis(e.target.checked)} className="accent-brand-accent" />
          Afficher les biens sortis
        </label>
      </div>

      {ajout ? (
        <div className="rounded-lg bg-white p-4 shadow-sm">
          <h2 className="mb-3 text-sm font-semibold text-brand-slate">Nouveau bien</h2>
          <FormArticle lieux={lieux} />
          <button type="button" onClick={() => setAjout(false)} className="mt-2 text-xs text-slate-500 underline">
            Fermer
          </button>
        </div>
      ) : (
        <button type="button" onClick={() => setAjout(true)} className={boutonPrincipal}>
          + Ajouter un bien
        </button>
      )}

      {visibles.length === 0 ? (
        <p className="rounded-lg bg-white p-4 text-sm text-slate-500 shadow-sm">Aucun bien.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {visibles.map((a) => (
            <CarteArticle key={a.id} article={a} lieux={lieux} contexte={contexte} />
          ))}
        </ul>
      )}
    </section>
  );
}
