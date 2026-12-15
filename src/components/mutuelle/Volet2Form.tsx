"use client";

import { useState, type ReactNode } from "react";
import { IconFileTypePdf, IconPlus, IconTrash } from "@tabler/icons-react";
import { useSoumission, type EtatSoumission } from "@/lib/useSoumission";
import { enregistrerVolet2, signerVolet2 } from "@/app/(app)/mutuelle/actions";
import { PadSignature } from "@/components/bulletins/PadSignature";
import {
  beneficiaireVide,
  conditionEnfant,
  cotisationAyantsDroit,
  cotisationFacultative,
  cotisationOption,
  euros,
  TARIF_OPTION,
  LIBELLE_PERIODICITE,
  LIBELLE_REGIME,
  manquesVolet2,
  MAX_BENEFICIAIRES,
  type Beneficiaire,
  type Periodicite,
  type Regime,
  type Volet2,
} from "@/lib/volet2";

const champ = "w-full rounded-md border border-slate-300 bg-white px-2 py-2 text-base text-slate-800 sm:text-sm";
const titre = "mb-2 text-sm font-semibold text-slate-700";

function Champ({ libelle, aide, large, children }: { libelle: string; aide?: string; large?: boolean; children: ReactNode }) {
  return (
    <label className={`flex flex-col gap-1 text-xs font-medium text-slate-600 ${large ? "sm:col-span-2" : ""}`}>
      {libelle}
      {children}
      {aide && <span className="font-normal text-slate-500">{aide}</span>}
    </label>
  );
}

function Choix<T extends string>({ nom, valeur, options, onChange }: { nom: string; valeur: T | ""; options: { v: T; l: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((o) => (
        <label
          key={o.v}
          className={`flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-sm ${valeur === o.v ? "border-brand-accent bg-brand-accent/5 font-medium text-brand-slate" : "border-slate-300 text-slate-700"}`}
        >
          <input type="radio" name={nom} checked={valeur === o.v} onChange={() => onChange(o.v)} className="h-4 w-4 accent-brand-accent" />
          {o.l}
        </label>
      ))}
    </div>
  );
}

