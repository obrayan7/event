import { NextResponse } from "next/server";
import { expireOrders, purgeOldVisits } from "@rideau/db";

export const dynamic = "force-dynamic";

/** Tâche planifiée (toutes les 5 min) : Authorization: Bearer <CRON_SECRET>. Vercel Cron l'ajoute automatiquement. */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
  }
  const expired = await expireOrders();
  // Mesure d'audience : on ne garde que ~13 mois d'historique (durée annoncée dans la politique de confidentialité)
  const visitsPurged = await purgeOldVisits().catch((e) => { console.error("[visites] purge impossible", e); return 0; });
  return NextResponse.json({ expired, visitsPurged });
}
