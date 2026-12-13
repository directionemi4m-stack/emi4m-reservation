-- Volet 2 de la mutuelle (ayants droit, options) complété et signé dans l'appli.
ALTER TYPE "TypePieceMutuelle" ADD VALUE 'PIECE_IDENTITE';
ALTER TYPE "TypePieceMutuelle" ADD VALUE 'ATTESTATION_AYANT_DROIT';
ALTER TYPE "TypePieceMutuelle" ADD VALUE 'CERTIFICAT_SCOLARITE';

CREATE TABLE "Volet2Mutuelle" (
    "id" TEXT NOT NULL,
    "dossierId" TEXT NOT NULL,
    "donnees" TEXT,
    "certificatScolarite" BOOLEAN NOT NULL DEFAULT false,
    "signature" BYTEA,
    "signeLe" TIMESTAMP(3),
    "pieceId" TEXT,
    "demandeLe" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "majLe" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Volet2Mutuelle_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "Volet2Mutuelle_dossierId_key" ON "Volet2Mutuelle"("dossierId");

ALTER TABLE "Volet2Mutuelle" ADD CONSTRAINT "Volet2Mutuelle_dossierId_fkey" FOREIGN KEY ("dossierId") REFERENCES "DossierMutuelle"("id") ON DELETE CASCADE ON UPDATE CASCADE;
