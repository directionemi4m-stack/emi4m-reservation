import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import { cache } from "react";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { urlBase } from "@/lib/url";
import { lireCoordonnees } from "@/lib/coordonneesServeur";
import { cheminAffiche, cheminPublic, dateEvenement, oeuvresPubliques } from "@/lib/pagePublique";
import { PartagerEvenement } from "@/components/saison/PartagerEvenement";

// Page publique d'un événement (concert, heure musicale…), ouverte sans compte : c'est le
// lien que les profs partagent sur Facebook, Instagram ou WhatsApp. Aperçu du lien (affiche,
// titre, date) fourni aux réseaux par les balises Open Graph.
const charger = cache(async (id: string) => {
  const e = await db.evenementSaison.findUnique({
    where: { id },
    select: {
      id: true,
      type: true,
      titre: true,
      date: true,
      heureDebutMinutes: true,
      lieuPrecis: true,
      textePublic: true,
      pagePublique: true,
      lieu: { select: { nom: true } },
      affiche: { select: { majLe: true, largeur: true, hauteur: true } },
      inscriptions: {
        orderBy: [{ ordre: "asc" }, { creeLe: "asc" }],
        select: { programme: true, morceaux: { orderBy: { ordre: "asc" }, select: { titre: true, compositeur: true, arrangeur: true } } },
      },
    },
  });
  if (!e || e.type === "REUNION") return null;
  // Pas encore publiée : seule la direction peut la prévisualiser.
  if (!e.pagePublique && (await auth())?.user.role !== "ADMIN") return null;
  return e;
});

const lieuPublic = (e: { lieuPrecis: string | null; lieu: { nom: string } | null }) =>
  [e.lieuPrecis, e.lieu?.nom].filter(Boolean).join(", ");

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const e = await charger((await params).id);
  if (!e) return { title: "Événement introuvable — EMI4M", robots: { index: false } };
  const base = await urlBase();
  const description = [dateEvenement(e.date, e.heureDebutMinutes), lieuPublic(e), e.textePublic].filter(Boolean).join(" · ");
  const titre = `${e.titre} · EMI4M`;
  return {
    metadataBase: new URL(base),
    title: titre,
    description,
    robots: e.pagePublique ? undefined : { index: false, follow: false },
    openGraph: {
      type: "website",
      siteName: "École Musicale Itinérante des 4 Montagnes",
      locale: "fr_FR",
      title: e.titre,
      description,
      url: cheminPublic(e.id),
      images: e.affiche ? [{ url: cheminAffiche(e.id, e.affiche.majLe), width: e.affiche.largeur, height: e.affiche.hauteur, alt: `Affiche : ${e.titre}` }] : ["/logo-emi4m.png"],
    },
    twitter: { card: e.affiche ? "summary_large_image" : "summary", title: e.titre, description },
  };
}

export default async function EvenementPublicPage({ params }: { params: Promise<{ id: string }> }) {
  const e = await charger((await params).id);
  if (!e) notFound();
  const [base, coordonnees] = await Promise.all([urlBase(), lireCoordonnees()]);
  const oeuvres = oeuvresPubliques(e.inscriptions);
  const date = dateEvenement(e.date, e.heureDebutMinutes);
  const lieu = lieuPublic(e);
  const afficheUrl = e.affiche ? cheminAffiche(e.id, e.affiche.majLe) : null;
  const passe = e.date.getTime() < Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), new Date().getUTCDate());

  return (
    <main className="min-h-screen bg-slate-50">
      {!e.pagePublique && (
        <p className="bg-amber-100 px-4 py-2 text-center text-xs font-medium text-amber-900">
          Aperçu réservé à la direction : la page n&apos;est pas encore publiée.
        </p>
      )}
      <div className="mx-auto flex max-w-2xl flex-col gap-5 px-4 py-6">
        <header className="flex items-center gap-3">
          <Image src="/logo-emi4m.png" alt="EMI4M" width={44} height={44} className="rounded-full" />
          <p className="text-sm font-semibold text-slate-600">École Musicale Itinérante des 4 Montagnes</p>
        </header>

        {afficheUrl && e.affiche && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={afficheUrl}
            alt={`Affiche : ${e.titre}`}
            width={e.affiche.largeur}
            height={e.affiche.hauteur}
            className="mx-auto h-auto max-h-[80vh] w-auto max-w-full rounded-lg shadow-md"
          />
        )}

        <section className="flex flex-col gap-1 rounded-lg bg-white p-5 shadow-sm">
          <h1 className="text-2xl font-semibold text-brand-slate">{e.titre}</h1>
          <p className="text-base font-medium text-slate-700">{date}</p>
          {lieu && <p className="text-base text-slate-700">{lieu}</p>}
          {passe && <p className="text-sm text-slate-500">Cet événement a eu lieu.</p>}
          {e.textePublic && <p className="mt-2 whitespace-pre-line text-sm text-slate-700">{e.textePublic}</p>}
        </section>

        {oeuvres.length > 0 && (
          <section className="rounded-lg bg-white p-5 shadow-sm">
            <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-slate-500">Au programme</h2>
            <ul className="flex flex-col gap-1">
              {oeuvres.map((o, n) => (
                <li key={n} className="text-sm text-slate-700">
                  <span className="italic">{o.titre}</span>
                  {o.compositeur && `, ${o.compositeur}`}
                  {o.arrangeur && <span className="text-slate-500"> (arr. {o.arrangeur})</span>}
                </li>
              ))}
            </ul>
          </section>
        )}

        <section className="rounded-lg bg-white p-5 shadow-sm">
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-500">Partager</h2>
          <PartagerEvenement
            url={`${base}${cheminPublic(e.id)}`}
            titre={e.titre}
            date={date}
            afficheUrl={afficheUrl}
            nomFichierAffiche={`Affiche EMI4M - ${e.titre.replace(/[\\/:*?"<>|]/g, "")}.jpg`}
          />
        </section>

        <footer className="pb-4 text-center text-xs text-slate-500">
          {coordonnees.nom}
          {coordonnees.email && <> · <a href={`mailto:${coordonnees.email}`} className="hover:underline">{coordonnees.email}</a></>}
          {coordonnees.siteWeb && (
            <>
              {" "}
              · <a href={coordonnees.siteWeb.startsWith("http") ? coordonnees.siteWeb : `https://${coordonnees.siteWeb}`} className="hover:underline">{coordonnees.siteWeb}</a>
            </>
          )}
        </footer>
      </div>
    </main>
  );
}
