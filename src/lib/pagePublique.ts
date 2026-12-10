// Page publique d'un événement (affiche et programme à partager). Module pur.

export interface OeuvrePublique {
  titre: string;
  compositeur: string;
  arrangeur: string | null;
}

// Les œuvres jouées, dans l'ordre de passage et sans doublon : la page publique ne nomme
// jamais les élèves (des mineurs pour la plupart).
// Une inscription ancienne sans détail des œuvres garde son résumé (« Menuet (Bach) »).
export function oeuvresPubliques(inscriptions: { morceaux: OeuvrePublique[]; programme?: string }[]): OeuvrePublique[] {
  const vues = new Set<string>();
  const oeuvres: OeuvrePublique[] = [];
  for (const i of inscriptions) {
    const morceaux = i.morceaux.length || !i.programme?.trim() ? i.morceaux : [{ titre: i.programme.trim(), compositeur: "", arrangeur: null }];
    for (const m of morceaux) {
      const net = (t: string) => t.toLowerCase().replace(/\s+/g, " ").trim();
      const cle = `${net(m.titre)}|${net(m.compositeur)}`;
      if (vues.has(cle)) continue;
      vues.add(cle);
      oeuvres.push({ titre: m.titre, compositeur: m.compositeur, arrangeur: m.arrangeur });
    }
  }
  return oeuvres;
}

// « Mercredi 16 décembre 2026 à 17h30 »
export function dateEvenement(date: Date, heureDebutMinutes: number | null): string {
  const jour = date.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  const texte = jour.charAt(0).toUpperCase() + jour.slice(1);
  if (heureDebutMinutes === null) return texte;
  const h = Math.floor(heureDebutMinutes / 60);
  const m = heureDebutMinutes % 60;
  return `${texte} à ${h}h${m ? String(m).padStart(2, "0") : ""}`;
}

export const cheminPublic = (id: string) => `/evenements/${id}`;
export const cheminAffiche = (id: string, majLe: Date) => `/evenements/${id}/affiche?v=${majLe.getTime()}`;
