"use client";

import { useEffect } from "react";

const VERSION = process.env.NEXT_PUBLIC_VERSION_APPLI ?? "";

// L'appli reste souvent ouverte des heures (téléphone, onglet). Après une mise à jour, ses
// boutons d'envoi visent l'ancienne version et échouent : quand on revient sur l'appli, on
// vérifie la version et on recharge si besoin (jamais pendant qu'on est en train de taper).
export function VerifVersion() {
  useEffect(() => {
    if (!VERSION) return;
    let enCours = false;
    async function verifier() {
      if (enCours || document.visibilityState !== "visible") return;
      enCours = true;
      try {
        const r = await fetch("/api/version", { cache: "no-store" });
        const { version } = (await r.json()) as { version?: string };
        if (version && version !== VERSION) window.location.reload();
      } catch {
        // Hors connexion : on réessaiera au prochain retour sur la page.
      } finally {
        enCours = false;
      }
    }
    document.addEventListener("visibilitychange", verifier);
    return () => document.removeEventListener("visibilitychange", verifier);
  }, []);
  return null;
}
