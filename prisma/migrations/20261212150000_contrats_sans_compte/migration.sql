-- Contrats et avenants d'un salarié sans compte dans l'appli, et courriers du salarié (archivés).
ALTER TYPE "TypeContratProf" ADD VALUE 'COURRIER';
ALTER TABLE "ContratProf" ALTER COLUMN "profId" DROP NOT NULL;
ALTER TABLE "ContratProf" ADD COLUMN "salarieId" TEXT;
CREATE INDEX "ContratProf_salarieId_idx" ON "ContratProf"("salarieId");
ALTER TABLE "ContratProf" ADD CONSTRAINT "ContratProf_salarieId_fkey" FOREIGN KEY ("salarieId") REFERENCES "SalarieSante"("id") ON DELETE CASCADE ON UPDATE CASCADE;
