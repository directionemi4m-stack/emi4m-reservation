// « Scanner » maison pour les photos de documents papier, à la manière du scanner de Google
// Drive : repérage de la feuille, redressement de la perspective, puis nettoyage (fond blanc,
// ombres effacées, texte foncé). Calculs purs sur des pixels RGBA (aucun accès au DOM),
// utilisés dans le navigateur par EditeurScan et testés dans scanDocument.test.ts.

export interface Point {
  x: number;
  y: number;
}

export interface Pixels {
  data: Uint8ClampedArray; // RGBA
  width: number;
  height: number;
}

export type ModeScan = "document" | "couleur" | "photo";

export function niveauxDeGris({ data, width, height }: Pixels): Uint8ClampedArray {
  const g = new Uint8ClampedArray(width * height);
  for (let i = 0, j = 0; i < g.length; i++, j += 4) g[i] = (data[j] * 77 + data[j + 1] * 150 + data[j + 2] * 29) >> 8;
  return g;
}

// Flou par moyenne glissante (horizontal puis vertical), rayon r.
function flouBoite(g: Uint8ClampedArray, l: number, h: number, r: number): Uint8ClampedArray {
  const tmp = new Float32Array(l * h);
  const out = new Uint8ClampedArray(l * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < l; x++) {
      let s = 0;
      let n = 0;
      for (let k = Math.max(0, x - r); k <= Math.min(l - 1, x + r); k++, n++) s += g[y * l + k];
      tmp[y * l + x] = s / n;
    }
  }
  for (let x = 0; x < l; x++) {
    for (let y = 0; y < h; y++) {
      let s = 0;
      let n = 0;
      for (let k = Math.max(0, y - r); k <= Math.min(h - 1, y + r); k++, n++) s += tmp[k * l + x];
      out[y * l + x] = s / n;
    }
  }
  return out;
}

// Seuil d'Otsu : sépare au mieux les pixels clairs (la feuille) des foncés (le fond).
function seuilOtsu(g: Uint8ClampedArray): number {
  const hist = new Array<number>(256).fill(0);
  for (const v of g) hist[v]++;
  let somme = 0;
  for (let i = 0; i < 256; i++) somme += i * hist[i];
  let sommeB = 0;
  let poidsB = 0;
  let meilleur = 0;
  let seuil = 128;
  for (let t = 0; t < 256; t++) {
    poidsB += hist[t];
    if (poidsB === 0) continue;
    const poidsF = g.length - poidsB;
    if (poidsF === 0) break;
    sommeB += t * hist[t];
    const mB = sommeB / poidsB;
    const mF = (somme - sommeB) / poidsF;
    const variance = poidsB * poidsF * (mB - mF) ** 2;
    if (variance > meilleur) {
      meilleur = variance;
      seuil = t;
    }
  }
  return seuil;
}

const produitVectoriel = (o: Point, a: Point, b: Point) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);

// Enveloppe convexe (chaîne monotone d'Andrew).
function enveloppe(points: Point[]): Point[] {
  const p = [...points].sort((a, b) => a.x - b.x || a.y - b.y);
  if (p.length < 3) return p;
  const bas: Point[] = [];
  for (const q of p) {
    while (bas.length >= 2 && produitVectoriel(bas[bas.length - 2], bas[bas.length - 1], q) <= 0) bas.pop();
    bas.push(q);
  }
  const haut: Point[] = [];
  for (let i = p.length - 1; i >= 0; i--) {
    while (haut.length >= 2 && produitVectoriel(haut[haut.length - 2], haut[haut.length - 1], p[i]) <= 0) haut.pop();
    haut.push(p[i]);
  }
  return [...bas.slice(0, -1), ...haut.slice(0, -1)];
}

function aire(poly: Point[]): number {
  let s = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    s += a.x * b.y - b.x * a.y;
  }
  return Math.abs(s) / 2;
}

// Coins dans l'ordre haut-gauche, haut-droit, bas-droit, bas-gauche.
export function ordonnerCoins(coins: Point[]): Point[] {
  const cx = coins.reduce((s, p) => s + p.x, 0) / 4;
  const cy = coins.reduce((s, p) => s + p.y, 0) / 4;
  const tries = [...coins].sort((a, b) => Math.atan2(a.y - cy, a.x - cx) - Math.atan2(b.y - cy, b.x - cx));
  let debut = 0;
  tries.forEach((p, i) => {
    if (p.x + p.y < tries[debut].x + tries[debut].y) debut = i;
  });
  return [...tries.slice(debut), ...tries.slice(0, debut)];
}

