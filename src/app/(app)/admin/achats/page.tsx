import { db } from "@/lib/db";
import { AjoutFacture } from "@/components/achats/AjoutFacture";
import { ListeFactures } from "@/components/achats/ListeFactures";
import { JOURS_AVANT_RAPPEL_PAIEMENT } from "@/lib/factures";

// Achats du quotidien : chaque facture est archivée en PDF dans le Drive, nommée
// « AAAA-MM-JJ_Entreprise.pdf » après validation, et peut être rattachée à des biens de
// l'inventaire. Réservé à la direction (cf. admin/layout.tsx).
export default async function AchatsPage() {
  const [factures, articles] = await Promise.all([
    db.facture.findMany({ orderBy: [{ date: "desc" }, { ajouteLe: "desc" }], include: {
        articles: { select: { id: true } },
        pieces: { orderBy: { ajouteLe: "asc" }, select: { id: true, libelle: true, nomFichier: true, url: true } },
      },
    }),
    db.articleInventaire.findMany({
      where: { etat: { not: "SORTI" } },
      orderBy: [{ numeroImmo: { sort: "asc", nulls: "last" } }, { designation: "asc" }],
      select: { id: true, numeroImmo: true, designation: true },
    }),
  ]);

  const maintenant = new Date().getTime();
  const biens = articles.map((a) => ({ id: a.id, libelle: a.numeroImmo !== null ? `N°${a.numeroImmo} · ${a.designation}` : a.designation }));
  const fournisseurs = [...new Set(factures.map((f) => f.fournisseur))].sort((a, b) => a.localeCompare(b, "fr"));

  return (
    <div className="flex flex-col gap-5">
      <p className="text-sm text-slate-500">
        Ajoutez le PDF scanné ou photographiez la facture, nommez le fichier (« année-mois-jour_entreprise » est pré-rempli,
        modifiable) et archivez-le dans le Drive. Une facture pas encore réglée vous est rappelée par mail au bout de 7 jours,
        puis chaque semaine. Un achat d&apos;occasion à un particulier se fait dans l&apos;onglet « Occasion ».
      </p>

      <section className="flex flex-col gap-2 rounded-lg bg-white p-4 shadow-sm">
        <h2 className="text-sm font-semibold text-brand-slate">Nouvelle facture</h2>
        <AjoutFacture biens={biens} fournisseurs={fournisseurs} />
      </section>

      <ListeFactures
        biens={biens}
        aujourdHui={new Date().toLocaleDateString("fr-CA", { timeZone: "Europe/Paris" })}
        factures={factures.map((f) => ({
          id: f.id,
          date: f.date.toISOString().slice(0, 10),
          fournisseur: f.fournisseur,
          montantCentimes: f.montantCentimes,
          objet: f.objet,
          nomFichier: f.nomFichier,
          url: f.url,
          payeeLe: f.payeeLe ? f.payeeLe.toISOString().slice(0, 10) : null,
          enRetard: !f.payeeLe && maintenant - f.ajouteLe.getTime() >= JOURS_AVANT_RAPPEL_PAIEMENT * 86_400_000,
          articleIds: f.articles.map((a) => a.id),
          pieces: f.pieces,
        }))}
      />
    </div>
  );
}
