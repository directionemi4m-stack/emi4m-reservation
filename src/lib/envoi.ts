// L'hébergement refuse tout envoi de plus de 4,5 Mo (formulaire entier). Jusqu'à 3 Mo, les
// fichiers partent avec le formulaire ; au-delà, ils partent d'abord en morceaux de 3 Mo
// (/api/envoi) et le formulaire n'emporte que leur numéro d'envoi (champ « nom__envoi »).
export const LIMITE_DIRECTE = 3 * 1024 * 1024;
export const TAILLE_MORCEAU = 3 * 1024 * 1024;
export const TAILLE_MAX_ENVOI = 10 * 1024 * 1024;
export const SUFFIXE_ENVOI = "__envoi";
export const ID_ENVOI = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export const tailleTexte = (octets: number) => `${(octets / 1024 / 1024).toFixed(1).replace(".", ",")} Mo`;

export function erreurTaille(octets: number): string | null {
  if (octets <= TAILLE_MAX_ENVOI) return null;
  return `Fichier trop lourd (${tailleTexte(octets)}, 10 Mo au plus). Réenregistrez le PDF en taille réduite (Word : Enregistrer sous › PDF › Taille minimale), ou photographiez les pages avec « Photographier ».`;
}