// Repère la feuille sur une photo réduite (300 à 400 px de côté suffisent) : la plus grande
// zone claire, puis le quadrilatère d'aire maximale inscrit dans son enveloppe convexe.
// null si rien de convaincant (l'utilisateur place alors les coins lui-même).
export function detecterCoins(p: Pixels): Point[] | null {
  const { width: l, height: h } = p;
  const g = flouBoite(niveauxDeGris(p), l, h, 2);
  const seuil = seuilOtsu(g);
  const clair = new Uint8Array(l * h);
  let nbClairs = 0;
  for (let i = 0; i < g.length; i++) {
    if (g[i] > seuil) {
      clair[i] = 1;
      nbClairs++;
    }
  }
  if (nbClairs < l * h * 0.1) return null;

  // Plus grande zone claire d'un seul tenant.
  const etiquette = new Int32Array(l * h);
  let meilleure = 0;
  let tailleMax = 0;
  let courante = 0;
  const pile: number[] = [];
  for (let depart = 0; depart < clair.length; depart++) {
    if (!clair[depart] || etiquette[depart]) continue;
    courante++;
    let taille = 0;
    etiquette[depart] = courante;
    pile.push(depart);
    while (pile.length) {
      const i = pile.pop()!;
      taille++;
      const x = i % l;
      const voisins = [x > 0 ? i - 1 : -1, x < l - 1 ? i + 1 : -1, i - l, i + l];
      for (const v of voisins) {
        if (v >= 0 && v < clair.length && clair[v] && !etiquette[v]) {
          etiquette[v] = courante;
          pile.push(v);
        }
      }
    }
    if (taille > tailleMax) {
      tailleMax = taille;
      meilleure = courante;
    }
  }
  if (tailleMax < l * h * 0.1) return null;

  // Une ombre sur la feuille (téléphone, main) l'assombrit en douceur : on étend la zone de
  // proche en proche à travers les pixels où l'image varie peu. Le bord de la feuille, lui,
  // est une marche nette (forte variation locale, mesurée canal par canal : une feuille dans
  // l'ombre peut avoir la luminosité de la table, rarement sa couleur) qui arrête l'extension.
  const canal = (c: number) => {
    const t = new Uint8ClampedArray(l * h);
    for (let i = 0; i < t.length; i++) t[i] = p.data[i * 4 + c];
    return flouBoite(t, l, h, 2);
  };
  const canaux = [canal(0), canal(1), canal(2)];
  const variation = new Uint8Array(l * h).fill(255);
  for (let y = 1; y < h - 1; y++)
    for (let x = 1; x < l - 1; x++) {
      const i = y * l + x;
      let m = 0;
      for (const c of canaux) m = Math.max(m, Math.abs(c[i + 1] - c[i - 1]), Math.abs(c[i + l] - c[i - l]));
      variation[i] = m;
    }
  const voisinsProches = (v: number) => variation[v] <= 6;
  const feuille = new Uint8Array(l * h);
  const file: number[] = [];
  for (let i = 0; i < etiquette.length; i++) {
    if (etiquette[i] === meilleure) {
      feuille[i] = 1;
      file.push(i);
    }
  }
  for (let k = 0; k < file.length; k++) {
    const i = file[k];
    const x = i % l;
    const voisins = [x > 0 ? i - 1 : -1, x < l - 1 ? i + 1 : -1, i - l, i + l];
    for (const v of voisins) {
      if (v >= 0 && v < feuille.length && !feuille[v] && voisinsProches(v)) {
        feuille[v] = 1;
        file.push(v);
      }
    }
  }
  // Fuite vers toute la photo (feuille sur une table claire, sans bord net) : on s'en
  // tient à la zone claire de départ.
  if (file.length > l * h * 0.9) {
    for (let i = 0; i < etiquette.length; i++) feuille[i] = etiquette[i] === meilleure ? 1 : 0;
  } else {
    tailleMax = file.length;
  }

  // Bord de la zone : extrémités gauche et droite de chaque ligne suffisent pour l'enveloppe.
  const bord: Point[] = [];
  for (let y = 0; y < h; y++) {
    let gauche = -1;
    let droite = -1;
    for (let x = 0; x < l; x++) {
      if (feuille[y * l + x]) {
        if (gauche < 0) gauche = x;
        droite = x;
      }
    }
    if (gauche >= 0) bord.push({ x: gauche, y }, { x: droite, y });
  }
  let env = enveloppe(bord);
  if (env.length < 4) return null;
  if (env.length > 60) {
    const pas = env.length / 60;
    env = Array.from({ length: 60 }, (_, i) => env[Math.floor(i * pas)]);
  }

  // Quadrilatère d'aire maximale dont les sommets sont pris sur l'enveloppe.
  let quad: Point[] = [];
  let aireMax = 0;
  const n = env.length;
  for (let a = 0; a < n; a++)
    for (let b = a + 1; b < n; b++)
      for (let c = b + 1; c < n; c++)
        for (let d = c + 1; d < n; d++) {
          const s = aire([env[a], env[b], env[c], env[d]]);
          if (s > aireMax) {
            aireMax = s;
            quad = [env[a], env[b], env[c], env[d]];
          }
        }
  // Trop petit, ou zone claire très loin d'un quadrilatère (reflet, objet clair…).
  if (aireMax < l * h * 0.15 || tailleMax < aireMax * 0.8) return null;
  return ordonnerCoins(quad);
}

