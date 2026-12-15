import { IconCircleCheck, IconCircleDashed, IconDownload, IconExternalLink, IconFileTypePdf } from "@tabler/icons-react";
import { db } from "@/lib/db";
import { lireCoordonnees } from "@/lib/coordonneesServeur";
import { lienDossierMutuelle } from "@/lib/drive";
import { etapesEmployeur, etatDossier } from "@/lib/mutuelleServeur";
import { attendus, DATE_LIMITE_RETOUR, LIBELLE_CHOIX, LIBELLE_PIECE, libelleMotif, PIECES_NOMMEES, signeSalarie, statut, type TypePiece } from "@/lib/mutuelle";
import { BadgeStatut } from "@/components/mutuelle/BadgeStatut";
import { DepotPiece } from "@/components/mutuelle/DepotPiece";
import { AjoutDossier, BoutonRelance, BoutonVolet2, EnvoiFichier, FormDossier, FormRetraite, SignatureEmployeur } from "@/components/mutuelle/AdminMutuelle";
import { annulerSignatures, basculerEtape, decouperPiece, deposerFichierEtape, deposerPieceDirection, marquerPiecesVerifiees, nommerPiece, noterEtape, remplacerBulletin, retirerVolet2, rouvrirVolet2Salarie, supprimerPiece } from "./actions";

const jour = (d: Date) => d.toLocaleDateString("fr-FR", { day: "numeric", month: "short", timeZone: "Europe/Paris" });
const iso = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null);
const TYPES_DIRECTION: TypePiece[] = ["DOCUMENT_SIGNE", "RIB", "ATTESTATION_AMELI", "JUSTIFICATIF_DISPENSE", "VOLET_2", "PIECE_IDENTITE", "ATTESTATION_AYANT_DROIT", "CERTIFICAT_SCOLARITE", "AUTRE"];

