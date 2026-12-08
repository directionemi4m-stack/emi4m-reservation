"use client";

import Link from "next/link";
import { useRef, useState, type ComponentProps } from "react";
import { AttenteLien } from "./AttenteLien";

// Lien qui prépare toute la page (données comprises) dès que l'on montre l'intention de
// cliquer : souris posée un instant sur le lien, doigt qui touche l'écran, ou focus au
// clavier. Au clic, la page est souvent déjà là. Avant cela, seul l'écran d'attente est
// préparé (comportement normal de Next), pour ne pas calculer des pages jamais ouvertes.
// Le court délai au survol évite de préparer chaque lien quand la souris ne fait que passer.
const DELAI_SURVOL_MS = 80;

export function LienRapide({ onMouseEnter, onMouseLeave, onTouchStart, onFocus, children, ...props }: ComponentProps<typeof Link>) {
  const [intention, setIntention] = useState(false);
  const minuteur = useRef<ReturnType<typeof setTimeout> | null>(null);
  const annuler = () => {
    if (minuteur.current) clearTimeout(minuteur.current);
    minuteur.current = null;
  };

  // Liens externes (Drive) : rien à préparer.
  if (props.target === "_blank")
    return (
      <Link {...props} onMouseEnter={onMouseEnter} onMouseLeave={onMouseLeave} onTouchStart={onTouchStart} onFocus={onFocus}>
        {children}
      </Link>
    );

  return (
    <Link
      {...props}
      prefetch={intention ? true : "auto"}
      onMouseEnter={(e) => {
        onMouseEnter?.(e);
        if (!intention && !minuteur.current) minuteur.current = setTimeout(() => setIntention(true), DELAI_SURVOL_MS);
      }}
      onMouseLeave={(e) => {
        onMouseLeave?.(e);
        annuler();
      }}
      onTouchStart={(e) => {
        onTouchStart?.(e);
        setIntention(true);
      }}
      onFocus={(e) => {
        onFocus?.(e);
        setIntention(true);
      }}
    >
      {children}
      <AttenteLien />
    </Link>
  );
}
