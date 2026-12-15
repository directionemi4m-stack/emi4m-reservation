-- Un volet 2 peut ne porter qu'une option facultative, sans personne à couvrir : dans ce cas
-- ni attestation de droits des ayants droit, ni certificat de scolarité.
ALTER TABLE "Volet2Mutuelle" ADD COLUMN "ayantsDroit" BOOLEAN NOT NULL DEFAULT true;
