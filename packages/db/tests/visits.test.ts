import { describe, expect, it } from "vitest";
import { addDays, isBot, makeVisitorId, parisDay, summarizeVisits } from "../src/visit-stats";

const CHROME = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36";
const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1";

describe("robots", () => {
  it("ignore les robots, les scripts et les UA vides", () => {
    for (const ua of ["Googlebot/2.1 (+http://www.google.com/bot.html)", "curl/8.4.0", "python-requests/2.31", "Mozilla/5.0 (compatible; bingbot/2.0)", "facebookexternalhit/1.1", "", "x"]) {
      expect(isBot(ua), ua).toBe(true);
    }
    expect(isBot(null)).toBe(true);
  });
  it("compte les vrais navigateurs", () => {
    expect(isBot(CHROME)).toBe(false);
    expect(isBot(IPHONE)).toBe(false);
  });
});

describe("jour de Paris", () => {
  it("bascule à minuit heure de Paris, pas à minuit UTC", () => {
    expect(parisDay(new Date("2026-12-13T22:59:00Z"))).toBe("2026-12-13"); // 23h59 à Paris (hiver, UTC+1)
    expect(parisDay(new Date("2026-12-13T23:00:00Z"))).toBe("2026-12-14"); // 00h00 à Paris
    expect(parisDay(new Date("2026-07-14T21:59:00Z"))).toBe("2026-07-14"); // 23h59 à Paris (été, UTC+2)
    expect(parisDay(new Date("2026-07-14T22:00:00Z"))).toBe("2026-07-15");
  });
  it("ajoute des jours à travers les fins de mois et d'année", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
    expect(addDays("2026-12-13", -29)).toBe("2026-11-14");
  });
});

describe("empreinte anonyme du visiteur", () => {
  const s = "secret-de-test-assez-long-0123456789";
  it("est stable dans la journée pour le même visiteur", () => {
    expect(makeVisitorId(s, "2026-12-13", "1.2.3.4", CHROME)).toBe(makeVisitorId(s, "2026-12-13", "1.2.3.4", CHROME));
  });
  it("distingue deux visiteurs (IP ou navigateur différents)", () => {
    const a = makeVisitorId(s, "2026-12-13", "1.2.3.4", CHROME);
    expect(makeVisitorId(s, "2026-12-13", "1.2.3.5", CHROME)).not.toBe(a);
    expect(makeVisitorId(s, "2026-12-13", "1.2.3.4", IPHONE)).not.toBe(a);
  });
  it("change chaque jour : on ne peut pas suivre quelqu'un d'un jour à l'autre", () => {
    expect(makeVisitorId(s, "2026-12-14", "1.2.3.4", CHROME)).not.toBe(makeVisitorId(s, "2026-12-13", "1.2.3.4", CHROME));
  });
  it("ne contient ni l'IP ni le navigateur", () => {
    const id = makeVisitorId(s, "2026-12-13", "1.2.3.4", CHROME);
    expect(id).toMatch(/^[0-9a-f]{32}$/);
    expect(id).not.toContain("1.2.3.4");
  });
});

describe("statistiques", () => {
  const today = "2026-12-13";
  const rows = [
    { day: "2026-12-13", visitors: 5, pageViews: 12 },
    { day: "2026-12-12", visitors: 3, pageViews: 4 },
    { day: "2026-12-07", visitors: 2, pageViews: 2 }, // 6 jours avant : dans les 7 derniers jours
    { day: "2026-12-06", visitors: 10, pageViews: 20 }, // 7 jours avant : hors des 7 derniers jours, dans les 30
    { day: "2026-11-14", visitors: 4, pageViews: 5 }, // 29 jours avant : dernier jour des 30
    { day: "2026-11-13", visitors: 99, pageViews: 99 }, // 30 jours avant : hors fenêtre
  ];
  const st = summarizeVisits(rows, today);
  it("calcule aujourd'hui, hier, 7 jours et 30 jours", () => {
    expect(st.today).toBe(5);
    expect(st.yesterday).toBe(3);
    expect(st.last7).toBe(5 + 3 + 2);
    expect(st.last30).toBe(5 + 3 + 2 + 10 + 4);
    expect(st.pageViews7).toBe(12 + 4 + 2);
    expect(st.pageViews30).toBe(12 + 4 + 2 + 20 + 5);
  });
  it("fournit 14 jours consécutifs, jours sans visite à zéro, du plus ancien au plus récent", () => {
    expect(st.series).toHaveLength(14);
    expect(st.series[0].day).toBe("2026-11-30");
    expect(st.series[13]).toEqual({ day: "2026-12-13", visitors: 5, pageViews: 12 });
    expect(st.series.find((d) => d.day === "2026-12-10")).toEqual({ day: "2026-12-10", visitors: 0, pageViews: 0 });
  });
  it("fonctionne sans aucune visite", () => {
    const empty = summarizeVisits([], today);
    expect(empty.today).toBe(0);
    expect(empty.last30).toBe(0);
    expect(empty.series.every((d) => d.visitors === 0)).toBe(true);
  });
});
