// Archive ZIP sans compression (méthode « stored ») : les pièces sont déjà des PDF ou des
// JPEG compressés, le gain serait nul. Noms en UTF-8 (bit 11), dates au format DOS.

const TABLE_CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

export function crc32(octets: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < octets.length; i++) c = TABLE_CRC[(c ^ octets[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

export interface FichierZip {
  chemin: string; // « 02_Salaries/BETHOUX_Stéphanie/RIB.pdf »
  contenu: Uint8Array;
}

function dateDos(d: Date) {
  const heure = (d.getHours() << 11) | (d.getMinutes() << 5) | Math.floor(d.getSeconds() / 2);
  const jour = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
  return { heure, jour };
}

export function creerZip(fichiers: FichierZip[], quand = new Date()): Uint8Array {
  const { heure, jour } = dateDos(quand);
  const locaux: Uint8Array[] = [];
  const centraux: Uint8Array[] = [];
  let decalage = 0;
  const vus = new Set<string>();

  for (const f of fichiers) {
    let chemin = f.chemin.replace(/\\/g, "/").replace(/^\/+/, "");
    // Deux pièces au même nom : « (2) » avant l'extension.
    for (let n = 2; vus.has(chemin); n++) chemin = f.chemin.replace(/(\.[^./]+)?$/, ` (${n})$1`);
    vus.add(chemin);
    const nom = new TextEncoder().encode(chemin);
    const crc = crc32(f.contenu);
    const taille = f.contenu.length;

    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(4, 20, true);
    local.setUint16(6, 0x0800, true);
    local.setUint16(8, 0, true);
    local.setUint16(10, heure, true);
    local.setUint16(12, jour, true);
    local.setUint32(14, crc, true);
    local.setUint32(18, taille, true);
    local.setUint32(22, taille, true);
    local.setUint16(26, nom.length, true);
    local.setUint16(28, 0, true);
    locaux.push(new Uint8Array(local.buffer), nom, f.contenu);

    const central = new DataView(new ArrayBuffer(46));
    central.setUint32(0, 0x02014b50, true);
    central.setUint16(4, 20, true);
    central.setUint16(6, 20, true);
    central.setUint16(8, 0x0800, true);
    central.setUint16(10, 0, true);
    central.setUint16(12, heure, true);
    central.setUint16(14, jour, true);
    central.setUint32(16, crc, true);
    central.setUint32(20, taille, true);
    central.setUint32(24, taille, true);
    central.setUint16(28, nom.length, true);
    central.setUint32(42, decalage, true);
    centraux.push(new Uint8Array(central.buffer), nom);

    decalage += 30 + nom.length + taille;
  }

  const tailleCentral = centraux.reduce((s, b) => s + b.length, 0);
  const fin = new DataView(new ArrayBuffer(22));
  fin.setUint32(0, 0x06054b50, true);
  fin.setUint16(8, fichiers.length, true);
  fin.setUint16(10, fichiers.length, true);
  fin.setUint32(12, tailleCentral, true);
  fin.setUint32(16, decalage, true);

  const morceaux = [...locaux, ...centraux, new Uint8Array(fin.buffer)];
  const sortie = new Uint8Array(morceaux.reduce((s, b) => s + b.length, 0));
  let i = 0;
  for (const m of morceaux) {
    sortie.set(m, i);
    i += m.length;
  }
  return sortie;
}
