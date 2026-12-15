-- Volet 2 : compter les personnes à couvrir et les certificats de scolarité attendus, pour
-- que le dossier ne soit pas déclaré complet avec une seule pièce pour plusieurs personnes.
ALTER TABLE "Volet2Mutuelle" ADD COLUMN "nbACouvrir" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Volet2Mutuelle" ADD COLUMN "nbCertificats" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Volet2Mutuelle" ADD COLUMN "piecesVerifiees" BOOLEAN NOT NULL DEFAULT false;
