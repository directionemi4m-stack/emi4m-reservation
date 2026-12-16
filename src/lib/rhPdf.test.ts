import { describe, expect, it } from "vitest";
import { civilite, periodeAttestation, villeDe } from "@/lib/rhPdf";

const jour = (t: string) => new Date(`${t}T00:00:00.000Z`);
const base = { salarie: { prenom: "Brigitte", nom: "Biechle", sexe: "F" }, fonction: "professeure de violoncelle", precisions: null, emiseLe: jour("2026-12-16") };

describe("attestation de travail", () => {
  it("dit depuis quand le salarié en poste exerce", () => {
    expect(periodeAttestation({ ...base, enPoste: true, debut: jour("2021-10-01"), fin: null })).toBe(" depuis le 1er octobre 2021");
    expect(periodeAttestation({ ...base, enPoste: true, debut: null, fin: null })).toBe("");
  });

  it("borne la période d'un ancien salarié", () => {
    expect(periodeAttestation({ ...base, enPoste: false, debut: jour("2022-10-01"), fin: jour("2025-09-30") })).toBe(", du 1er octobre 2022 au 30 septembre 2025");
    expect(periodeAttestation({ ...base, enPoste: false, debut: null, fin: jour("2025-09-30") })).toBe(" jusqu'au 30 septembre 2025");
  });

  it("garde la civilité et la ville de l'adresse", () => {
    expect(civilite({ prenom: "Brigitte", nom: "Biechle", sexe: "F" })).toBe("Madame");
    expect(villeDe("133, rue du Lycée Polonais\n38250 Villard-de-Lans")).toBe("Villard-de-Lans");
  });
});