export default async function AdminMutuellePage() {
  const [dossiers, etapes, coordonnees, sansDossier, lienDrive] = await Promise.all([
    db.dossierMutuelle.findMany({
      orderBy: [{ categorie: "asc" }, { nom: "asc" }, { prenom: "asc" }],
      select: {
        id: true,
        nom: true,
        prenom: true,
        categorie: true,
        choix: true,
        motifDispense: true,
        situation: true,
        bulletinNomFichier: true,
        salarieSigneLe: true,
        employeurSigneLe: true,
        employeurNom: true,
        envoyeApicilLe: true,
        relanceLe: true,
        departRetraiteLe: true,
        informeLe: true,
        documentUrl: true,
        user: { select: { actif: true } },
        volet2: { select: { signeLe: true, nbACouvrir: true, nbCertificats: true, piecesVerifiees: true, demandeLe: true } },
        pieces: { select: { id: true, type: true, libelle: true, pages: true, deposeLe: true, driveUrl: true }, orderBy: { deposeLe: "asc" } },
      },
    }),
    etapesEmployeur(),
    lireCoordonnees(),
    db.user.findMany({ where: { actif: true, role: "PROF", dossierMutuelle: null }, select: { id: true, nom: true, prenom: true }, orderBy: { nom: "asc" } }),
    lienDossierMutuelle().catch(() => null),
  ]);

  const salaries = dossiers.filter((d) => d.categorie === "SALARIE").map((d) => ({ ...d, etat: etatDossier(d) }));
  const retraites = dossiers.filter((d) => d.categorie === "RETRAITE");
  const statuts = salaries.map((d) => statut(d.etat));
  const compte = (...s: string[]) => statuts.filter((x) => s.includes(x)).length;
  const affilies = salaries.filter((d) => d.choix !== "DISPENSE").length;

  const attenteEmployeur = salaries.filter((d) => d.choix !== "DISPENSE" && d.bulletinNomFichier && !d.employeurSigneLe);
  const attenteSalarie = salaries.filter((d) => !signeSalarie(d.etat));
  const demandeAdhesion = etapes.find((e) => e.cle === "demande-adhesion");
  const signataire =
    coordonnees.directionNom?.trim() && coordonnees.presidenceNom?.trim()
      ? `${coordonnees.directionNom.trim()}, ${coordonnees.directionFonction?.trim() || "directeur"}, par délégation de la présidente`
      : coordonnees.presidenceNom?.trim() || "";

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-brand-slate">Mutuelle APICIL 2027</h1>
          <p className="text-sm text-slate-500">
            Effet au 1er janvier 2027, dossier à faire parvenir à APICIL en décembre. Retour des salariés demandé avant le {DATE_LIMITE_RETOUR}.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <a href="/api/mutuelle/export" className="inline-flex items-center gap-1.5 rounded-md bg-brand-accent px-3 py-2 text-sm font-semibold text-white hover:bg-brand-accent/90">
            <IconDownload size={16} aria-hidden /> Archive pour le courtier
          </a>
          {lienDrive && (
            <a href={lienDrive} target="_blank" rel="noopener" className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">
              Dossier Drive <IconExternalLink size={14} aria-hidden />
            </a>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {[
          { n: `${compte("COMPLET", "ENVOYE")} / ${affilies}`, l: "affiliations complètes" },
          { n: compte("ENVOYE"), l: "envoyées à APICIL" },
          { n: `${compte("DISPENSE_COMPLETE")} / ${salaries.length - affilies}`, l: "dispenses complètes" },
          { n: compte("SANS_REPONSE"), l: "sans réponse" },
        ].map((c) => (
          <div key={c.l} className="rounded-lg bg-white p-3 shadow-sm">
            <p className="text-lg font-semibold text-brand-slate">{c.n}</p>
            <p className="text-xs text-slate-500">{c.l}</p>
          </div>
        ))}
      </div>

      <section className="flex flex-col gap-3 rounded-lg bg-white p-4 shadow-sm">
        <h2 className="text-sm font-semibold text-brand-slate">En attente de signature</h2>
        <ul className="flex flex-col gap-1 text-sm text-slate-700">
          {demandeAdhesion && !demandeAdhesion.faitLe && <li>Demande d&apos;adhésion APICIL : à compléter et signer par la présidente, avec le cachet (puis la déposer plus bas).</li>}
          {attenteSalarie.map((d) => (
            <li key={d.id}>
              {d.prenom} {d.nom} : {d.choix === "DISPENSE" ? "demande de dispense" : d.choix === "A_DECIDER" ? "choix à faire puis signature" : "bulletin"} à signer
            </li>
          ))}
          {attenteEmployeur.length > 0 && <li>{attenteEmployeur.length} bulletin{attenteEmployeur.length > 1 ? "s" : ""} à signer côté employeur (ci-dessous).</li>}
        </ul>
        <details className="rounded-md border border-slate-200 p-3">
          <summary className="cursor-pointer text-sm font-medium text-brand-slate">Signer les bulletins côté employeur</summary>
          <div className="mt-3">
            <SignatureEmployeur
              signataire={signataire}
              bulletins={attenteEmployeur.map((d) => ({ id: d.id, nom: `${d.prenom} ${d.nom}${signeSalarie(d.etat) ? "" : " (pas encore signé par le salarié)"}`, lien: `/api/mutuelle/document/${d.id}` }))}
            />
          </div>
        </details>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-sm font-semibold text-brand-slate">Salariés ({salaries.length})</h2>
        {salaries.map((d) => {
          const s = statut(d.etat);
          const liste = attendus(d.etat);
          return (
            <details key={d.id} className="rounded-lg bg-white shadow-sm">
              <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2 p-3">
                <span className="text-sm font-medium text-slate-800">
                  {d.nom.toUpperCase()} {d.prenom}
                  <span className="ml-2 text-xs font-normal text-slate-500">
                    {d.choix === "DISPENSE" ? `Dispense, ${libelleMotif(d.motifDispense).toLowerCase()}` : LIBELLE_CHOIX[d.choix]}
                  </span>
                </span>
                <span className="flex items-center gap-2">
                  {d.relanceLe && <span className="text-xs text-slate-400">relancé le {jour(d.relanceLe)}</span>}
                  <BadgeStatut statut={s} />
                </span>
              </summary>
              <div className="flex flex-col gap-4 border-t border-slate-100 p-3">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="flex flex-col gap-2">
                    <ul className="flex flex-col gap-1">
                      {liste.map((a) => (
                        <li key={a.cle} className="flex items-center gap-1.5 text-sm text-slate-700">
                          {a.fait ? <IconCircleCheck size={16} className="shrink-0 text-status-dispo" aria-hidden /> : <IconCircleDashed size={16} className="shrink-0 text-amber-500" aria-hidden />}
                          {a.libelle}
                        </li>
                      ))}
                    </ul>
                    {(d.choix === "DISPENSE" || d.bulletinNomFichier) && (
                      <a href={`/api/mutuelle/document/${d.id}`} target="_blank" rel="noopener" className="inline-flex w-fit items-center gap-1 rounded-md border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50">
                        <IconFileTypePdf size={14} aria-hidden />
                        {d.choix === "DISPENSE" ? "Demande de dispense" : "Bulletin"}
                        {d.salarieSigneLe ? ` signé${d.choix === "DISPENSE" ? "e" : ""} le ${jour(d.salarieSigneLe)}` : " (pré-rempli)"}
                      </a>
                    )}
                    {d.employeurNom && <p className="text-xs text-slate-500">Employeur : {d.employeurNom}, le {jour(d.employeurSigneLe!)}</p>}
                    {d.documentUrl && (
                      <a href={d.documentUrl} target="_blank" rel="noopener" className="text-xs text-brand-accent underline">
                        Copie dans le Drive
                      </a>
                    )}
                    {d.pieces.length > 0 && (
                      <ul className="flex flex-col gap-1 border-t border-slate-100 pt-2">
                        {d.pieces.map((p) => (
                          <li key={p.id} className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                            <a href={`/api/mutuelle/pieces/${p.id}`} target="_blank" rel="noopener" className="font-medium text-brand-accent underline">
                              {p.type === "AUTRE" && p.libelle ? p.libelle : p.libelle ? `${LIBELLE_PIECE[p.type]} : ${p.libelle}` : LIBELLE_PIECE[p.type]}
                            </a>
                            <span>{jour(p.deposeLe)}</span>
                            {PIECES_NOMMEES.includes(p.type) && (
                              <form action={nommerPiece} className="flex items-center gap-1">
                                <input type="hidden" name="id" value={p.id} />
                                <input
                                  name="libelle"
                                  defaultValue={p.libelle ?? ""}
                                  maxLength={60}
                                  placeholder="pour qui ?"
                                  className="w-28 rounded border border-slate-300 px-1.5 py-0.5 text-xs"
                                />
                                <button type="submit" className="text-slate-500 underline hover:text-brand-slate">
                                  nommer
                                </button>
                              </form>
                            )}
                            {p.pages > 1 && PIECES_NOMMEES.includes(p.type) && (
                              <form action={decouperPiece}>
                                <input type="hidden" name="id" value={p.id} />
                                <button type="submit" className="text-slate-500 underline hover:text-brand-slate">
                                  découper ses {p.pages} pages
                                </button>
                              </form>
                            )}
                            <form action={supprimerPiece}>
                              <input type="hidden" name="id" value={p.id} />
                              <button type="submit" className="text-slate-400 underline hover:text-status-occupee">
                                supprimer
                              </button>
                            </form>
                          </li>
                        ))}
                      </ul>
                    )}
                    {d.choix !== "DISPENSE" &&
                      (d.volet2 ? (
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-slate-100 pt-2 text-xs text-slate-600">
                          <a href={`/api/mutuelle/volet2/${d.id}`} target="_blank" rel="noopener" className="font-medium text-brand-accent underline">
                            Volet 2
                          </a>
                          <span>{d.volet2.signeLe ? `signé le ${jour(d.volet2.signeLe)}` : `demandé le ${jour(d.volet2.demandeLe)}, pas encore signé`}</span>
                          {d.volet2.nbACouvrir > 0 && (
                            <span>
                              {d.volet2.nbACouvrir} personne{d.volet2.nbACouvrir > 1 ? "s" : ""} à couvrir
                              {d.volet2.nbCertificats > 0 && `, dont ${d.volet2.nbCertificats} avec certificat de scolarité`}
                            </span>
                          )}
                          {d.volet2.nbACouvrir > 1 && (
                            <form action={marquerPiecesVerifiees}>
                              <input type="hidden" name="id" value={d.id} />
                              <input type="hidden" name="verifiees" value={d.volet2.piecesVerifiees ? "0" : "1"} />
                              <button type="submit" className={d.volet2.piecesVerifiees ? "text-status-dispo underline" : "text-slate-400 underline hover:text-brand-slate"}>
                                {d.volet2.piecesVerifiees ? "pièces vérifiées, chacun a la sienne" : "un fichier couvre plusieurs personnes : marquer vérifié"}
                              </button>
                            </form>
                          )}
                          <form action={d.volet2.signeLe ? rouvrirVolet2Salarie : retirerVolet2}>
                            <input type="hidden" name="id" value={d.id} />
                            <button type="submit" className="text-slate-400 underline hover:text-status-occupee">
                              {d.volet2.signeLe ? "rouvrir pour correction (annule la signature)" : "retirer la demande"}
                            </button>
                          </form>
                        </div>
                      ) : (
                        <BoutonVolet2 id={d.id} desactive={!d.user?.actif} />
                      ))}
                    <BoutonRelance id={d.id} desactive={!d.user?.actif} />
                  </div>
                  <FormDossier
                    id={d.id}
                    choix={d.choix}
                    motif={d.motifDispense}
                    situation={d.situation}
                    envoyeApicilLe={iso(d.envoyeApicilLe)}
                    signe={!!d.salarieSigneLe}
                  />
                </div>
                <div className="grid gap-4 border-t border-slate-100 pt-3 sm:grid-cols-2">
                  <div className="flex flex-col gap-1">
                    <p className="text-xs font-medium text-slate-600">Ajouter une pièce reçue</p>
                    <DepotPiece action={deposerPieceDirection} types={TYPES_DIRECTION} dossierId={d.id} compact />
                  </div>
                  <div className="flex flex-col gap-2">
                    {d.choix !== "DISPENSE" && (
                      <EnvoiFichier
                        action={remplacerBulletin}
                        caches={{ dossierId: d.id }}
                        libelle={d.bulletinNomFichier ? "Remplacer le bulletin pré-rempli (annule les signatures)" : "Déposer le bulletin pré-rempli"}
                        bouton="Enregistrer le bulletin"
                      />
                    )}
                    {d.salarieSigneLe && (
                      <form action={annulerSignatures}>
                        <input type="hidden" name="id" value={d.id} />
                        <button type="submit" className="text-xs text-slate-500 underline hover:text-status-occupee">
                          Annuler les signatures (le salarié signera à nouveau)
                        </button>
                      </form>
                    )}
                  </div>
                </div>
              </div>
            </details>
          );
        })}
      </section>

      <section className="flex flex-col gap-2 rounded-lg bg-white p-4 shadow-sm">
        <h2 className="text-sm font-semibold text-brand-slate">Pièces employeur</h2>
        <ul className="flex flex-col divide-y divide-slate-100">
          {etapes.map((e) => (
            <li key={e.cle} className="flex flex-col gap-2 py-3">
              <div className="flex items-start gap-2">
                <form action={basculerEtape}>
                  <input type="hidden" name="cle" value={e.cle} />
                  <input type="hidden" name="fait" value={e.faitLe ? "0" : "1"} />
                  <button type="submit" aria-label={e.faitLe ? `Décocher : ${e.libelle}` : `Cocher : ${e.libelle}`} className="mt-0.5">
                    {e.faitLe ? <IconCircleCheck size={20} className="text-status-dispo" /> : <IconCircleDashed size={20} className="text-amber-500" />}
                  </button>
                </form>
                <div className="min-w-0 flex-1">
                  <p className={`text-sm ${e.faitLe ? "text-slate-500" : "font-medium text-slate-800"}`}>
                    {e.libelle}
                    {e.faitLe && <span className="ml-2 text-xs font-normal">fait le {jour(e.faitLe)}</span>}
                  </p>
                  {e.detail && <p className="text-xs text-slate-500">{e.detail}</p>}
                  <form action={noterEtape} className="mt-1 flex gap-1">
                    <input type="hidden" name="cle" value={e.cle} />
                    <input name="commentaire" defaultValue={e.commentaire ?? ""} placeholder="Note" className="w-full rounded-md border border-slate-200 px-2 py-1 text-xs" />
                    <button type="submit" className="rounded-md border border-slate-200 px-2 text-xs text-slate-600 hover:bg-slate-50">
                      OK
                    </button>
                  </form>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-3 pl-7">
                {e.nomFichier && (
                  <a href={`/api/mutuelle/etapes/${e.cle}`} target="_blank" rel="noopener" className="inline-flex items-center gap-1 text-xs font-medium text-brand-accent underline">
                    <IconFileTypePdf size={14} aria-hidden /> {e.nomFichier}
                  </a>
                )}
                <details>
                  <summary className="cursor-pointer text-xs text-slate-500 underline">{e.nomFichier ? "Remplacer le fichier" : "Déposer le fichier"}</summary>
                  <div className="mt-2">
                    <EnvoiFichier action={deposerFichierEtape} caches={{ dossierId: e.cle }} libelle="PDF ou photos" />
                  </div>
                </details>
              </div>
            </li>
          ))}
        </ul>
        <p className="text-xs text-slate-500">
          Les dispenses ne sont pas envoyées à APICIL : l&apos;employeur les garde avec leurs justificatifs, et redemande un justificatif à jour chaque année.
        </p>
      </section>

      <section className="flex flex-col gap-2 rounded-lg bg-white p-4 shadow-sm">
        <h2 className="text-sm font-semibold text-brand-slate">Retraités, loi Évin ({retraites.length})</h2>
        <p className="text-xs text-slate-500">
          Pas de portabilité pour les retraités : ils peuvent garder une couverture à titre individuel (loi Évin, article 4), en le demandant dans les 6 mois
          suivant leur départ. Question en cours auprès du courtier sur la reprise par APICIL et son tarif.
        </p>
        <ul className="flex flex-col divide-y divide-slate-100">
          {retraites.map((d) => (
            <li key={d.id} className="flex flex-col gap-2 py-3">
              <p className="text-sm font-medium text-slate-800">
                {d.nom.toUpperCase()} {d.prenom}
                {d.informeLe && <span className="ml-2 text-xs font-normal text-status-dispo">informé(e) le {jour(d.informeLe)}</span>}
              </p>
              <FormRetraite id={d.id} situation={d.situation} departRetraiteLe={iso(d.departRetraiteLe)} informeLe={iso(d.informeLe)} />
            </li>
          ))}
        </ul>
      </section>

      <section className="rounded-lg bg-white p-4 shadow-sm">
        <AjoutDossier salaries={sansDossier.map((u) => ({ id: u.id, nom: `${u.prenom} ${u.nom}` }))} />
      </section>
    </div>
  );
}
