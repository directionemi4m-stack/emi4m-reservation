import { NextResponse } from "next/server";
import { envoyerRappelsRH } from "@/lib/rhServeur";

// Appelée chaque matin par Vercel Cron (cf. vercel.json) : ferme les comptes des salariés partis
// la veille et rappelle à la direction les dates à tenir (fin de période d'essai, de CDD, titre
// de séjour, entretiens professionnels, casier judiciaire, départs).
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return new NextResponse("Non autorisé", { status: 401 });
  }
  const domaine = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  const base = domaine ? `https://${domaine}` : new URL(request.url).origin;
  try {
    return NextResponse.json(await envoyerRappelsRH(base));
  } catch (erreur) {
    console.error("Rappels du personnel en échec :", erreur);
    return NextResponse.json({ erreur: "Envoi impossible" }, { status: 500 });
  }
}
