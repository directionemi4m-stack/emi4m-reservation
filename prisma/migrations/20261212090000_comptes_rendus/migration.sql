-- CreateEnum
CREATE TYPE "TypeCompteRendu" AS ENUM ('BILAN_PROJET', 'REUNION');

-- CreateTable
CREATE TABLE "CompteRendu" (
    "id" TEXT NOT NULL,
    "type" "TypeCompteRendu" NOT NULL,
    "titre" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "annee" INTEGER NOT NULL,
    "contenu" BYTEA NOT NULL,
    "extension" TEXT NOT NULL,
    "nomFichier" TEXT NOT NULL,
    "driveFileId" TEXT,
    "driveUrl" TEXT,
    "creeLe" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CompteRendu_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CompteRendu_annee_idx" ON "CompteRendu"("annee");
