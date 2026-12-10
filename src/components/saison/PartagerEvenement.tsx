"use client";

import { useState, useSyncExternalStore } from "react";
import { IconBrandFacebook, IconBrandWhatsapp, IconDownload, IconLink, IconMail, IconShare } from "@tabler/icons-react";

// Boutons de partage d'un événement, comme sur les sites de salles de concert : le bouton
// « Partager » ouvre le menu du téléphone (Instagram, Facebook, WhatsApp, SMS…) avec l'affiche
// jointe quand c'est possible ; Facebook et WhatsApp ont aussi leur bouton direct.
export function PartagerEvenement({
  url,
  titre,
  date,
  afficheUrl,
  nomFichierAffiche,
}: {
  url: string;
  titre: string;
  date: string;
  afficheUrl: string | null;
  nomFichierAffiche: string;
}) {
  // Le menu de partage du téléphone n'existe que dans le navigateur (et pas sur tous).
  const peutPartager = useSyncExternalStore(
    () => () => {},
    () => typeof navigator.share === "function",
    () => false
  );
  const [message, setMessage] = useState<string | null>(null);
  const texte = `${titre} · ${date}`;

  async function partager() {
    setMessage(null);
    try {
      if (afficheUrl) {
        const blob = await fetch(afficheUrl).then((r) => r.blob());
        const fichier = new File([blob], nomFichierAffiche, { type: "image/jpeg" });
        if (navigator.canShare?.({ files: [fichier] })) {
          // Avec l'image jointe, beaucoup d'applis ignorent le lien : on le met dans le texte.
          await navigator.share({ files: [fichier], title: titre, text: `${texte}\n${url}` });
          return;
        }
      }
      await navigator.share({ title: titre, text: texte, url });
    } catch (e) {
      if ((e as Error).name !== "AbortError") setMessage("Partage impossible depuis cet appareil : copiez le lien.");
    }
  }

  async function copier() {
    try {
      await navigator.clipboard.writeText(url);
      setMessage("Lien copié : collez-le dans votre publication ou votre message.");
    } catch {
      setMessage(url);
    }
  }

  const bouton = "inline-flex items-center gap-1.5 rounded-md border px-3 py-2 text-sm font-medium transition-colors";
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-2">
        {peutPartager && (
          <button type="button" onClick={partager} className={`${bouton} border-brand-accent bg-brand-accent text-white hover:opacity-90`}>
            <IconShare size={18} /> Partager
          </button>
        )}
        <a
          href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`}
          target="_blank"
          rel="noopener noreferrer"
          className={`${bouton} border-[#1877F2] text-[#1877F2] hover:bg-[#1877F2]/10`}
        >
          <IconBrandFacebook size={18} /> Facebook
        </a>
        <a
          href={`https://wa.me/?text=${encodeURIComponent(`${texte}\n${url}`)}`}
          target="_blank"
          rel="noopener noreferrer"
          className={`${bouton} border-[#1FAF38] text-[#1FAF38] hover:bg-[#1FAF38]/10`}
        >
          <IconBrandWhatsapp size={18} /> WhatsApp
        </a>
        <a
          href={`mailto:?subject=${encodeURIComponent(titre)}&body=${encodeURIComponent(`${texte}\n\n${url}`)}`}
          className={`${bouton} border-slate-300 text-slate-700 hover:bg-slate-100`}
        >
          <IconMail size={18} /> Mail
        </a>
        <button type="button" onClick={copier} className={`${bouton} border-slate-300 text-slate-700 hover:bg-slate-100`}>
          <IconLink size={18} /> Copier le lien
        </button>
        {afficheUrl && (
          <a href={afficheUrl} download={nomFichierAffiche} className={`${bouton} border-slate-300 text-slate-700 hover:bg-slate-100`}>
            <IconDownload size={18} /> Affiche
          </a>
        )}
      </div>
      {afficheUrl && (
        <p className="text-xs text-slate-500">
          Instagram : sur téléphone, « Partager » propose directement Instagram (publication ou story). Sinon, téléchargez l&apos;affiche et
          publiez-la depuis l&apos;appli Instagram, avec le lien en bio ou en story.
        </p>
      )}
      {message && <p className="break-all text-xs text-slate-600">{message}</p>}
    </div>
  );
}
