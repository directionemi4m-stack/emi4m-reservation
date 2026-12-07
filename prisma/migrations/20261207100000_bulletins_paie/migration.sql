-- CreateTable
CREATE TABLE "BulletinPaie" (
    "id" TEXT NOT NULL,
    "salarieId" TEXT,
    "nom" TEXT,
    "prenom" TEXT,
    "mois" DATE,
    "contenu" BYTEA NOT NULL,
    "nomFichier" TEXT NOT NULL,
    "pages" INTEGER NOT NULL DEFAULT 1,
    "empreinte" TEXT NOT NULL,
    "source" TEXT,
    "driveFileId" TEXT,
    "driveUrl" TEXT,
    "envoyeLe" TIMESTAMP(3),
    "envoyeA" TEXT,
    "creeLe" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BulletinPaie_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "BulletinPaie_empreinte_key" ON "BulletinPaie"("empreinte");

-- CreateIndex
CREATE INDEX "BulletinPaie_mois_idx" ON "BulletinPaie"("mois");

-- CreateIndex
CREATE INDEX "BulletinPaie_salarieId_mois_idx" ON "BulletinPaie"("salarieId", "mois");

-- AddForeignKey
ALTER TABLE "BulletinPaie" ADD CONSTRAINT "BulletinPaie_salarieId_fkey" FOREIGN KEY ("salarieId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

