import { describe, expect, it } from "vitest";
import { PDFDocument } from "pdf-lib";
import { decouperParPage, nbPages } from "./pdfPages";

const pdfDe = async (pages: number) => {
  const doc = await PDFDocument.create();
  for (let i = 0; i < pages; i++) doc.addPage([200, 200]).drawText(`page ${i + 1}`);
  return doc.save();
};

describe("découpage d'un PDF", () => {
  it("rend un fichier par page, et laisse une page seule telle quelle", async () => {
    const trois = await pdfDe(3);
    expect(await nbPages(trois)).toBe(3);
    const pages = await decouperParPage(trois);
    expect(pages).toHaveLength(3);
    for (const p of pages) expect(await nbPages(p)).toBe(1);

    const une = await pdfDe(1);
    expect(await decouperParPage(une)).toEqual([une]);
  });
});
