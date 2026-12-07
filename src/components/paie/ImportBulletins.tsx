"use client";

import { useRef, useState } from "react";
import { importerBulletins } from "@/app/(app)/admin/paie/actions";

const champClass =
  "rounded-md border border-slate-300 bg-white px-3 py-2 text-sm focus:border-brand-accent focus:outline-none focus:ring-2 focus:ring-brand-accent/30";

// Import des PDF reçus du cabinet : un fichier par salarié, ou un seul PDF avec tous les
// bulletins du mois. Les fichiers partent un par un (taille), avec un compte rendu pour chacun.
export function ImportBulletins({ moisParDefaut }: { moisParDefaut: string }) {
  const fichiers = useRef<HTMLInputElement>(null);
  const [mois, setMois] = useState(moisParDefaut);
  const [lignes, setLignes] = useState<{ ok: boolean; texte: string }[]>([]);
  const [enCours, setEnCours] = useState<string | null>(null);

  async function importer(e: React.FormEvent) {
    e.preventDefault();
    const liste = [...(fichiers.current?.files ?? [])];
    if (!liste.length) return setLignes([{ ok: false, texte: "Choisissez un ou plusieurs PDF." }]);
    setLignes([]);
    for (const [i, f] of liste.entries()) {
      setEnCours(`${i + 1}/${liste.length} : ${f.name}`);
      const fd = new FormData();
      fd.set("fichier", f);
      fd.set("mois", mois);
      try {
        const r = await importerBulletins({ succes: true }, fd);
        setLignes((l) => [...l, { ok: r.succes, texte: r.message ?? f.name }]);
      } catch {
        setLignes((l) => [...l, { ok: false, texte: `${f.name} : l'envoi a échoué (fichier trop lourd ?).` }]);
      }
    }
    setEnCours(null);
    if (fichiers.current) fichiers.current.value = "";
  }

  return (
    <form onSubmit={importer} className="flex flex-col gap-3 rounded-lg bg-white p-4 shadow-sm">
      <div>
        <h2 className="text-sm font-semibold text-brand-slate">Importer des bulletins</h2>
        <p className="text-xs text-slate-500">
          Un PDF par salarié, ou un seul PDF avec tous les bulletins du mois : l&apos;appli le découpe et reconnaît chaque salarié et le mois. Une
          nouvelle version (V2, bulletin corrigé) remplace l&apos;ancienne. Ce qu&apos;elle ne reconnaît pas vous attend dans « À attribuer ».
        </p>
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-xs font-medium text-slate-600">
          PDF (plusieurs possibles)
          <input ref={fichiers} type="file" accept="application/pdf,.pdf" multiple className="text-sm" />
        </label>
        <label className="flex flex-col gap-1 text-xs font-medium text-slate-600">
          Mois, si le bulletin ne l&apos;indique pas
          <input type="month" value={mois} onChange={(e) => setMois(e.target.value)} className={champClass} />
        </label>
        <button type="submit" disabled={!!enCours} className="rounded-md bg-brand-accent px-4 py-2 text-sm font-semibold text-white hover:bg-brand-accent/90 disabled:opacity-60">
          {enCours ? "Import…" : "Importer"}
        </button>
      </div>
      {enCours && <p className="text-xs text-slate-500">En cours : {enCours}</p>}
      {lignes.length > 0 && (
        <ul className="flex flex-col gap-0.5 text-sm">
          {lignes.map((l, i) => (
            <li key={i} className={l.ok ? "text-emerald-800" : "text-status-occupee"}>
              {l.ok ? "✓" : "✗"} {l.texte}
            </li>
          ))}
        </ul>
      )}
    </form>
  );
}