// Volet 2 : le salarié complète (enregistrable en plusieurs fois), relit le PDF rempli, signe.
export function Volet2Form({ initial, version, lienPdf, bloque }: { initial: Volet2; version: string; lienPdf: string; bloque: boolean }) {
  const [d, setD] = useState(initial);
  const [enregistre, setEnregistre] = useState(JSON.stringify(initial));
  const enregistrer = async (e: EtatSoumission, fd: FormData) => {
    const r = await enregistrerVolet2(e, fd);
    if (r.succes) setEnregistre(String(fd.get("donnees")));
    return r;
  };
  const [etat, soumettre, enCours] = useSoumission(enregistrer, { succes: true });

  const maj = (m: Partial<Volet2>) => setD((x) => ({ ...x, ...m }));
  const majB = (i: number, m: Partial<Beneficiaire>) => setD((x) => ({ ...x, beneficiaires: x.beneficiaires.map((b, j) => (j === i ? { ...b, ...m } : b)) }));
  const modifie = JSON.stringify(d) !== enregistre;
  const manques = manquesVolet2(d);
  const cotisation = cotisationAyantsDroit(d);
  const supplementOption = cotisationOption(d);
  const texte = (cle: keyof Volet2, extra: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <input value={d[cle] as string} onChange={(e) => maj({ [cle]: e.target.value })} maxLength={80} className={champ} {...extra} />
  );

  return (
    <div className="flex flex-col gap-5">
      <form onSubmit={soumettre} className="flex flex-col gap-5">
        <input type="hidden" name="donnees" value={JSON.stringify(d)} />

        <fieldset className="flex flex-col gap-3">
          <legend className={titre}>1. Les personnes à couvrir</legend>
          {d.beneficiaires.map((b, i) => {
            const condition = conditionEnfant(b);
            const t = (cle: keyof Beneficiaire, extra: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
              <input value={b[cle] as string} onChange={(e) => majB(i, { [cle]: e.target.value })} maxLength={80} className={champ} {...extra} />
            );
            return (
              <div key={i} className="flex flex-col gap-3 rounded-lg bg-slate-50 p-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-medium text-brand-slate">{b.prenom || `Personne ${i + 1}`}</p>
                  <button
                    type="button"
                    onClick={() => maj({ beneficiaires: d.beneficiaires.filter((_, j) => j !== i) })}
                    className="inline-flex items-center gap-1 text-xs text-slate-500 underline hover:text-status-occupee"
                  >
                    <IconTrash size={14} aria-hidden /> Retirer
                  </button>
                </div>
                <Choix
                  nom={`lien${i}`}
                  valeur={b.lien}
                  options={[
                    { v: "ENFANT", l: "Mon enfant" },
                    { v: "CONJOINT", l: "Mon conjoint, ma conjointe" },
                  ]}
                  onChange={(lien) => majB(i, { lien })}
                />
                <div className="grid gap-3 sm:grid-cols-2">
                  <Champ libelle="Prénom">{t("prenom")}</Champ>
                  <Champ libelle="Nom">{t("nomUsage")}</Champ>
                  <Champ libelle="Nom de naissance">{t("nomNaissance")}</Champ>
                  <Champ libelle="Date de naissance">{t("dateNaissance", { type: "date" })}</Champ>
                  <Champ libelle="Lieu de naissance (code postal, ville, pays)">{t("lieuNaissance", { placeholder: "38000 Grenoble, France" })}</Champ>
                  <Champ libelle="N° de sécurité sociale (15 chiffres)" aide={b.lien === "ENFANT" ? "Le sien s'il en a un, sinon celui du parent auquel il est rattaché." : undefined}>
                    {t("nir", { maxLength: 22, autoComplete: "off" })}
                  </Champ>
                  <Champ libelle="Régime">
                    <select value={b.regime} onChange={(e) => majB(i, { regime: e.target.value as Regime })} className={champ}>
                      {(Object.keys(LIBELLE_REGIME) as Regime[]).map((r) => (
                        <option key={r} value={r}>
                          {LIBELLE_REGIME[r]}
                        </option>
                      ))}
                    </select>
                  </Champ>
                  <Champ libelle="Remboursements automatiques (service NOÉMIE)">
                    <select value={b.noemie ? "1" : "0"} onChange={(e) => majB(i, { noemie: e.target.value === "1" })} className={champ}>
                      <option value="1">Oui (cas général)</option>
                      <option value="0">Non</option>
                    </select>
                  </Champ>
                </div>
                {condition && <p className="rounded-md bg-amber-50 p-2 text-xs text-amber-900">{condition}</p>}
              </div>
            );
          })}
          {d.beneficiaires.length < MAX_BENEFICIAIRES && (
            <button
              type="button"
              onClick={() => maj({ beneficiaires: [...d.beneficiaires, beneficiaireVide(d.nomUsage)] })}
              className="inline-flex w-fit items-center gap-1.5 rounded-md border border-brand-accent/50 px-3 py-2 text-sm font-medium text-brand-accent hover:bg-brand-accent/5"
            >
              <IconPlus size={16} aria-hidden /> Ajouter {d.beneficiaires.length ? "une autre personne" : "un enfant ou mon conjoint"}
            </button>
          )}
          {cotisation > 0 && (
            <p className="text-sm text-slate-700">
              Cotisation pour {d.beneficiaires.length > 1 ? "ces personnes" : "cette personne"} : <strong>{euros(cotisation)} par mois</strong>, à votre charge
              (gratuit à partir du 3e enfant), en plus de votre propre cotisation.
            </p>
          )}
        </fieldset>

        <fieldset className="flex flex-col gap-2">
          <legend className={titre}>2. Une option pour de meilleurs remboursements ? (facultatif)</legend>
          <Choix
            nom="option"
            valeur={d.option}
            options={[
              { v: "NON", l: "Non, je garde la base" },
              { v: "1", l: `Option 1 (${euros(TARIF_OPTION["1"].salarie)} par mois)` },
              { v: "2", l: `Option 2 (${euros(TARIF_OPTION["2"].salarie)} par mois)` },
            ]}
            onChange={(option) => maj({ option })}
          />
          <p className="text-xs text-slate-500">
            Une option améliore vos remboursements (optique, dentaire, hospitalisation). Elle est à votre charge, en plus de votre cotisation de base, et elle
            s&apos;applique d&apos;office aux personnes que vous couvrez : comptez {euros(TARIF_OPTION["1"].enfant)} de plus par enfant et{" "}
            {euros(TARIF_OPTION["1"].conjoint)} pour un conjoint avec l&apos;option 1, {euros(TARIF_OPTION["2"].enfant)} et{" "}
            {euros(TARIF_OPTION["2"].conjoint)} avec l&apos;option 2. Ces tarifs sont calculés sur la grille de la branche ÉCLAT 2027 : ils restent à confirmer
            par APICIL, demandez-nous le détail des garanties avant de choisir.
          </p>
          {supplementOption > 0 && (
            <p className="text-sm text-slate-700">
              Option {d.option} : <strong>{euros(supplementOption)} par mois</strong>
              {d.beneficiaires.length > 0 ? ", pour vous et les personnes couvertes." : "."}
            </p>
          )}
          {cotisation + supplementOption > 0 && (
            <p className="rounded-md bg-slate-50 p-2 text-sm text-brand-slate">
              Au total, ce volet 2 ajoute <strong>{euros(cotisationFacultative(d))} par mois</strong> à votre charge, en plus de votre cotisation de base.
            </p>
          )}
        </fieldset>

        <fieldset className="flex flex-col gap-3">
          <legend className={titre}>3. Mes informations</legend>
          <Choix
            nom="civilite"
            valeur={d.civilite}
            options={[
              { v: "MME", l: "Madame" },
              { v: "M", l: "Monsieur" },
            ]}
            onChange={(civilite) => maj({ civilite })}
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <Champ libelle="Nom">{texte("nomUsage")}</Champ>
            <Champ libelle="Prénom">{texte("prenom")}</Champ>
            <Champ libelle="Nom de naissance">{texte("nomNaissance")}</Champ>
            <Champ libelle="Date de naissance">{texte("dateNaissance", { type: "date" })}</Champ>
            <Champ libelle="Lieu de naissance (code postal, ville, pays)">{texte("lieuNaissance")}</Champ>
            <Champ libelle="N° de sécurité sociale (15 chiffres)">{texte("nir", { maxLength: 22, autoComplete: "off" })}</Champ>
            <Champ libelle="Adresse" large>
              {texte("adresse")}
            </Champ>
            <Champ libelle="Code postal">{texte("codePostal", { inputMode: "numeric", maxLength: 5 })}</Champ>
            <Champ libelle="Ville">{texte("ville")}</Champ>
            <Champ libelle="Téléphone">{texte("tel", { type: "tel" })}</Champ>
            <Champ libelle="Mail">{texte("email", { type: "email" })}</Champ>
          </div>
        </fieldset>

        <fieldset className="flex flex-col gap-3">
          <legend className={titre}>4. Le paiement à APICIL</legend>
          <p className="text-xs text-slate-500">Cette cotisation n&apos;est pas retenue sur votre salaire : vous la payez directement à APICIL.</p>
          <Choix
            nom="paiement"
            valeur={d.paiement}
            options={[
              { v: "PRELEVEMENT", l: "Par prélèvement" },
              { v: "CHEQUE", l: "Par chèque, une fois par an" },
            ]}
            onChange={(paiement) => maj({ paiement })}
          />
          {d.paiement === "PRELEVEMENT" && (
            <div className="grid gap-3 sm:grid-cols-2">
              <Champ libelle="Rythme">
                <select value={d.periodicite} onChange={(e) => maj({ periodicite: e.target.value as Periodicite })} className={champ}>
                  {(Object.keys(LIBELLE_PERIODICITE) as Periodicite[]).map((p) => (
                    <option key={p} value={p}>
                      {LIBELLE_PERIODICITE[p]}
                    </option>
                  ))}
                </select>
              </Champ>
              <Champ libelle="Jour du prélèvement">
                <select value={d.jour} onChange={(e) => maj({ jour: e.target.value as "5" | "15" })} className={champ}>
                  <option value="5">Le 5 du mois</option>
                  <option value="15">Le 15 du mois</option>
                </select>
              </Champ>
              <Champ libelle="IBAN (sur votre RIB)" large>
                {texte("iban", { maxLength: 40, autoComplete: "off", placeholder: "FR76 …" })}
              </Champ>
              <Champ libelle="BIC (sur votre RIB)">{texte("bic", { maxLength: 14, autoComplete: "off" })}</Champ>
              <Champ libelle="Titulaire du compte">{texte("titulaire")}</Champ>
              <Champ libelle="Adresse du titulaire" large>
                {texte("titulaireAdresse")}
              </Champ>
              <Champ libelle="Code postal">{texte("titulaireCodePostal", { inputMode: "numeric", maxLength: 5 })}</Champ>
              <Champ libelle="Ville">{texte("titulaireVille")}</Champ>
              <Champ libelle="Je signe à (ville)">{texte("lieuSignature", { maxLength: 40 })}</Champ>
            </div>
          )}
        </fieldset>

        <div className="flex flex-wrap items-center gap-3">
          <button type="submit" aria-busy={enCours} disabled={enCours} className="rounded-md bg-brand-accent px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-accent/90 disabled:opacity-60">
            {enCours ? "Enregistrement…" : "Enregistrer"}
          </button>
          {etat.message && (!etat.succes || !modifie) ? (
            <p className={`text-sm ${etat.succes ? "text-status-dispo" : "text-status-occupee"}`}>{etat.message}</p>
          ) : (
            <p className="text-xs text-slate-500">Vous pouvez enregistrer et revenir plus tard.</p>
          )}
        </div>
      </form>

      <div className="flex flex-col gap-3 border-t border-slate-100 pt-4">
        <h3 className="text-sm font-semibold text-slate-700">5. Relire et signer</h3>
        {manques.length > 0 ? (
          <div className="rounded-md bg-amber-50 p-3 text-sm text-amber-900">
            <p className="font-medium">Il reste à compléter avant de signer :</p>
            <ul className="mt-1 list-disc pl-5">
              {manques.map((m) => (
                <li key={m}>{m}</li>
              ))}
            </ul>
          </div>
        ) : modifie ? (
          <p className="text-sm text-slate-600">Tout est rempli. Touchez « Enregistrer » pour pouvoir relire et signer.</p>
        ) : (
          <SignatureVolet2 version={version} lienPdf={lienPdf} bloque={bloque} prelevement={d.paiement === "PRELEVEMENT"} />
        )}
      </div>
    </div>
  );
}

