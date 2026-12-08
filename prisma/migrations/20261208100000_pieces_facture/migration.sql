-- CreateTable
CREATE TABLE "PieceFacture" (
    "id" TEXT NOT NULL,
    "factureId" TEXT NOT NULL,
    "libelle" TEXT NOT NULL,
    "nomFichier" TEXT NOT NULL,
    "driveFileId" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "ajouteLe" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PieceFacture_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PieceFacture_factureId_idx" ON "PieceFacture"("factureId");

-- AddForeignKey
ALTER TABLE "PieceFacture" ADD CONSTRAINT "PieceFacture_factureId_fkey" FOREIGN KEY ("factureId") REFERENCES "Facture"("id") ON DELETE CASCADE ON UPDATE CASCADE;
