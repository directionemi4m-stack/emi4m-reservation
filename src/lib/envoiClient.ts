import { LIMITE_DIRECTE, SUFFIXE_ENVOI, TAILLE_MORCEAU } from "@/lib/envoi";

// Envoie un fichier en morceaux de 3 Mo (cf. lib/envoi.ts) ; renvoie son numéro d'envoi.
export async function deposerEnMorceaux(fichier: Blob, nom: string): Promise<string> {
  const id = crypto.randomUUID();
  const nombre = Math.max(1, Math.ceil(fichier.size / TAILLE_MORCEAU));
  for (let rang = 0; rang < nombre; rang++) {
    const r = await fetch("/api/envoi", {
      method: "POST",
      headers: { "x-envoi": id, "x-rang": String(rang), "x-nom": encodeURIComponent(nom), "x-type": fichier.type || "application/octet-stream" },
      body: fichier.slice(rang * TAILLE_MORCEAU, (rang + 1) * TAILLE_MORCEAU),
    }).catch(() => null);
    if (!r?.ok) {
      const detail = r ? ((await r.json().catch(() => null)) as { erreur?: string } | null)?.erreur : null;
      throw new Error(detail ?? "L'envoi du fichier a été interrompu (connexion ?). Réessayez.");
    }
  }
  return id;
}

// Joint des fichiers à un formulaire construit à la main : directement s'ils sont légers,
// sinon envoyés d'abord en morceaux (le formulaire n'emporte que leurs numéros).
export async function joindreFichiers(fd: FormData, nom: string, fichiers: { contenu: Blob; nom: string }[]) {
  if (fichiers.reduce((s, f) => s + f.contenu.size, 0) <= LIMITE_DIRECTE) {
    for (const f of fichiers) fd.append(nom, f.contenu, f.nom);
    return;
  }
  for (const f of fichiers) fd.append(nom + SUFFIXE_ENVOI, await deposerEnMorceaux(f.contenu, f.nom));
}
