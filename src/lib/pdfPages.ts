import { PDFDocument } from "pdf-lib";

// Un PDF par page. Sert aux pièces qui concernent plusieurs personnes (attestations de droits,
// certificats de scolarité) : une page, une personne, et plus de confusion possible.
export async function decouperParPage(pdf: Uint8Array): Promise<Uint8Array[]> {
  const source = await PDFDocument.load(pdf);
  const pages = source.getPageCount();
  if (pages <= 1) return [pdf];
  const sortie: Uint8Array[] = [];
  for (let i = 0; i < pages; i++) {
    const seule = await PDFDocument.create();
    const [page] = await seule.copyPages(source, [i]);
    seule.addPage(page);
    sortie.push(await seule.save());
  }
  return sortie;
}

export async function nbPages(pdf: Uint8Array): Promise<number> {
  return (await PDFDocument.load(pdf)).getPageCount();
}
