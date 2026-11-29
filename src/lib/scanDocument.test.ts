import { describe, expect, it } from "vitest";
import { appliquer, detecterCoins, dimensionsSortie, homographie, nettoyer, ordonnerCoins, redresser, type Pixels, type Point } from "./scanDocument";

function image(l: number, h: number, couleur: (x: number, y: number) => number | number[]): Pixels {
  const data = new Uint8ClampedArray(l * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < l; x++) {
      const v = couleur(x, y);
      data.set(typeof v === "number" ? [v, v, v, 255] : [...v, 255], (y * l + x) * 4);
    }
  return { data, width: l, height: h };
}

function dansPolygone(p: Point, poly: Point[]) {
  let dedans = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i];
    const b = poly[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) dedans = !dedans;
  }
  return dedans;
}

const proche = (a: Point, b: Point, tol: number) => Math.hypot(a.x - b.x, a.y - b.y) <= tol;

describe("detecterCoins", () => {
  it("retrouve une feuille claire penchée sur une table foncée", () => {
    const feuille = [{ x: 70, y: 30 }, { x: 300, y: 55 }, { x: 280, y: 260 }, { x: 40, y: 230 }];
    const photo = image(340, 300, (x, y) => (dansPolygone({ x, y }, feuille) ? 225 : 70));
    const coins = detecterCoins(photo);
    expect(coins).not.toBeNull();
    coins!.forEach((c, i) => expect(proche(c, feuille[i], 5)).toBe(true));
  });

  it("suit la feuille dans une ombre qui l'assombrit plus que la table", () => {
    const feuille = [{ x: 70, y: 30 }, { x: 300, y: 55 }, { x: 280, y: 260 }, { x: 40, y: 230 }];
    // Table en bois (brune, veinée) ; ombre douce vers le coin bas-droit : le papier y tombe
    // à 70, plus sombre que la table.
    const photo = image(340, 300, (x, y) => {
      if (!dansPolygone({ x, y }, feuille)) {
        const t = (x * 7 + y * 3) % 9;
        return [125 + t, 85 + t, 50 + t];
      }
      const d = Math.hypot(x - 290, y - 270);
      return d < 160 ? 70 + (155 * d) / 160 : 225;
    });
    const coins = detecterCoins(photo);
    expect(coins).not.toBeNull();
    coins!.forEach((c, i) => expect(proche(c, feuille[i], 6)).toBe(true));
  });

  it("ne devine rien sur une image uniforme", () => {
    expect(detecterCoins(image(100, 80, () => 128))).toBeNull();
  });
});

describe("ordonnerCoins", () => {
  it("haut-gauche, haut-droit, bas-droit, bas-gauche", () => {
    const attendu = [{ x: 0, y: 0 }, { x: 10, y: 1 }, { x: 9, y: 12 }, { x: 1, y: 11 }];
    expect(ordonnerCoins([attendu[2], attendu[0], attendu[3], attendu[1]])).toEqual(attendu);
  });
});

describe("homographie et redressement", () => {
  it("envoie les 4 coins sur les 4 cibles", () => {
    const de = [{ x: 0, y: 0 }, { x: 99, y: 0 }, { x: 99, y: 149 }, { x: 0, y: 149 }];
    const vers = [{ x: 12, y: 8 }, { x: 180, y: 30 }, { x: 170, y: 240 }, { x: 5, y: 220 }];
    const H = homographie(de, vers);
    de.forEach((p, i) => expect(proche(appliquer(H, p), vers[i], 1e-6)).toBe(true));
  });

  it("remet la feuille à plat : le fond de table disparaît", () => {
    const feuille = [{ x: 70, y: 30 }, { x: 300, y: 55 }, { x: 280, y: 260 }, { x: 40, y: 230 }];
    const photo = image(340, 300, (x, y) => (dansPolygone({ x, y }, feuille) ? 225 : 70));
    const { largeur, hauteur } = dimensionsSortie(feuille, 2000);
    expect(largeur).toBeGreaterThan(220);
    const plat = redresser(photo, feuille, largeur, hauteur);
    let fonces = 0;
    for (let i = 0; i < plat.data.length; i += 4) if (plat.data[i] < 150) fonces++;
    expect(fonces / (largeur * hauteur)).toBeLessThan(0.02);
  });

  it("plafonne la taille de sortie", () => {
    const d = dimensionsSortie([{ x: 0, y: 0 }, { x: 4000, y: 0 }, { x: 4000, y: 3000 }, { x: 0, y: 3000 }], 2000);
    expect(d).toEqual({ largeur: 2000, hauteur: 1500 });
  });

  it("remet au format A4 une page qui en est proche", () => {
    const d = dimensionsSortie([{ x: 0, y: 0 }, { x: 1000, y: 0 }, { x: 1000, y: 1380 }, { x: 0, y: 1380 }], 2000);
    expect(d.hauteur / d.largeur).toBeCloseTo(Math.SQRT2, 2);
  });
});

describe("nettoyer", () => {
  // Papier grisâtre avec une ombre à droite, et une ligne de texte.
  const page = image(400, 300, (x, y) => {
    const papier = 190 - (x > 250 ? 50 : 0);
    return y >= 140 && y < 150 && x > 40 && x < 360 ? 50 : papier;
  });

  it("document : fond blanc (ombre comprise), texte foncé", () => {
    const n = nettoyer(page, "document");
    const px = (x: number, y: number) => n.data[(y * 400 + x) * 4];
    expect(px(100, 60)).toBeGreaterThan(245);
    expect(px(320, 60)).toBeGreaterThan(240);
    expect(px(100, 145)).toBeLessThan(90);
  });

  it("photo : rien ne change", () => {
    expect(nettoyer(page, "photo")).toBe(page);
  });
});
