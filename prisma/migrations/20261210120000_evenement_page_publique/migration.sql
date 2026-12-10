-- AlterTable
ALTER TABLE "EvenementSaison" ADD COLUMN "textePublic" TEXT,
ADD COLUMN "pagePublique" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "AfficheEvenement" (
    "evenementId" TEXT NOT NULL,
    "contenu" BYTEA NOT NULL,
    "largeur" INTEGER NOT NULL,
    "hauteur" INTEGER NOT NULL,
    "majLe" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AfficheEvenement_pkey" PRIMARY KEY ("evenementId")
);

-- AddForeignKey
ALTER TABLE "AfficheEvenement" ADD CONSTRAINT "AfficheEvenement_evenementId_fkey" FOREIGN KEY ("evenementId") REFERENCES "EvenementSaison"("id") ON DELETE CASCADE ON UPDATE CASCADE;
