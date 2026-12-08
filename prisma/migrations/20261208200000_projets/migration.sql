-- CreateEnum
CREATE TYPE "TypeProjet" AS ENUM ('ACTION_CULTURELLE', 'PRESTATION', 'EVENEMENT', 'SUBVENTION', 'ACHAT', 'AUTRE');

-- CreateEnum
CREATE TYPE "StatutProjet" AS ENUM ('PREPARATION', 'EN_COURS', 'TERMINE', 'ABANDONNE');

-- CreateEnum
CREATE TYPE "StatutSubvention" AS ENUM ('A_DEPOSER', 'DEPOSEE', 'ACCORDEE', 'REFUSEE');

-- AlterTable
ALTER TABLE "Facture" ADD COLUMN     "projetId" TEXT;

-- AlterTable
ALTER TABLE "DevisRecu" ADD COLUMN     "projetId" TEXT;

-- AlterTable
ALTER TABLE "DevisEmis" ADD COLUMN     "projetId" TEXT;

-- AlterTable
ALTER TABLE "FactureEmise" ADD COLUMN     "projetId" TEXT;

-- CreateTable
CREATE TABLE "Projet" (
    "id" TEXT NOT NULL,
    "titre" TEXT NOT NULL,
    "type" "TypeProjet" NOT NULL DEFAULT 'ACTION_CULTURELLE',
    "statut" "StatutProjet" NOT NULL DEFAULT 'PREPARATION',
    "partenaires" TEXT,
    "contact" TEXT,
    "debut" DATE,
    "fin" DATE,
    "depensesPrevuesCentimes" INTEGER,
    "recettesPrevuesCentimes" INTEGER,
    "notes" TEXT,
    "dossierDriveId" TEXT,
    "dossierDriveUrl" TEXT,
    "creeLe" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "majLe" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Projet_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DocumentProjet" (
    "id" TEXT NOT NULL,
    "projetId" TEXT NOT NULL,
    "libelle" TEXT NOT NULL,
    "nomFichier" TEXT NOT NULL,
    "driveFileId" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "ajouteLe" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DocumentProjet_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SubventionProjet" (
    "id" TEXT NOT NULL,
    "projetId" TEXT NOT NULL,
    "financeur" TEXT NOT NULL,
    "dispositif" TEXT,
    "statut" "StatutSubvention" NOT NULL DEFAULT 'A_DEPOSER',
    "dateLimite" DATE,
    "deposeeLe" DATE,
    "demandeCentimes" INTEGER,
    "decideeLe" DATE,
    "accordeCentimes" INTEGER,
    "bilanAvant" DATE,
    "bilanRenduLe" DATE,
    "notes" TEXT,
    "creeLe" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SubventionProjet_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VersementSubvention" (
    "id" TEXT NOT NULL,
    "subventionId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "montantCentimes" INTEGER NOT NULL,
    "libelle" TEXT,

    CONSTRAINT "VersementSubvention_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Projet_statut_idx" ON "Projet"("statut");

-- CreateIndex
CREATE INDEX "DocumentProjet_projetId_idx" ON "DocumentProjet"("projetId");

-- CreateIndex
CREATE INDEX "SubventionProjet_projetId_idx" ON "SubventionProjet"("projetId");

-- CreateIndex
CREATE INDEX "VersementSubvention_subventionId_idx" ON "VersementSubvention"("subventionId");

-- CreateIndex
CREATE INDEX "Facture_projetId_idx" ON "Facture"("projetId");

-- CreateIndex
CREATE INDEX "DevisRecu_projetId_idx" ON "DevisRecu"("projetId");

-- CreateIndex
CREATE INDEX "DevisEmis_projetId_idx" ON "DevisEmis"("projetId");

-- CreateIndex
CREATE INDEX "FactureEmise_projetId_idx" ON "FactureEmise"("projetId");

-- AddForeignKey
ALTER TABLE "Facture" ADD CONSTRAINT "Facture_projetId_fkey" FOREIGN KEY ("projetId") REFERENCES "Projet"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DocumentProjet" ADD CONSTRAINT "DocumentProjet_projetId_fkey" FOREIGN KEY ("projetId") REFERENCES "Projet"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SubventionProjet" ADD CONSTRAINT "SubventionProjet_projetId_fkey" FOREIGN KEY ("projetId") REFERENCES "Projet"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VersementSubvention" ADD CONSTRAINT "VersementSubvention_subventionId_fkey" FOREIGN KEY ("subventionId") REFERENCES "SubventionProjet"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DevisRecu" ADD CONSTRAINT "DevisRecu_projetId_fkey" FOREIGN KEY ("projetId") REFERENCES "Projet"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DevisEmis" ADD CONSTRAINT "DevisEmis_projetId_fkey" FOREIGN KEY ("projetId") REFERENCES "Projet"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FactureEmise" ADD CONSTRAINT "FactureEmise_projetId_fkey" FOREIGN KEY ("projetId") REFERENCES "Projet"("id") ON DELETE SET NULL ON UPDATE CASCADE;

