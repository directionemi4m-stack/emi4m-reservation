"use client";

import { useState } from "react";
import { champClass, FormSante, libelleClass } from "@/components/sante/FormSante";
import { enregistrerPagePublique } from "@/app/(app)/saison/actions";
import { reduirePhoto } from "@/lib/imageNavigateur";
import type { EtatSoumission } from "@/lib/useSoumission";

// Affiche, texte pour le public et publication de la page à partager (direction).
// L'affiche est réduite par le navigateur (1600 px, JPEG) : assez nette pour Facebook et
// Instagram, assez légère pour s'ouvrir vite sur un téléphone.
export function FormPagePublique({
  evenementId,
  textePublic,
  pagePublique,
  afficheUrl,
}: {
  evenementId: string;
  textePublic: string | null;
  pagePublique: boolean;
  afficheUrl: string | null;
}) {
  const [apercu, setApercu] = useState<string | null>(afficheUrl);

  async function envoyer(etat: EtatSoumission, fd: FormData): Promise<EtatSoumission> {
    const fichier = fd.get("affiche");
    if (fichier instanceof File && fichier.size > 0) {
      if (!fichier.type.startsWith("image/")) return { succes: false, message: "L'affiche doit être une image (JPG ou PNG). Depuis Canva : Partager › Télécharger › PNG." };
      try {
        const reduite = await reduirePhoto(fichier, 1600, 0.88);
        const image = await createImageBitmap(reduite);
        fd.set("largeur", String(image.width));
        fd.set("hauteur", String(image.height));
        image.close();
        fd.set("affiche", new File([reduite], "affiche.jpg", { type: "image/jpeg" }));
      } catch {
        return { succes: false, message: "Image illisible : essayez en JPG ou PNG." };
      }
    }
    return enregistrerPagePublique(etat, fd);
  }

  return (
    <FormSante action={envoyer} libelle="Enregistrer" className="grid gap-3 sm:grid-cols-[160px_1fr]">
      <input type="hidden" name="id" value={evenementId} />
      <div className="flex flex-col gap-2">
        {apercu ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={apercu} alt="Affiche" className="w-40 rounded-md border border-slate-200 object-contain" />
        ) : (
          <div className="flex h-52 w-40 items-center justify-center rounded-md border border-dashed border-slate-300 text-center text-xs text-slate-400">
            Pas encore d&apos;affiche
          </div>
        )}
      </div>
      <div className="flex min-w-0 flex-col gap-3">
        <label className={libelleClass}>
          Affiche (image JPG ou PNG)
          <input
            type="file"
            name="affiche"
            accept="image/*"
            className="text-sm"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) setApercu(URL.createObjectURL(f));
            }}
          />
        </label>
        {afficheUrl && (
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input type="checkbox" name="retirerAffiche" value="1" className="accent-brand-accent" />
            Retirer l&apos;affiche
          </label>
        )}
        <label className={libelleClass}>
          Texte pour le public (facultatif)
          <textarea
            name="textePublic"
            defaultValue={textePublic ?? ""}
            rows={3}
            maxLength={2000}
            placeholder="Ex. : Musique live sur des courts métrages ! Entrée libre."
            className={champClass}
          />
          <span className="font-normal text-slate-400">La description de l&apos;événement reste interne et n&apos;apparaît pas sur la page publique.</span>
        </label>
        <label className="flex items-start gap-2 text-sm text-slate-700">
          <input type="checkbox" name="pagePublique" defaultChecked={pagePublique} className="mt-0.5 accent-brand-accent" />
          <span>
            Publier la page : visible par tous avec le lien, et partageable par les profs.
            <span className="block text-xs text-slate-500">Elle montre l&apos;affiche, la date, le lieu et les œuvres jouées, sans le nom des élèves.</span>
          </span>
        </label>
      </div>
    </FormSante>
  );
}
