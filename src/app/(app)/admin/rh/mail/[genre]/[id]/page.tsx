import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { brouillonAbsence, brouillonDepart, parametresRH } from "@/lib/rhServeur";
import { FormMailCabinet } from "@/components/rh/FormulairesRH";
import { cabinetDejaPrevenu } from "../../../actions";

const salarie = { select: { id: true, prenom: true, nom: true, poste: true } } as const;

// Mail au cabinet de paie préparé par l'appli : rien ne part sans que la direction l'ait relu
// et ait cliqué sur « Envoyer ».
export default async function MailCabinetPage({ params }: { params: Promise<{ genre: string; id: string }> }) {
  const { genre, id } = await params;
  const cabinet = await parametresRH();
  let brouillon: { sujet: string; message: string };
  let piece: string | null;
  let fiche: string;
  if (genre === "absence") {
    const a = await db.absenceSalarie.findUnique({ where: { id }, select: { type: true, debut: true, fin: true, prolongation: true, nomFichier: true, salarie } });
    if (!a) notFound();
    brouillon = await brouillonAbsence(a);
    piece = a.nomFichier;
    fiche = a.salarie.id;
  } else if (genre === "depart") {
    const d = await db.departSalarie.findUnique({
      where: { id },
      select: { motif: true, notifieLe: true, dernierJour: true, preavisMois: true, preavisDispense: true, nomFichier: true, salarie },
    });
    if (!d) notFound();
    brouillon = await brouillonDepart(d);
    piece = d.nomFichier;
    fiche = d.salarie.id;
  } else notFound();

  return (
    <>
      <Link href={`/admin/rh/${fiche}`} className="text-sm text-brand-accent hover:underline">
        ‹ Retour à la fiche
      </Link>
      <section className="flex flex-col gap-3 rounded-lg bg-white p-4 shadow-sm">
        <h2 className="text-sm font-semibold text-brand-slate">Mail au cabinet de paie{cabinet.cabinetNom ? ` (${cabinet.cabinetNom})` : ""}</h2>
        <p className="text-xs text-slate-500">Relisez et corrigez si besoin : le mail ne part que quand vous cliquez sur « Envoyer au cabinet ».</p>
        <FormMailCabinet genre={genre} id={id} a={cabinet.cabinetEmail ?? ""} sujet={brouillon.sujet} message={brouillon.message} piece={piece} />
      </section>
      <form action={cabinetDejaPrevenu} className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
        <input type="hidden" name="genre" value={genre} />
        <input type="hidden" name="id" value={id} />
        Déjà prévenu autrement (téléphone, votre propre mail) ?
        <button type="submit" className="font-medium text-brand-accent hover:underline">
          Le noter sans envoyer
        </button>
      </form>
    </>
  );
}