// Homographie qui envoie chaque point de « de » sur le point de même rang de « vers »
// (8 coefficients, le 9e vaut 1), résolue par élimination de Gauss.
export function homographie(de: Point[], vers: Point[]): number[] {
  const A: number[][] = [];
  for (let i = 0; i < 4; i++) {
    const { x, y } = de[i];
    const { x: u, y: v } = vers[i];
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u]);
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y, v]);
  }
  for (let col = 0; col < 8; col++) {
    let pivot = col;
    for (let r = col + 1; r < 8; r++) if (Math.abs(A[r][col]) > Math.abs(A[pivot][col])) pivot = r;
    [A[col], A[pivot]] = [A[pivot], A[col]];
    for (let r = 0; r < 8; r++) {
      if (r === col) continue;
      const f = A[r][col] / A[col][col];
      for (let k = col; k < 9; k++) A[r][k] -= f * A[col][k];
    }
  }
  return A.map((ligne, i) => ligne[8] / ligne[i]);
}

export function appliquer(H: number[], { x, y }: Point): Point {
  const d = H[6] * x + H[7] * y + 1;
  return { x: (H[0] * x + H[1] * y + H[2]) / d, y: (H[3] * x + H[4] * y + H[5]) / d };
}

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

// Taille de la page redressée : côtés les plus longs du quadrilatère, plafonnés.
export function dimensionsSortie(coins: Point[], coteMax: number) {
  const [hg, hd, bd, bg] = coins;
  let l = Math.max(distance(hg, hd), distance(bg, bd));
  let h = Math.max(distance(hg, bg), distance(hd, bd));
  // La perspective fausse un peu les proportions : une page presque au format A4 est remise
  // exactement au format A4 (portrait ou paysage).
  const A4 = Math.SQRT2;
  const rapport = Math.max(l, h) / Math.min(l, h);
  if (Math.abs(rapport / A4 - 1) < 0.05) {
    if (h >= l) h = l * A4;
    else l = h * A4;
  }
  const e = Math.min(1, coteMax / Math.max(l, h));
  return { largeur: Math.max(1, Math.round(l * e)), hauteur: Math.max(1, Math.round(h * e)) };
}

// La zone délimitée par les 4 coins, remise à plat en un rectangle largeur × hauteur.
export function redresser(src: Pixels, coins: Point[], largeur: number, hauteur: number): Pixels {
  const H = homographie(
    [{ x: 0, y: 0 }, { x: largeur - 1, y: 0 }, { x: largeur - 1, y: hauteur - 1 }, { x: 0, y: hauteur - 1 }],
    coins
  );
  const out = new Uint8ClampedArray(largeur * hauteur * 4);
  const { data, width: l, height: h } = src;
  let o = 0;
  for (let v = 0; v < hauteur; v++) {
    for (let u = 0; u < largeur; u++, o += 4) {
      const d = H[6] * u + H[7] * v + 1;
      const x = Math.min(l - 1.001, Math.max(0, (H[0] * u + H[1] * v + H[2]) / d));
      const y = Math.min(h - 1.001, Math.max(0, (H[3] * u + H[4] * v + H[5]) / d));
      const x0 = Math.floor(x);
      const y0 = Math.floor(y);
      const fx = x - x0;
      const fy = y - y0;
      const i00 = (y0 * l + x0) * 4;
      const i10 = i00 + 4;
      const i01 = i00 + l * 4;
      const i11 = i01 + 4;
      for (let c = 0; c < 3; c++) {
        const haut = data[i00 + c] * (1 - fx) + data[i10 + c] * fx;
        const bas = data[i01 + c] * (1 - fx) + data[i11 + c] * fx;
        out[o + c] = haut * (1 - fy) + bas * fy;
      }
      out[o + 3] = 255;
    }
  }
  return { data: out, width: largeur, height: hauteur };
}

