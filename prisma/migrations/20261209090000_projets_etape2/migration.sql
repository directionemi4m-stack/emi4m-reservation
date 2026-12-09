-- AlterTable
ALTER TABLE "EvenementSaison" ADD COLUMN     "projetId" TEXT;

-- AlterTable
ALTER TABLE "SubventionProjet" ADD COLUMN     "rappelLe" DATE;

-- CreateTable
CREATE TABLE "EcheanceProjet" (
    "id" TEXT NOT NULL,
    "projetId" TEXT NOT NULL,
    "libelle" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "faiteLe" TIMESTAMP(3),
    "rappelLe" DATE,
    "creeLe" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EcheanceProjet_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "EcheanceProjet_projetId_idx" ON "EcheanceProjet"("projetId");

-- CreateIndex
CREATE INDEX "EvenementSaison_projetId_idx" ON "EvenementSaison"("projetId");

-- AddForeignKey
ALTER TABLE "EvenementSaison" ADD CONSTRAINT "EvenementSaison_projetId_fkey" FOREIGN KEY ("projetId") REFERENCES "Projet"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EcheanceProjet" ADD CONSTRAINT "EcheanceProjet_projetId_fkey" FOREIGN KEY ("projetId") REFERENCES "Projet"("id") ON DELETE CASCADE ON UPDATE CASCADE;

