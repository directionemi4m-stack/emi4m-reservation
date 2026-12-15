import { IconCircleCheck, IconCircleDashed, IconFileTypePdf } from "@tabler/icons-react";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { ChoixMutuelle } from "@/components/mutuelle/ChoixMutuelle";
import { SignatureMutuelle } from "@/components/mutuelle/SignatureMutuelle";
import { DepotPiece } from "@/components/mutuelle/DepotPiece";
import { Volet2Form } from "@/components/mutuelle/Volet2Form";
import { BadgeStatut } from "@/components/mutuelle/BadgeStatut";
import { DepotPapier } from "@/components/mutuelle/DepotPapier";
import { deposerPieceMutuelle, retirerPieceMutuelle } from "./actions";
import { etatDossier } from "@/lib/mutuelleServeur";
import { lireDonnees } from "@/lib/volet2Serveur";
import { attendus, delaiRetour, LIBELLE_PIECE, libelleMotif, signeSalarie, statut, type TypePiece } from "@/lib/mutuelle";

const jour = (d: Date) => d.toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Paris" });

// Mon dossier mutuelle (APICIL au 1er janvier 2027) : mon choix, ma signature, mes pièces.
export default async function MaMutuellePage() {
  const session = await auth();
  const d = await db.dossierMutuelle.findUnique({
    where: { userId: session!.user.id },
    select: {
      id: true,
      categorie: true,
      choix: true,
      motifDispense: true,
      bulletinNomFichier: true,
      salarieSigneLe: true,
      employeurSigneLe: true,
      envoyeApicilLe: true,
      pieces: { select: { id: true, type: true, libelle: true, deposeLe: true, deposeParId: true }, orderBy: { deposeLe: "asc" } },
      volet2: { select: { donnees: true, signeLe: true, nbACouvrir: true, nbCertificats: true, piecesVerifiees: true, pieceId: true, majLe: true } },
    },
  });

  const entete = (
    <div>
      <h1 className="text-xl font-semibold text-brand-slate">Ma mutuelle</h1>
      <p className="text-sm text-slate-500">
        Nouvelle mutuelle d&apos;entreprise APICIL au 1er janvier 2027 : l&apos;ancienne s&apos;arrête le 31 décembre 2026 à minuit.
      </p>
    </div>
  );
  if (!d || d.categorie !== "SALARIE") {
    return (
      <div className="mx-auto flex max-w-2xl flex-col gap-4">
        {entete}
        <p className="rounded-lg bg-white p-4 text-sm text-slate-600 shadow-sm">Vous n&apos;avez pas de dossier mutuelle. Si c&apos;est une erreur, prévenez la direction.</p>
      </div>
    );
  }

  const etat = etatDossier(d);
  const liste = attendus(etat);
  const s = statut(etat);
  const dispense = d.choix === "DISPENSE";
  const lienPdf = `/api/mutuelle/document/${d.id}`;
  const signe = signeSalarie(etat);
  const papier = !d.salarieSigneLe && signe;
  const volet2 = dispense ? null : d.volet2;
  const types: TypePiece[] = dispense
    ? ["JUSTIFICATIF_DISPENSE", "AUTRE"]
    : volet2
      ? [
          "PIECE_IDENTITE",
          ...((volet2.nbACouvrir > 0 ? ["ATTESTATION_AYANT_DROIT"] : []) as TypePiece[]),
          ...((volet2.nbCertificats > 0 ? ["CERTIFICAT_SCOLARITE"] : []) as TypePiece[]),
          "RIB",
          "ATTESTATION_AMELI",
          "VOLET_2",
          "AUTRE",
        ]
      : ["RIB", "ATTESTATION_AMELI", "VOLET_2", "AUTRE"];
  // Prénoms des personnes à couvrir : chaque attestation ou certificat déposé porte le sien.
  const personnes = volet2 ? lireDonnees(volet2.donnees).beneficiaires.map((b) => b.prenom.trim()).filter(Boolean) : [];
  const bloque = !!session!.user.impersonation;
  const peutSigner = d.choix !== "A_DECIDER" && (dispense ? !!d.motifDispense : !!d.bulletinNomFichier);

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4">
      {entete}

      <section className="flex flex-col gap-3 rounded-lg bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-brand-slate">Mon dossier</h2>
          <BadgeStatut statut={s} />
        </div>
        <ul className="flex flex-col gap-1.5">
          {d.choix === "A_DECIDER" && (
            <li className="flex items-center gap-2 text-sm text-slate-700">
              <IconCircleDashed size={18} className="shrink-0 text-amber-500" aria-hidden /> Choisir entre l&apos;affiliation et une dispense
            </li>
          )}
          {liste.map((a) => (
            <li key={a.cle} className={`flex items-center gap-2 text-sm ${a.fait ? "text-slate-500" : "text-slate-800"}`}>
              {a.fait ? <IconCircleCheck size={18} className="shrink-0 text-status-dispo" aria-hidden /> : <IconCircleDashed size={18} className="shrink-0 text-amber-500" aria-hidden />}
              {a.cle === "employeur" ? `${a.libelle} (la direction s'en charge)` : a.libelle}
            </li>
          ))}
        </ul>
        {s !== "COMPLET" && s !== "ENVOYE" && s !== "DISPENSE_COMPLETE" && (
          <p className="text-xs text-slate-500">À compléter {delaiRetour(new Date())}, pour que le dossier parte chez APICIL en décembre.</p>
        )}
        {s === "ENVOYE" && <p className="text-xs text-slate-500">Votre dossier est parti chez APICIL le {jour(d.envoyeApicilLe!)}. Votre carte de tiers payant vous sera envoyée.</p>}
      </section>

      {!signe && (
        <section className="flex flex-col gap-2 rounded-lg bg-brand-accent/5 p-4 text-sm text-slate-700">
          <p className="font-semibold text-brand-slate">Deux façons de rendre votre dossier, au choix :</p>
          <p>
            <a href="#appli" className="font-medium text-brand-accent underline">signer dans l&apos;appli</a>, avec le doigt, ou{" "}
            <a href="#papier" className="font-medium text-brand-accent underline">déposer le document papier</a> que vous avez rempli et signé à la main.
          </p>
        </section>
      )}

      {!signe && (
        <section id="appli" className="flex scroll-mt-4 flex-col gap-4 rounded-lg border-2 border-brand-accent/40 bg-white p-4 shadow-sm">
          <h2 className="text-base font-semibold text-brand-slate">Signer dans l&apos;appli</h2>
          <div className="flex flex-col gap-2">
            <h3 className="text-sm font-semibold text-slate-700">1. Mon choix</h3>
            <ChoixMutuelle choix={d.choix} motif={d.motifDispense} />
          </div>
          {d.choix !== "A_DECIDER" && (
            <div className="flex flex-col gap-2 border-t border-slate-100 pt-3">
              <h3 className="text-sm font-semibold text-slate-700">2. Ma signature</h3>
              {peutSigner ? (
                <SignatureMutuelle dispense={dispense} lienPdf={lienPdf} bloque={bloque} />
              ) : (
                <p className="text-sm text-slate-600">Votre bulletin pré-rempli n&apos;est pas encore prêt : la direction va le déposer ici.</p>
              )}
            </div>
          )}
        </section>
      )}

      {!signe && (
        <section id="papier" className="flex scroll-mt-4 flex-col gap-3 rounded-lg border-2 border-slate-200 bg-white p-4 shadow-sm">
          <h2 className="text-base font-semibold text-brand-slate">Ou : j&apos;ai rempli le document papier</h2>
          <DepotPapier dossierId={d.id} choix={d.choix} aBulletin={!!d.bulletinNomFichier} />
        </section>
      )}

      {signe && (
        <section className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white p-4 shadow-sm">
          <div>
            <p className="text-sm font-semibold text-brand-slate">{dispense ? `Dispense : ${libelleMotif(d.motifDispense)}` : "Affiliation à la mutuelle APICIL"}</p>
            <p className="text-xs text-slate-500">
              {papier ? "Signé à la main et déposé" : `Signé le ${jour(d.salarieSigneLe!)}`}
              {!dispense && (d.employeurSigneLe ? `, et par l'employeur le ${jour(d.employeurSigneLe)}` : ", en attente de la signature de l'employeur")}. Pour changer, prévenez la direction.
            </p>
          </div>
          {!(papier && dispense) && (
            <a href={lienPdf} target="_blank" rel="noopener" className="inline-flex items-center gap-1 rounded-md border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50">
              <IconFileTypePdf size={14} aria-hidden /> {dispense ? "Ma demande signée" : "Mon bulletin signé"}
            </a>
          )}
        </section>
      )}

      {volet2 && !volet2.signeLe && !d.pieces.some((p) => p.type === "VOLET_2") && (
        <section id="volet2" className="flex scroll-mt-4 flex-col gap-4 rounded-lg border-2 border-brand-accent/40 bg-white p-4 shadow-sm">
          <div>
            <h2 className="text-base font-semibold text-brand-slate">Volet 2 : couvrir mes enfants ou mon conjoint</h2>
            <p className="text-sm text-slate-600">
              Complétez, enregistrez, relisez, puis signez ici. Les informations déjà remplies viennent de votre bulletin d&apos;affiliation : vérifiez-les.
            </p>
          </div>
          <Volet2Form initial={lireDonnees(volet2.donnees)} version={volet2.majLe.toISOString()} lienPdf={`/api/mutuelle/volet2/${d.id}`} bloque={bloque} />
        </section>
      )}
      {volet2?.signeLe && (
        <section id="volet2" className="flex scroll-mt-4 flex-wrap items-center justify-between gap-2 rounded-lg bg-white p-4 shadow-sm">
          <div>
            <p className="text-sm font-semibold text-brand-slate">Volet 2 : ayants droit et options</p>
            <p className="text-xs text-slate-500">Signé le {jour(volet2.signeLe)}. Pour corriger, prévenez la direction.</p>
          </div>
          <a href={`/api/mutuelle/volet2/${d.id}`} target="_blank" rel="noopener" className="inline-flex items-center gap-1 rounded-md border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50">
            <IconFileTypePdf size={14} aria-hidden /> Mon volet 2 signé
          </a>
        </section>
      )}

      {d.choix !== "A_DECIDER" && (
        <section className="flex flex-col gap-3 rounded-lg bg-white p-4 shadow-sm">
          <h2 className="text-sm font-semibold text-brand-slate">{signe ? "Mes documents" : "3. Mes documents"}</h2>
          <p className="text-xs text-slate-500">
            {dispense
              ? "Joignez l'attestation de votre mutuelle ou de l'autre employeur (nature de la couverture, date de fin s'il y en a une)."
              : volet2 && volet2.nbACouvrir > 0
                ? "Avec le volet 2, joignez votre pièce d'identité, l'attestation de droits ameli de chaque personne à couvrir et, pour un enfant de 16 ans ou plus, son certificat de scolarité ou de formation. Si votre conjoint porte un autre nom que vous, ajoutez un justificatif (livret de famille, PACS ou attestation de vie commune)."
                : volet2
                  ? "Avec le volet 2, joignez une copie de votre pièce d'identité, recto et verso : elle est demandée avec le mandat de prélèvement."
                : "Joignez votre RIB et votre attestation de droits ameli (ameli.fr, rubrique Mes attestations). Pour couvrir votre conjoint ou vos enfants, ou prendre une option, demandez le volet 2 à la direction."}{" "}
            Vous pouvez photographier le document : la page est repérée et redressée automatiquement.
          </p>
          {d.pieces.length > 0 && (
            <ul className="flex flex-col divide-y divide-slate-100">
              {d.pieces.map((p) => (
                <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <div className="min-w-0">
                    <p className="text-sm text-slate-800">{p.type === "AUTRE" && p.libelle ? p.libelle : p.libelle ? `${LIBELLE_PIECE[p.type]} : ${p.libelle}` : LIBELLE_PIECE[p.type]}</p>
                    <p className="text-xs text-slate-500">Déposé le {jour(p.deposeLe)}{p.deposeParId !== session!.user.id ? " par la direction" : ""}</p>
                  </div>
                  <div className="flex items-center gap-3">
                    <a href={`/api/mutuelle/pieces/${p.id}`} target="_blank" rel="noopener" className="text-xs text-brand-accent underline">
                      Voir
                    </a>
                    {p.deposeParId === session!.user.id && p.id !== volet2?.pieceId && (
                      <form action={retirerPieceMutuelle}>
                        <input type="hidden" name="id" value={p.id} />
                        <button type="submit" className="text-xs text-slate-500 underline hover:text-status-occupee">
                          Retirer
                        </button>
                      </form>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
          <DepotPiece action={deposerPieceMutuelle} types={types} personnes={personnes} />
        </section>
      )}

      <section className="rounded-lg bg-slate-50 p-4 text-xs leading-relaxed text-slate-600">
        <p className="font-semibold text-slate-700">Bon à savoir</p>
        <p>
          Cotisation de base : 0,97 % du plafond de la Sécurité sociale, soit 39,53 € par mois, dont au moins la moitié payée par l&apos;école. Conjoint,
          enfants (gratuit à partir du 3e) et options facultatives sont à votre charge.
        </p>
        <p className="mt-1">Vos documents ne sont visibles que par vous et la direction.</p>
      </section>
    </div>
  );
}
