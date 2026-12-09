import Link from "next/link";
import { db } from "@/lib/db";
import { clientsConnus } from "@/lib/devisServeur";
import { lireCoordonnees } from "@/lib/coordonneesServeur";
import { ajouterJours, CONDITIONS_DEFAUT, VALIDITE_JOURS } from "@/lib/devis";
import { DocumentForm } from "@/components/devis/DocumentForm";

const aujourdHui = () => new Date(`${new Date().toLocaleDateString("fr-CA", { timeZone: "Europe/Paris" })}T00:00:00.000Z`);
const iso = (d: Date) => d.toISOString().slice(0, 10);

// Nouveau devis ; depuis la fiche d'un projet (?projet=…), il y est rattaché d'office.
export default async function NouveauDevisPage({ searchParams }: { searchParams: Promise<{ projet?: string }> }) {
  const { projet: projetId } = await searchParams;
  const [rubriques, clients, coordonnees, projet] = await Promise.all([
    db.rubriquePrestation.findMany({ where: { actif: true }, orderBy: { ordre: "asc" } }),
    clientsConnus(),
    lireCoordonnees(),
    projetId ? db.projet.findUnique({ where: { id: projetId }, select: { id: true, titre: true } }) : Promise.resolve(null),
  ]);
  const date = aujourdHui();
  return (
    <div className="flex flex-col gap-3">
      <div>
        {projet && (
          <Link href={`/admin/projets/${projet.id}`} className="text-sm text-brand-accent hover:underline">
            ‹ Projet {projet.titre}
          </Link>
        )}
        <h2 className="mt-1 text-lg font-semibold text-brand-slate">Nouveau devis{projet && ` pour le projet ${projet.titre}`}</h2>
      </div>
      <DocumentForm
        type="DEVIS"
        valeurs={{
          projetId: projet?.id,
          clientNom: "",
          clientAdresse: "",
          clientEmail: "",
          objet: "",
          datePrestation: "",
          date: iso(date),
          echeance: iso(ajouterJours(date, VALIDITE_JOURS)),
          conditions: "",
          notes: "",
          lignes: [],
        }}
        rubriques={rubriques}
        clients={clients}
        conditionsParDefaut={coordonnees.conditionsPaiement || CONDITIONS_DEFAUT}
        annuler={projet ? `/admin/projets/${projet.id}` : "/admin/devis"}
      />
    </div>
  );
}
