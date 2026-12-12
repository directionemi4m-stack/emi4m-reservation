const MORCEAU = 256 * 1024;

// Un fichier envoyé en flux : l'hébergement refuse une réponse d'un bloc de plus de 4,5 Mo.
export function enFlux(contenu: Uint8Array): ReadableStream<Uint8Array> {
  const octets = new Uint8Array(contenu);
  let position = 0;
  return new ReadableStream<Uint8Array>({
    pull(controleur) {
      if (position >= octets.length) return controleur.close();
      controleur.enqueue(octets.slice(position, position + MORCEAU));
      position += MORCEAU;
    },
  });
}
