-- CreateTable
CREATE TABLE "EnvoiMorceau" (
    "id" TEXT NOT NULL,
    "envoiId" TEXT NOT NULL,
    "rang" INTEGER NOT NULL,
    "utilisateurId" TEXT NOT NULL,
    "nom" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "taille" INTEGER NOT NULL,
    "contenu" BYTEA NOT NULL,
    "creeLe" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EnvoiMorceau_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "EnvoiMorceau_creeLe_idx" ON "EnvoiMorceau"("creeLe");

-- CreateIndex
CREATE UNIQUE INDEX "EnvoiMorceau_envoiId_rang_key" ON "EnvoiMorceau"("envoiId", "rang");

