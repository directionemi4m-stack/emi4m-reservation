-- CreateTable
CREATE TABLE "AttestationTravail" (
    "id" TEXT NOT NULL,
    "salarieId" TEXT NOT NULL,
    "emiseLe" DATE NOT NULL,
    "fonction" TEXT NOT NULL,
    "enPoste" BOOLEAN NOT NULL DEFAULT true,
    "debut" DATE,
    "fin" DATE,
    "precisions" TEXT,
    "signee" BOOLEAN NOT NULL DEFAULT false,
    "scan" BOOLEAN NOT NULL DEFAULT false,
    "pdf" BYTEA NOT NULL,
    "nomFichier" TEXT NOT NULL,
    "driveFileId" TEXT,
    "driveUrl" TEXT,
    "envoyeeLe" TIMESTAMP(3),
    "envoyeeA" TEXT,
    "creeLe" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AttestationTravail_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "AttestationTravail_salarieId_emiseLe_idx" ON "AttestationTravail"("salarieId", "emiseLe");

-- AddForeignKey
ALTER TABLE "AttestationTravail" ADD CONSTRAINT "AttestationTravail_salarieId_fkey" FOREIGN KEY ("salarieId") REFERENCES "SalarieSante"("id") ON DELETE CASCADE ON UPDATE CASCADE;