// Teinte du papier en chaque point (éclairage, ombres) : moyennes par cases, dont on garde
// la plus claire des voisines (le texte disparaît), lissées puis interpolées.
function fondPapier(g: Uint8ClampedArray, l: number, h: number): (x: number, y: number) => number {
  const B = Math.max(8, Math.round(Math.max(l, h) / 48));
  const gl = Math.ceil(l / B);
  const gh = Math.ceil(h / B);
  let cases = new Float32Array(gl * gh);
  for (let cy = 0; cy < gh; cy++)
    for (let cx = 0; cx < gl; cx++) {
      let s = 0;
      let n = 0;
      for (let y = cy * B; y < Math.min(h, (cy + 1) * B); y++)
        for (let x = cx * B; x < Math.min(l, (cx + 1) * B); x++, n++) s += g[y * l + x];
      cases[cy * gl + cx] = s / n;
    }
  const voisinage = (f: (vals: number[]) => number) => {
    const res = new Float32Array(gl * gh);
    for (let cy = 0; cy < gh; cy++)
      for (let cx = 0; cx < gl; cx++) {
        const vals: number[] = [];
        for (let dy = -1; dy <= 1; dy++)
          for (let dx = -1; dx <= 1; dx++) {
            const x = cx + dx;
            const y = cy + dy;
            if (x >= 0 && y >= 0 && x < gl && y < gh) vals.push(cases[y * gl + x]);
          }
        res[cy * gl + cx] = f(vals);
      }
    cases = res;
  };
  voisinage((v) => Math.max(...v));
  voisinage((v) => Math.max(...v));
  voisinage((v) => v.reduce((a, b) => a + b, 0) / v.length);
  return (x, y) => {
    const fx = Math.min(gl - 1, Math.max(0, x / B - 0.5));
    const fy = Math.min(gh - 1, Math.max(0, y / B - 0.5));
    const x0 = Math.floor(fx);
    const y0 = Math.floor(fy);
    const x1 = Math.min(gl - 1, x0 + 1);
    const y1 = Math.min(gh - 1, y0 + 1);
    const ax = fx - x0;
    const ay = fy - y0;
    const haut = cases[y0 * gl + x0] * (1 - ax) + cases[y0 * gl + x1] * ax;
    const bas = cases[y1 * gl + x0] * (1 - ax) + cases[y1 * gl + x1] * ax;
    return Math.max(40, haut * (1 - ay) + bas * ay);
  };
}

// Aspect « scanner » : fond ramené au blanc, ombres effacées, encre renforcée. « document »
// en niveaux de gris, « couleur » en gardant les couleurs (tampons, logos), « photo » intact.
export function nettoyer(p: Pixels, mode: ModeScan): Pixels {
  if (mode === "photo") return p;
  const { data, width: l, height: h } = p;
  const g = niveauxDeGris(p);
  const fond = fondPapier(g, l, h);
  const out = new Uint8ClampedArray(data.length);
  const gain = mode === "document" ? 1.6 : 1.35;
  const encre = (v: number) => 255 - Math.min(255, Math.max(0, 255 - v - 12) * gain);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < l; x++) {
      const i = y * l + x;
      const f = 255 / fond(x, y);
      if (mode === "document") {
        const v = encre(g[i] * f);
        out[i * 4] = out[i * 4 + 1] = out[i * 4 + 2] = v;
      } else {
        for (let c = 0; c < 3; c++) out[i * 4 + c] = encre(data[i * 4 + c] * f);
      }
      out[i * 4 + 3] = 255;
    }
  return { data: out, width: l, height: h };
}
