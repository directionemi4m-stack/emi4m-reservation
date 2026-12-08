"use client";

import { useLinkStatus } from "next/link";
import { createPortal } from "react-dom";
import { Roue } from "@/components/ui/Roue";

// Placé dans un lien : tant que la page demandée n'est pas prête (lien pas encore préparé),
// une barre glisse en haut de l'écran et une roue tourne. Si la page arrive en moins de
// 120 ms, rien ne s'affiche (pas de clignotement). Affiché via un portail, car le menu du bas
// (flou) et les tuiles (effet au clic) empêcheraient un placement fixe à l'écran.
export function AttenteLien() {
  const { pending } = useLinkStatus();
  if (!pending || typeof document === "undefined") return null;
  return createPortal(
    <div className="attente-differee pointer-events-none fixed inset-x-0 top-0 z-50" role="status">
      <div className="h-1 w-full overflow-hidden bg-brand-accent/15">
        <div className="barre-chargement h-full w-2/5 rounded-full bg-brand-accent" />
      </div>
      <div className="mx-auto mt-2 flex w-fit items-center gap-2 rounded-full bg-white px-3 py-1.5 text-sm font-medium text-brand-accent shadow-md ring-1 ring-slate-200">
        <Roue className="h-4 w-4" />
        Chargement…
      </div>
    </div>,
    document.body
  );
}
