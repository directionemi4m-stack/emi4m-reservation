ALTER TABLE "BulletinPaie" ADD COLUMN "matricule" TEXT;

CREATE INDEX "BulletinPaie_nom_prenom_idx" ON "BulletinPaie"("nom", "prenom");