function SignatureVolet2({ version, lienPdf, bloque, prelevement }: { version: string; lienPdf: string; bloque: boolean; prelevement: boolean }) {
  const [etat, soumettre, enCours] = useSoumission(signerVolet2, { succes: true });
  const coche = "mt-0.5 h-5 w-5 shrink-0 accent-brand-accent";
  return (
    <form onSubmit={soumettre} className="flex flex-col gap-3">
      <input type="hidden" name="version" value={version} />
      <a href={lienPdf} target="_blank" rel="noopener" className="inline-flex w-fit items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">
        <IconFileTypePdf size={16} aria-hidden /> Relire le formulaire rempli
      </a>
      <label className="flex items-start gap-2 text-sm text-slate-800">
        <input type="checkbox" name="lu" required disabled={bloque} className={coche} />
        <span>
          <strong>Lu et approuvé.</strong> Mes informations sont exactes, je demande mon affiliation au régime facultatif à partir du 1er janvier 2027 et j&apos;ai
          informé les personnes à couvrir.
        </span>
      </label>
      {prelevement && (
        <label className="flex items-start gap-2 text-sm text-slate-800">
          <input type="checkbox" name="mandat" required disabled={bloque} className={coche} />
          <span>
            <strong>Mandat SEPA.</strong> J&apos;autorise APICIL Prévoyance à prélever ces cotisations sur le compte indiqué. Ma signature vaut aussi pour ce mandat.
          </span>
        </label>
      )}
      <div className="flex flex-col gap-1">
        <span className="text-sm font-medium text-slate-700">Ma signature, avec le doigt ou la souris</span>
        <PadSignature nom="signature" desactive={bloque} />
      </div>
      {bloque && <p className="text-xs text-slate-500">Signature impossible en mode « connecté en tant que ».</p>}
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" aria-busy={enCours} disabled={enCours || bloque} className="rounded-md bg-brand-accent px-5 py-3 text-base font-semibold text-white hover:bg-brand-accent/90 disabled:opacity-60">
          {enCours ? "Signature…" : "Signer"}
        </button>
        {etat.message && !etat.succes && <p className="text-sm text-status-occupee">{etat.message}</p>}
      </div>
    </form>
  );
}
