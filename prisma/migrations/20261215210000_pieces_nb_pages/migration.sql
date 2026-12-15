-- Nombre de pages d'une pièce : permet de proposer le découpage d'un fichier qui réunit
-- les attestations de plusieurs personnes, sans charger le PDF à chaque affichage.
ALTER TABLE "PieceMutuelle" ADD COLUMN "pages" INTEGER NOT NULL DEFAULT 1;
