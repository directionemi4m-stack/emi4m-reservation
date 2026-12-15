import { after } from "next/server";
import { db } from "@/lib/db";
import { ecrireTableauInventaire, type LigneTableauInventaire } from "@/lib/drive";
import { formaterEuros, libelleCategorie, libelleEtat } from "@/lib/inventaire";
import { estCopieDeTest } from "@/lib/modeTest";

async function lignesDuTableau(): Promise<LigneTableauInventaire[]> {
  const articles = await db.articleInventaire.findMany({
    include: {
      lieu: { select: { nom: true } },
      factures: { orderBy: { date: "asc" }, select: { nomFichier: true, url: true } },
      _count: { select: { photos: true } },
    },
    orderBy: [{ numeroImmo: { sort: "asc", nulls: "last" } }, { designation: "asc" }, { id: "asc" }],
  });
  return articles.map((a) => ({
    numeroImmo: a.numeroImmo,
    designation: a.designation,
    marqueModele: a.marqueModele ?? "",
    numeroSerie: a.numeroSerie ?? "",
    categorie: libelleCategorie(a.categorie),
    dateAcquisition: a.dateAcquisition,
    valeurCentimes: a.valeurCentimes,
    lieu: [a.lieu?.nom, a.localisation].filter(Boolean).join(" · "),
    etat: libelleEtat(a.etat),
    sorti: a.etat === "SORTI",
    verifieLe: a.verifieLe,
    factures: a.factures.map((f) => ({ texte: f.nomFichier, url: f.url })),
    photos: a._count.photos,
    dossierUrl: a.dossierDriveUrl,
    remarques: a.remarques ?? "",
  }));
}

// Réécrit le fichier d'inventaire du Drive. Si un bien a changé pendant l'écriture, on
// recommence pour que le dernier état reste. Une erreur Google ne bloque jamais l'appli : elle
// est notée, et la direction peut relancer la mise à jour.
export async function synchroniserTableauInventaire(): Promise<boolean> {
  if (estCopieDeTest()) return true;
  try {
    for (let essai = 0; essai < 3; essai++) {
      const lignes = await lignesDuTableau();
      const presents = lignes.filter((l) => !l.sorti);
      const jour = new Date().toLocaleString("fr-FR", { dateStyle: "long", timeStyle: "short", timeZone: "Europe/Paris" });
      const total = presents.reduce((s, l) => s + (l.valeurCentimes ?? 0), 0);
      const resume = `Mis à jour par l'appli le ${jour} · ${presents.length} biens · valeur d'achat ${formaterEuros(total)}. Pour filtrer : les entonnoirs de la ligne d'en-tête (type, état, année d'achat, lieu), ou le menu Données puis « Vues filtrées », où les vues « Appli » sont prêtes. À modifier dans l'appli : ce qui est changé ici est remplacé à la prochaine mise à jour.`;
      if (!(await ecrireTableauInventaire(lignes, resume))) throw new Error("Connexion au Drive indisponible.");
      if (JSON.stringify(await lignesDuTableau()) === JSON.stringify(lignes)) {
        await db.tableauInventaire.update({ where: { id: "singleton" }, data: { majLe: new Date(), echecLe: null } });
        return true;
      }
    }
    throw new Error("Inventaire modifié pendant la mise à jour.");
  } catch (erreur) {
    console.error("Fichier d'inventaire non mis à jour :", erreur);
    const echecLe = new Date();
    await db.tableauInventaire.upsert({ where: { id: "singleton" }, create: { echecLe }, update: { echecLe } }).catch(() => undefined);
    return false;
  }
}

// À appeler après toute action qui touche un bien : le fichier suit, une fois la page rendue.
export function majTableauInventaireApres() {
  after(() => synchroniserTableauInventaire());
}
