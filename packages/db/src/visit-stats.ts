/**
 * Mesure d'audience anonyme : fonctions pures (sans accès à la base), testables sans base de données.
 *
 * Principe : aucun cookie. Chaque visiteur est représenté, pour UNE journée, par une empreinte HMAC calculée
 * avec (adresse IP + navigateur) et une clé qui change chaque jour. L'IP n'est jamais enregistrée et l'empreinte
 * ne permet ni de retrouver la personne ni de la reconnaître le lendemain.
 */
import { createHmac } from "crypto";

/** Robots, aperçus de liens, outils de supervision et scripts : ils ne sont pas comptés comme visiteurs. */
const NOT_A_VISITOR = /bot|spider|crawl|slurp|facebookexternalhit|embedly|preview|monitor|uptime|lighthouse|headless|phantom|python|curl|wget|httpclient|axios|node-fetch|undici|go-http|java\/|okhttp|scrapy|pingdom|gtmetrix|vercel|netcraft|ahrefs|semrush/i;

export function isBot(userAgent: string | null | undefined): boolean {
  const ua = (userAgent ?? "").trim();
  return ua.length < 10 || NOT_A_VISITOR.test(ua);
}

/** Jour calendaire à Paris, « AAAA-MM-JJ » : les visiteurs sont comptés par journée française. */
export function parisDay(date: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
}

/** « AAAA-MM-JJ » → Date à minuit UTC (colonne `@db.Date`). */
export const dayToDate = (day: string) => new Date(`${day}T00:00:00.000Z`);

export function addDays(day: string, n: number): string {
  const d = dayToDate(day);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Empreinte anonyme d'un visiteur pour une journée donnée (32 caractères hexadécimaux). */
export function makeVisitorId(secret: string, day: string, ip: string, userAgent: string): string {
  const dailyKey = createHmac("sha256", secret).update(`visit-day:${day}`).digest();
  return createHmac("sha256", dailyKey).update(`${ip}|${userAgent}`).digest("hex").slice(0, 32);
}

export type VisitDay = { day: string; visitors: number; pageViews: number };

export type VisitStats = {
  /** Visiteurs distincts aujourd'hui (un visiteur n'est compté qu'une fois par jour). */
  today: number;
  yesterday: number;
  /** Somme des visiteurs de chaque jour : quelqu'un qui revient 3 jours différents compte 3 fois. */
  last7: number;
  last30: number;
  pageViews7: number;
  pageViews30: number;
  /** 14 derniers jours (du plus ancien au plus récent), jours sans visite inclus. */
  series: VisitDay[];
};

/** Agrège les lignes « un jour = X visiteurs » ; `rows` peut ne contenir que les jours où il y a eu des visites. */
export function summarizeVisits(rows: VisitDay[], today: string): VisitStats {
  const byDay = new Map(rows.map((r) => [r.day, r]));
  const get = (day: string) => byDay.get(day) ?? { day, visitors: 0, pageViews: 0 };
  const span = (n: number) => Array.from({ length: n }, (_, i) => get(addDays(today, -(n - 1 - i))));
  const sum = (list: VisitDay[], k: "visitors" | "pageViews") => list.reduce((s, r) => s + r[k], 0);
  const d7 = span(7);
  const d30 = span(30);
  return {
    today: get(today).visitors,
    yesterday: get(addDays(today, -1)).visitors,
    last7: sum(d7, "visitors"),
    last30: sum(d30, "visitors"),
    pageViews7: sum(d7, "pageViews"),
    pageViews30: sum(d30, "pageViews"),
    series: span(14),
  };
}
