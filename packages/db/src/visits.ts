import { Prisma } from "@prisma/client";
import { prisma } from "./client";
import { addDays, dayToDate, isBot, makeVisitorId, parisDay, summarizeVisits, type VisitStats } from "./visit-stats";

/**
 * Enregistre une page vue. Un visiteur = une ligne par jour ; ses pages suivantes incrémentent `pageViews`.
 * Retourne "ignored" pour les robots (jamais comptés).
 */
export async function recordVisit(o: { ip: string; userAgent: string; secret: string; now?: Date }): Promise<"counted" | "ignored"> {
  if (isBot(o.userAgent)) return "ignored";
  const day = dayToDate(parisDay(o.now));
  const visitorId = makeVisitorId(o.secret, parisDay(o.now), o.ip, o.userAgent);
  const where = { day_visitorId: { day, visitorId } };
  try {
    await prisma.siteVisit.upsert({ where, create: { day, visitorId }, update: { pageViews: { increment: 1 } } });
  } catch (e) {
    // Deux premières requêtes simultanées du même visiteur : la seconde retombe sur la ligne créée par la première.
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      await prisma.siteVisit.update({ where, data: { pageViews: { increment: 1 } } });
    } else {
      throw e;
    }
  }
  return "counted";
}

/** Statistiques de fréquentation pour le tableau de bord de l'admin. */
export async function getVisitStats(now: Date = new Date()): Promise<VisitStats> {
  const today = parisDay(now);
  const rows = await prisma.siteVisit.groupBy({
    by: ["day"],
    where: { day: { gte: dayToDate(addDays(today, -29)) } },
    _count: { _all: true },
    _sum: { pageViews: true },
  });
  return summarizeVisits(
    rows.map((r) => ({ day: r.day.toISOString().slice(0, 10), visitors: r._count._all, pageViews: r._sum.pageViews ?? 0 })),
    today,
  );
}

/** Supprime les visites de plus de ~13 mois (durée de conservation annoncée dans la politique de confidentialité). */
export async function purgeOldVisits(keepDays = 395, now: Date = new Date()): Promise<number> {
  const { count } = await prisma.siteVisit.deleteMany({ where: { day: { lt: dayToDate(addDays(parisDay(now), -keepDays)) } } });
  return count;
}
