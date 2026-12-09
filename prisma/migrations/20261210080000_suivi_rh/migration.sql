-- CreateEnum
CREATE TYPE "TypeContratTravail" AS ENUM ('CDI', 'CDII', 'CDD', 'APPRENTISSAGE', 'AUTRE');

-- CreateEnum
CREATE TYPE "CategoriePreavis" AS ENUM ('EMPLOYE', 'PROFESSEUR', 'TAM', 'CADRE');

-- CreateEnum
CREATE TYPE "TypeAbsenceSalarie" AS ENUM ('MALADIE', 'ACCIDENT_TRAVAIL', 'MALADIE_PRO', 'MATERNITE', 'PATERNITE', 'CONGE_PARENTAL', 'EVENEMENT_FAMILIAL', 'AUTRE');

-- CreateEnum
CREATE TYPE "StatutAbsenceSalarie" AS ENUM ('A_VALIDER', 'VALIDEE');

-- CreateEnum
CREATE TYPE "MotifDepart" AS ENUM ('DEMISSION', 'RUPTURE_CONVENTIONNELLE', 'FIN_CDD', 'RETRAITE', 'LICENCIEMENT', 'FIN_PERIODE_ESSAI', 'AUTRE');

-- CreateEnum
CREATE TYPE "TypeEntretien" AS ENUM ('PARCOURS', 'BILAN');

-- AlterEnum
ALTER TYPE "TypeAbsenceProf" ADD VALUE 'CONGE';

-- AlterTable
ALTER TABLE "AbsenceProf" ADD COLUMN     "absenceSalarieId" TEXT;

-- AlterTable
ALTER TABLE "SalarieSante" ADD COLUMN     "casierVuLe" DATE,
ADD COLUMN     "categoriePreavis" "CategoriePreavis" NOT NULL DEFAULT 'PROFESSEUR',
ADD COLUMN     "dateNaissance" DATE,
ADD COLUMN     "finContrat" DATE,
ADD COLUMN     "finPeriodeEssai" DATE,
ADD COLUMN     "nationalite" TEXT,
ADD COLUMN     "qualification" TEXT,
ADD COLUMN     "sexe" TEXT,
ADD COLUMN     "tempsPartiel" BOOLEAN,
ADD COLUMN     "titreSejourFin" DATE,
ADD COLUMN     "titreSejourNumero" TEXT,
ADD COLUMN     "titreSejourType" TEXT,
ADD COLUMN     "typeContrat" "TypeContratTravail";

-- CreateTable
CREATE TABLE "AbsenceSalarie" (
    "id" TEXT NOT NULL,
    "salarieId" TEXT NOT NULL,
    "type" "TypeAbsenceSalarie" NOT NULL,
    "debut" DATE NOT NULL,
    "fin" DATE NOT NULL,
    "prolongation" BOOLEAN NOT NULL DEFAULT false,
    "statut" "StatutAbsenceSalarie" NOT NULL DEFAULT 'VALIDEE',
    "deposeParSalarie" BOOLEAN NOT NULL DEFAULT false,
    "commentaire" TEXT,
    "pdf" BYTEA,
    "nomFichier" TEXT,
    "driveFileId" TEXT,
    "driveUrl" TEXT,
    "cabinetPrevenuLe" TIMESTAMP(3),
    "creeLe" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "majLe" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AbsenceSalarie_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DepartSalarie" (
    "id" TEXT NOT NULL,
    "salarieId" TEXT NOT NULL,
    "motif" "MotifDepart" NOT NULL,
    "notifieLe" DATE NOT NULL,
    "dernierJour" DATE NOT NULL,
    "preavisMois" INTEGER,
    "preavisDispense" BOOLEAN NOT NULL DEFAULT false,
    "pdf" BYTEA,
    "nomFichier" TEXT,
    "driveFileId" TEXT,
    "driveUrl" TEXT,
    "etapesFaites" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "cabinetPrevenuLe" TIMESTAMP(3),
    "compteFermeLe" TIMESTAMP(3),
    "notes" TEXT,
    "creeLe" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "majLe" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DepartSalarie_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EntretienSalarie" (
    "id" TEXT NOT NULL,
    "salarieId" TEXT NOT NULL,
    "type" "TypeEntretien" NOT NULL,
    "date" DATE NOT NULL,
    "commentaire" TEXT,
    "pdf" BYTEA,
    "nomFichier" TEXT,
    "driveFileId" TEXT,
    "driveUrl" TEXT,
    "creeLe" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EntretienSalarie_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RappelRH" (
    "cle" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "rappelLe" DATE NOT NULL,

    CONSTRAINT "RappelRH_pkey" PRIMARY KEY ("cle")
);

-- CreateTable
CREATE TABLE "ParametresRH" (
    "id" TEXT NOT NULL DEFAULT 'singleton',
    "cabinetNom" TEXT,
    "cabinetEmail" TEXT,
    "majLe" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ParametresRH_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "AbsenceSalarie_salarieId_debut_idx" ON "AbsenceSalarie"("salarieId", "debut");

-- CreateIndex
CREATE INDEX "AbsenceSalarie_statut_idx" ON "AbsenceSalarie"("statut");

-- CreateIndex
CREATE UNIQUE INDEX "DepartSalarie_salarieId_key" ON "DepartSalarie"("salarieId");

-- CreateIndex
CREATE INDEX "EntretienSalarie_salarieId_date_idx" ON "EntretienSalarie"("salarieId", "date");

-- CreateIndex
CREATE INDEX "AbsenceProf_absenceSalarieId_idx" ON "AbsenceProf"("absenceSalarieId");

-- AddForeignKey
ALTER TABLE "AbsenceProf" ADD CONSTRAINT "AbsenceProf_absenceSalarieId_fkey" FOREIGN KEY ("absenceSalarieId") REFERENCES "AbsenceSalarie"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AbsenceSalarie" ADD CONSTRAINT "AbsenceSalarie_salarieId_fkey" FOREIGN KEY ("salarieId") REFERENCES "SalarieSante"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DepartSalarie" ADD CONSTRAINT "DepartSalarie_salarieId_fkey" FOREIGN KEY ("salarieId") REFERENCES "SalarieSante"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EntretienSalarie" ADD CONSTRAINT "EntretienSalarie_salarieId_fkey" FOREIGN KEY ("salarieId") REFERENCES "SalarieSante"("id") ON DELETE CASCADE ON UPDATE CASCADE;

