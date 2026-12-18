-- CreateEnum
CREATE TYPE "TypeDocumentFormation" AS ENUM ('CONVOCATION', 'ATTESTATION', 'PROGRAMME', 'ADMINISTRATIF');

-- CreateTable
CREATE TABLE "Formation" (
    "id" TEXT NOT NULL,
    "titre" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "horaires" TEXT,
    "lieu" TEXT,
    "organisme" TEXT,
    "creeLe" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Formation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DocumentFormation" (
    "id" TEXT NOT NULL,
    "formationId" TEXT NOT NULL,
    "userId" TEXT,
    "type" "TypeDocumentFormation" NOT NULL,
    "libelle" TEXT NOT NULL,
    "contenu" BYTEA NOT NULL,
    "nomFichier" TEXT NOT NULL,
    "driveFileId" TEXT,
    "envoyeLe" TIMESTAMP(3),
    "creeLe" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "DocumentFormation_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "Formation_date_idx" ON "Formation"("date");
CREATE INDEX "DocumentFormation_formationId_idx" ON "DocumentFormation"("formationId");
CREATE INDEX "DocumentFormation_userId_idx" ON "DocumentFormation"("userId");

ALTER TABLE "DocumentFormation" ADD CONSTRAINT "DocumentFormation_formationId_fkey" FOREIGN KEY ("formationId") REFERENCES "Formation"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "DocumentFormation" ADD CONSTRAINT "DocumentFormation_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
