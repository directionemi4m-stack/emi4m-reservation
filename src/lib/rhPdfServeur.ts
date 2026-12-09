import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";

// Réponse PDF commune aux documents du personnel (jamais mise en cache).
export function reponsePdf(pdf: Uint8Array, nomFichier: string) {
  return new NextResponse(Buffer.from(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(nomFichier)}`,
      "Cache-Control": "no-store",
    },
  });
}

// La direction, ou le salarié concerné quand c'est autorisé (son propre arrêt).
export async function autorise(userIdConcerne: string | null | undefined, salariePeutVoir: boolean) {
  const session = await auth();
  if (!session?.user) return false;
  if (session.user.role === "ADMIN") return true;
  return salariePeutVoir && !!userIdConcerne && userIdConcerne === session.user.id;
}

export const introuvable = () => new NextResponse("Introuvable.", { status: 404 });
