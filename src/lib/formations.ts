export const TYPES_DOCUMENT_FORMATION = [
  { valeur: "CONVOCATION", label: "Convocation", nominatif: true },
  { valeur: "ATTESTATION", label: "Attestation", nominatif: true },
  { valeur: "PROGRAMME", label: "Programme (lu par les participants)", nominatif: false },
  { valeur: "ADMINISTRATIF", label: "Devis, convention… (direction seulement)", nominatif: false },
] as const;

export type TypeDocumentFormation = (typeof TYPES_DOCUMENT_FORMATION)[number]["valeur"];

export const estTypeDocumentFormation = (t: string): t is TypeDocumentFormation => TYPES_DOCUMENT_FORMATION.some((x) => x.valeur === t);
export const estNominatif = (t: TypeDocumentFormation) => TYPES_DOCUMENT_FORMATION.find((x) => x.valeur === t)!.nominatif;

// La direction lit tout. Un salarié lit ses propres documents, et le programme des formations
// auxquelles il participe.
export function documentLisible(
  doc: { type: TypeDocumentFormation; userId: string | null },
  lecteur: { id: string; estDirection: boolean; participe: boolean }
): boolean {
  if (lecteur.estDirection) return true;
  if (estNominatif(doc.type)) return doc.userId === lecteur.id;
  return doc.type === "PROGRAMME" && lecteur.participe;
}

const simplifier = (t: string) => ` ${t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z]+/g, " ").trim()} `;

// « Convocation_EPI_Alice_BROUARD.pdf » : le salarié dont le nom de famille figure dans le
// nom du fichier. Rien si aucun, ou si le doute subsiste (le prénom départage).
export function salarieDuFichier<T extends { nom: string; prenom: string }>(nomFichier: string, salaries: T[]): T | null {
  const fichier = simplifier(nomFichier);
  const parNom = salaries.filter((s) => fichier.includes(simplifier(s.nom)));
  if (parNom.length <= 1) return parNom[0] ?? null;
  const parPrenom = parNom.filter((s) => fichier.includes(simplifier(s.prenom)));
  return parPrenom.length === 1 ? parPrenom[0] : null;
}
