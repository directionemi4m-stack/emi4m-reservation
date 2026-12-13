-- Le tableau Google Sheets de l'inventaire, tenu à jour par l'appli (ligne unique).
CREATE TABLE "TableauInventaire" (
    "id" TEXT NOT NULL DEFAULT 'singleton',
    "fichierId" TEXT,
    "url" TEXT,
    "majLe" TIMESTAMP(3),
    "echecLe" TIMESTAMP(3),

    CONSTRAINT "TableauInventaire_pkey" PRIMARY KEY ("id")
);
