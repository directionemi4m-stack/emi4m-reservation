"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { detecterCoins, dimensionsSortie, nettoyer, redresser, type ModeScan, type Pixels, type Point } from "@/lib/scanDocument";

const COTE_SOURCE = 2600; // photo de travail (les téléphones prennent 4000 px et plus)
const COTE_SORTIE = 2000; // page archivée : lisible, et légère à envoyer
const COTE_DETECTION = 360;
const CLE_MODE = "emi4m-mode-scan";

const MODES: { valeur: ModeScan; libelle: string }[] = [
  { valeur: "document", libelle: "Document" },
  { valeur: "couleur", libelle: "Couleur" },
  { valeur: "photo", libelle: "Photo brute" },
];

function lireModeMemorise(): ModeScan {
  try {
    const m = localStorage.getItem(CLE_MODE);
    if (m === "document" || m === "couleur" || m === "photo") return m;
  } catch {}
  return "document";
}

function canvasDe(l: number, h: number) {
  const c = document.createElement("canvas");
  c.width = l;
  c.height = h;
  return c;
}

const pixelsDe = (c: HTMLCanvasElement): Pixels => {
  const d = c.getContext("2d")!.getImageData(0, 0, c.width, c.height);
  return { data: d.data, width: d.width, height: d.height };
};

function versCanvas(p: Pixels) {
  const c = canvasDe(p.width, p.height);
  c.getContext("2d")!.putImageData(new ImageData(new Uint8ClampedArray(p.data), p.width, p.height), 0, 0);
  return c;
}

const versJpeg = (c: HTMLCanvasElement, qualite: number) =>
  new Promise<Blob>((ok, ko) => c.toBlob((b) => (b ? ok(b) : ko(new Error("conversion"))), "image/jpeg", qualite));

const coinsParDefaut = (l: number, h: number): Point[] => {
  const m = 0.04;
  return [
    { x: l * m, y: h * m },
    { x: l * (1 - m), y: h * m },
    { x: l * (1 - m), y: h * (1 - m) },
    { x: l * m, y: h * (1 - m) },
  ];
};

const pause = () => new Promise((r) => setTimeout(r, 30));

