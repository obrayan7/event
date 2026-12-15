import type { PrismaClient } from "@prisma/client";
import { VENUE_PLANS } from "./venue-plans";

/**
 * Pré-enregistre les lieux ayant un plan (nom, ville, adresse connus) : idempotent, on peut le relancer sans risque.
 * - un lieu déjà relié au plan (planKey) n'est pas touché (l'admin a pu modifier son nom ou son adresse) ;
 * - un lieu existant du même nom, sans plan, reçoit simplement le plan (pas de doublon) ;
 * - sinon le lieu est créé.
 * Retourne le nombre de lieux créés ou reliés.
 */
export async function ensurePlanVenues(db: Pick<PrismaClient, "venue">): Promise<number> {
  let changed = 0;
  for (const plan of VENUE_PLANS) {
    if (await db.venue.findFirst({ where: { planKey: plan.key }, select: { id: true } })) continue;
    const sameName = await db.venue.findFirst({ where: { planKey: null, name: { equals: plan.name, mode: "insensitive" } }, select: { id: true } });
    if (sameName) {
      await db.venue.update({ where: { id: sameName.id }, data: { planKey: plan.key } });
    } else {
      await db.venue.create({ data: { name: plan.name, address: plan.address, city: plan.city, country: plan.country, planKey: plan.key } });
    }
    changed++;
  }
  return changed;
}
