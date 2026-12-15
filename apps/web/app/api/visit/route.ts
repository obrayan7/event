import { NextResponse } from "next/server";
import { recordVisit } from "@rideau/db";
import { allow } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

const noContent = (status = 204) => new NextResponse(null, { status });

function clientIp(req: Request): string {
  const forwarded = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || req.headers.get("x-real-ip")?.trim() || "inconnue";
}

/**
 * Compte une page vue (mesure d'audience anonyme sans cookie, voir VisitTracker). Réponse toujours vide : le navigateur
 * n'a rien à lire, et une panne de la mesure ne doit jamais se voir côté visiteur.
 */
export async function POST(req: Request) {
  // Uniquement depuis une page de ce site (les navigateurs envoient ces en-têtes ; un autre site ne peut pas les falsifier)
  const site = req.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return noContent(403);
  const origin = req.headers.get("origin");
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  if (origin && host) {
    let originHost = "";
    try { originHost = new URL(origin).host; } catch { /* « null » ou valeur invalide : refusé ci-dessous */ }
    if (originHost !== host) return noContent(403);
  }

  const ip = clientIp(req);
  if (!allow(`visit:${ip}`, 120, 60_000)) return noContent(429);

  try {
    await recordVisit({
      ip,
      userAgent: req.headers.get("user-agent") ?? "",
      secret: process.env.CUSTOMER_SESSION_SECRET ?? "visites-dev-uniquement",
    });
  } catch (e) {
    console.error("[visites] enregistrement impossible", e);
  }
  return noContent();
}
