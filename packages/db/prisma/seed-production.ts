/**
 * Données de base pour la PRODUCTION : catégories d'événements et lieux pré-enregistrés avec leur plan (aucune donnée de démonstration).
 * L'administrateur se crée ensuite avec : npm run admin:create -- vous@exemple.com "mot-de-passe-long"
 */
import { PrismaClient } from "@prisma/client";
import { ensurePlanVenues } from "../src/venue-presets";

const prisma = new PrismaClient();

const categories = [
  ["Concerts", "concerts"],
  ["Théâtre", "theatre"],
  ["Humour", "humour"],
  ["Sport", "sport"],
  ["Festivals", "festivals"],
  ["Famille", "famille"],
];

async function main() {
  for (const [name, slug] of categories) {
    await prisma.category.upsert({ where: { slug }, update: {}, create: { name, slug } });
  }
  await ensurePlanVenues(prisma);
  console.log("Catégories de base et lieux pré-enregistrés créés. Créez maintenant votre administrateur : npm run admin:create -- email mot-de-passe");
}

main().finally(() => prisma.$disconnect());
