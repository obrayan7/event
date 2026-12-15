/**
 * Pré-enregistre les 6 lieux avec leur plan 2D, SANS toucher au reste de la base (aucune donnée de démonstration).
 * À lancer une fois sur une base existante : npm run db:seed:venues
 * (idempotent : peut être relancé sans risque ; le même bouton existe dans Admin → Lieux).
 */
import { PrismaClient } from "@prisma/client";
import { ensurePlanVenues } from "../src/venue-presets";

const prisma = new PrismaClient();

ensurePlanVenues(prisma)
  .then((n) => console.log(n === 0 ? "Les lieux pré-enregistrés existent déjà." : `${n} lieu(x) pré-enregistré(s) ou relié(s) à son plan.`))
  .finally(() => prisma.$disconnect());
