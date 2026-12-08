"use client";

import { useLinkStatus } from "next/link";
import { createPortal } from "react-dom";
import { RoueCentrale } from "@/components/ui/Roue";

// Placé dans un lien : tant que la page demandée n'est pas prête (lien pas encore préparé),
// une roue tourne au milieu de l'écran. Si la page arrive en moins de 120 ms, rien ne
// s'affiche (pas de clignotement). Affiché via un portail, car le menu du bas (flou) et les
// tuiles (effet au clic) empêcheraient un placement fixe à l'écran.
export function AttenteLien() {
  const { pending } = useLinkStatus();
  if (!pending || typeof document === "undefined") return null;
  return createPortal(<RoueCentrale />, document.body);
}
