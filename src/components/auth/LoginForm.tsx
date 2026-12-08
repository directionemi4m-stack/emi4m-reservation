"use client";

import Link from "next/link";
import { useActionState } from "react";
import { connecter, type EtatConnexion } from "@/app/(auth)/login/actions";

export function LoginForm({ erreurInitiale }: { erreurInitiale?: string | null }) {
  const etatInitial: EtatConnexion = erreurInitiale
    ? { statut: "erreur", message: erreurInitiale }
    : { statut: "idle" };
  const [etat, action, enCours] = useActionState(connecter, etatInitial);

  return (
    <form action={action} className="flex flex-col gap-4">
      <label className="flex flex-col gap-1 text-sm font-medium text-slate-700">
        Adresse email
        <input
          type="email"
          name="email"
          required
          autoComplete="email"
          placeholder="prenom.nom@exemple.fr"
          className="rounded-md border border-slate-300 px-3 py-2 text-base focus:border-brand-accent focus:outline-none focus:ring-2 focus:ring-brand-accent/30"
        />
      </label>
      <label className="flex flex-col gap-1 text-sm font-medium text-slate-700">
        Mot de passe
        <input
          type="password"
          name="password"
          required
          autoComplete="current-password"
          className="rounded-md border border-slate-300 px-3 py-2 text-base focus:border-brand-accent focus:outline-none focus:ring-2 focus:ring-brand-accent/30"
        />
      </label>
      {etat.statut === "erreur" && <p className="text-sm text-red-600">{etat.message}</p>}
      <button
        type="submit"
        aria-busy={enCours}
        disabled={enCours}
        className="rounded-md bg-brand-accent px-4 py-2 font-semibold text-white transition hover:bg-brand-accent/90 disabled:opacity-60"
      >
        {enCours ? "Connexion…" : "Se connecter"}
      </button>
      <Link href="/mot-de-passe-oublie" className="text-center text-sm text-brand-accent hover:underline">
        Mot de passe oublié ?
      </Link>
    </form>
  );
}
