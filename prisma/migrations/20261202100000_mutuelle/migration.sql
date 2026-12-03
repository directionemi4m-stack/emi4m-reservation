-- CreateEnum
CREATE TYPE "CategorieMutuelle" AS ENUM ('SALARIE', 'RETRAITE');

-- CreateEnum
CREATE TYPE "ChoixMutuelle" AS ENUM ('A_DECIDER', 'AFFILIATION', 'DISPENSE');

-- CreateEnum
CREATE TYPE "MotifDispenseMutuelle" AS ENUM ('COLLECTIF_AUTRE', 'AGENT_PUBLIC', 'C2S', 'CONTRAT_INDIVIDUEL', 'TEMPS_PARTIEL', 'CDD_COURT');

-- CreateEnum
CREATE TYPE "TypePieceMutuelle" AS ENUM ('RIB', 'ATTESTATION_AMELI', 'JUSTIFICATIF_DISPENSE', 'VOLET_2', 'AUTRE');

-- CreateTable
CREATE TABLE "DossierMutuelle" (
    "id" TEXT NOT NULL,
    "userId" TEXT,
    "nom" TEXT NOT NULL,
    "prenom" TEXT NOT NULL,
    "categorie" "CategorieMutuelle" NOT NULL DEFAULT 'SALARIE',
    "ordre" INTEGER NOT NULL DEFAULT 0,
    "choix" "ChoixMutuelle" NOT NULL DEFAULT 'A_DECIDER',
    "motifDispense" "MotifDispenseMutuelle",
    "situation" TEXT,
    "bulletinPdf" BYTEA,
    "bulletinNomFichier" TEXT,
    "salarieSignature" BYTEA,
    "salarieSigneLe" TIMESTAMP(3),
    "salarieVersion" TEXT,
    "employeurSignature" BYTEA,
    "employeurNom" TEXT,
    "employeurSigneLe" TIMESTAMP(3),
    "documentDriveId" TEXT,
    "documentUrl" TEXT,
    "relanceLe" TIMESTAMP(3),
    "envoyeApicilLe" DATE,
    "departRetraiteLe" DATE,
    "informeLe" DATE,
    "creeLe" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "majLe" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DossierMutuelle_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PieceMutuelle" (
    "id" TEXT NOT NULL,
    "dossierId" TEXT NOT NULL,
    "type" "TypePieceMutuelle" NOT NULL,
    "libelle" TEXT,
    "contenu" BYTEA NOT NULL,
    "mimeType" TEXT NOT NULL,
    "nomFichier" TEXT NOT NULL,
    "driveFileId" TEXT,
    "driveUrl" TEXT,
    "deposeLe" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deposeParId" TEXT,

    CONSTRAINT "PieceMutuelle_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EtapeMutuelle" (
    "cle" TEXT NOT NULL,
    "libelle" TEXT NOT NULL,
    "detail" TEXT,
    "ordre" INTEGER NOT NULL,
    "faitLe" TIMESTAMP(3),
    "commentaire" TEXT,
    "contenu" BYTEA,
    "mimeType" TEXT,
    "nomFichier" TEXT,
    "driveFileId" TEXT,
    "driveUrl" TEXT,

    CONSTRAINT "EtapeMutuelle_pkey" PRIMARY KEY ("cle")
);

-- CreateIndex
CREATE UNIQUE INDEX "DossierMutuelle_userId_key" ON "DossierMutuelle"("userId");

-- CreateIndex
CREATE INDEX "DossierMutuelle_categorie_ordre_idx" ON "DossierMutuelle"("categorie", "ordre");

-- CreateIndex
CREATE INDEX "PieceMutuelle_dossierId_idx" ON "PieceMutuelle"("dossierId");

-- AddForeignKey
ALTER TABLE "DossierMutuelle" ADD CONSTRAINT "DossierMutuelle_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PieceMutuelle" ADD CONSTRAINT "PieceMutuelle_dossierId_fkey" FOREIGN KEY ("dossierId") REFERENCES "DossierMutuelle"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PieceMutuelle" ADD CONSTRAINT "PieceMutuelle_deposeParId_fkey" FOREIGN KEY ("deposeParId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