// Écran plein du « scanner » : la feuille est repérée sur la photo, on ajuste les 4 coins
// au doigt si besoin, puis l'aperçu redressé et nettoyé (Document, Couleur ou Photo brute).
function EditeurScan({
  fichier,
  page,
  total,
  onFin,
}: {
  fichier: File;
  page: number;
  total: number;
  onFin: (resultat: Blob | null) => void;
}) {
  const [source, setSource] = useState<{ canvas: HTMLCanvasElement; url: string } | null>(null);
  const [coins, setCoins] = useState<Point[]>([]);
  const [etape, setEtape] = useState<"recadrage" | "apercu">("recadrage");
  // Monté seulement après le choix d'une photo (jamais rendu côté serveur) : on peut lire
  // directement le dernier mode utilisé.
  const [mode, setMode] = useState<ModeScan>(lireModeMemorise);
  const [apercu, setApercu] = useState<string | null>(null);
  const [occupe, setOccupe] = useState<string | null>("Recherche de la page…");
  const [erreur, setErreur] = useState<string | null>(null);
  const redresse = useRef<Pixels | null>(null);
  const svg = useRef<SVGSVGElement>(null);
  const glisse = useRef<number | null>(null);
  // Zone d'affichage mesurée : la photo y est posée à la bonne taille, pour que le cadre des
  // coins tombe exactement dessus (téléphone en portrait comme en paysage).
  const zone = useRef<HTMLDivElement>(null);
  const [place, setPlace] = useState({ l: 0, h: 0 });
  useEffect(() => {
    const el = zone.current;
    if (!el) return;
    const mesurer = () => setPlace({ l: el.clientWidth - 24, h: el.clientHeight });
    mesurer();
    const obs = new ResizeObserver(mesurer);
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  // Lecture de la photo (remise à l'endroit), puis repérage de la feuille.
  useEffect(() => {
    let annule = false;
    let url: string | null = null;
    (async () => {
      try {
        const image = await createImageBitmap(fichier);
        const e = Math.min(1, COTE_SOURCE / Math.max(image.width, image.height));
        const canvas = canvasDe(Math.round(image.width * e), Math.round(image.height * e));
        canvas.getContext("2d")!.drawImage(image, 0, 0, canvas.width, canvas.height);
        image.close();
        const ed = Math.min(1, COTE_DETECTION / Math.max(canvas.width, canvas.height));
        const petit = canvasDe(Math.round(canvas.width * ed), Math.round(canvas.height * ed));
        petit.getContext("2d")!.drawImage(canvas, 0, 0, petit.width, petit.height);
        const trouves = detecterCoins(pixelsDe(petit));
        url = URL.createObjectURL(await versJpeg(canvas, 0.85));
        if (annule) return;
        setSource({ canvas, url });
        setCoins(
          trouves
            ? trouves.map((p) => ({ x: (p.x + 0.5) / ed, y: (p.y + 0.5) / ed }))
            : coinsParDefaut(canvas.width, canvas.height)
        );
        setOccupe(null);
      } catch {
        if (!annule) setErreur("Cette photo n'a pas pu être lue (format non pris en charge).");
      }
    })();
    return () => {
      annule = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [fichier]);

  useEffect(() => () => void (apercu && URL.revokeObjectURL(apercu)), [apercu]);

  const pointDepuis = (e: React.PointerEvent) => {
    const r = svg.current!.getBoundingClientRect();
    const l = source!.canvas.width;
    const h = source!.canvas.height;
    return {
      x: Math.min(l, Math.max(0, ((e.clientX - r.left) / r.width) * l)),
      y: Math.min(h, Math.max(0, ((e.clientY - r.top) / r.height) * h)),
    };
  };

  const rendre = useCallback(async (m: ModeScan) => {
    if (!redresse.current) return;
    setOccupe("Nettoyage…");
    await pause();
    const c = versCanvas(nettoyer(redresse.current, m));
    const url = URL.createObjectURL(await versJpeg(c, 0.85));
    setApercu(url);
    setOccupe(null);
  }, []);

  async function versApercu() {
    if (!source) return;
    setOccupe("Redressement…");
    await pause();
    const { largeur, hauteur } = dimensionsSortie(coins, COTE_SORTIE);
    redresse.current = redresser(pixelsDe(source.canvas), coins, largeur, hauteur);
    setEtape("apercu");
    await rendre(mode);
  }

  async function changerMode(m: ModeScan) {
    setMode(m);
    try {
      localStorage.setItem(CLE_MODE, m);
    } catch {}
    await rendre(m);
  }

  async function garder() {
    if (!redresse.current) return;
    setOccupe("Enregistrement…");
    await pause();
    onFin(await versJpeg(versCanvas(nettoyer(redresse.current, mode)), 0.85));
  }

  const l = source?.canvas.width ?? 1;
  const h = source?.canvas.height ?? 1;
  const r = Math.max(l, h) * 0.022;
  const bouton = "rounded-md px-3 py-2 text-sm font-semibold disabled:opacity-50";

  return (
    <div className="fixed inset-0 z-[100] flex flex-col bg-slate-900 text-white" role="dialog" aria-modal="true" aria-label="Scanner un document">
      <div className="flex items-center justify-between gap-2 px-4 py-3 text-sm">
        <span className="font-semibold">
          {total > 1 ? `Page ${page}/${total} · ` : ""}
          {etape === "recadrage" ? "Ajustez les coins sur la feuille" : "Aperçu du scan"}
        </span>
        <button type="button" onClick={() => onFin(null)} className="text-slate-300 underline">
          {total > 1 ? "Ignorer cette photo" : "Annuler"}
        </button>
      </div>

      <div ref={zone} className="relative flex min-h-0 flex-1 items-center justify-center px-3">
        {erreur ? (
          <p className="text-sm text-red-300">{erreur}</p>
        ) : etape === "recadrage" && source ? (
          <div
            className="relative touch-none select-none"
            style={{ width: Math.max(0, Math.min(place.l / l, place.h / h) * l), height: Math.max(0, Math.min(place.l / l, place.h / h) * h) }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={source.url} alt="Photo à recadrer" className="h-full w-full object-contain" draggable={false} />
            <svg
              ref={svg}
              viewBox={`0 0 ${l} ${h}`}
              preserveAspectRatio="none"
              className="absolute inset-0 h-full w-full"
              onPointerMove={(e) => {
                if (glisse.current == null) return;
                const p = pointDepuis(e);
                setCoins((c) => c.map((q, i) => (i === glisse.current ? p : q)));
              }}
              onPointerUp={() => (glisse.current = null)}
              onPointerCancel={() => (glisse.current = null)}
            >
              <polygon points={coins.map((p) => `${p.x},${p.y}`).join(" ")} fill="rgba(56,189,248,0.15)" stroke="#38bdf8" strokeWidth={r * 0.25} />
              {coins.map((p, i) => (
                <g key={i}>
                  <circle cx={p.x} cy={p.y} r={r} fill="rgba(255,255,255,0.25)" stroke="#38bdf8" strokeWidth={r * 0.25} />
                  <circle
                    cx={p.x}
                    cy={p.y}
                    r={r * 3}
                    fill="transparent"
                    style={{ cursor: "grab" }}
                    onPointerDown={(e) => {
                      glisse.current = i;
                      svg.current?.setPointerCapture(e.pointerId);
                    }}
                  />
                </g>
              ))}
            </svg>
          </div>
        ) : etape === "apercu" && apercu ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={apercu} alt="Aperçu du scan" className="max-h-full max-w-full bg-white object-contain shadow-lg" />
        ) : null}
        {occupe && !erreur && (
          <div className="absolute inset-0 flex items-center justify-center bg-slate-900/60 text-sm">{occupe}</div>
        )}
      </div>

      <div className="flex flex-col gap-3 px-4 py-4">
        {etape === "apercu" && (
          <div className="flex justify-center gap-2">
            {MODES.map((m) => (
              <button
                key={m.valeur}
                type="button"
                disabled={!!occupe}
                onClick={() => changerMode(m.valeur)}
                className={`rounded-full border px-3 py-1 text-xs ${mode === m.valeur ? "border-sky-400 bg-sky-400 text-slate-900" : "border-slate-500 text-slate-200"}`}
              >
                {m.libelle}
              </button>
            ))}
          </div>
        )}
        <div className="flex flex-wrap justify-between gap-2">
          {erreur ? (
            <button type="button" onClick={() => onFin(null)} className={`${bouton} bg-white text-slate-900`}>
              Fermer
            </button>
          ) : etape === "recadrage" ? (
            <>
              <button
                type="button"
                disabled={!source}
                onClick={() => setCoins([{ x: 0, y: 0 }, { x: l, y: 0 }, { x: l, y: h }, { x: 0, y: h }])}
                className={`${bouton} border border-slate-500 text-slate-200`}
              >
                Toute la photo
              </button>
              <button type="button" disabled={!source || !!occupe} onClick={versApercu} className={`${bouton} bg-sky-400 text-slate-900`}>
                Suivant
              </button>
            </>
          ) : (
            <>
              <button type="button" disabled={!!occupe} onClick={() => setEtape("recadrage")} className={`${bouton} border border-slate-500 text-slate-200`}>
                ← Recadrer
              </button>
              <button type="button" disabled={!!occupe} onClick={garder} className={`${bouton} bg-sky-400 text-slate-900`}>
                ✓ Garder la page
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

// Le scanner pour un composant : scanner(photos) ouvre l'écran pour chaque photo et rend
// les pages gardées (JPEG redressés, 2000 px au plus) ; à placer : {editeurScan}.
export function useScanner(): { scanner: (photos: File[]) => Promise<Blob[]>; editeurScan: ReactNode } {
  const [enCours, setEnCours] = useState<{ fichier: File; page: number; total: number; id: number; fin: (b: Blob | null) => void } | null>(null);
  const compteur = useRef(0);

  const scanner = useCallback(async (photos: File[]) => {
    const pages: Blob[] = [];
    for (let i = 0; i < photos.length; i++) {
      const b = await new Promise<Blob | null>((fin) =>
        setEnCours({ fichier: photos[i], page: i + 1, total: photos.length, id: ++compteur.current, fin })
      );
      if (b) pages.push(b);
    }
    setEnCours(null);
    return pages;
  }, []);

  const editeurScan = enCours
    ? createPortal(
        <EditeurScan key={enCours.id} fichier={enCours.fichier} page={enCours.page} total={enCours.total} onFin={enCours.fin} />,
        document.body
      )
    : null;
  return { scanner, editeurScan };
}
