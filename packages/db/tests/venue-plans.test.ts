import { describe, expect, it } from "vitest";
import { getPlanLayout } from "../src/plan/layouts";
import { PLAN_LEGEND, VENUE_PLANS, VENUE_PLAN_KEYS, VENUE_TODO, venueNeedsDetails, venuePlanByKey } from "../src/venue-plans";

describe("plans des lieux pré-enregistrés", () => {
  it("contient les 6 lieux du client, avec des clés et des noms uniques", () => {
    expect(VENUE_PLANS.map((p) => p.name)).toEqual([
      "Le Zénith",
      "Co'Met - Arena d'Orléans",
      "Le Théâtre à l'Italienne",
      "Festival en plein air",
      "Paris La Défense Arena - Nanterre",
      "Le Stade de France - Saint-Denis",
    ]);
    expect(new Set(VENUE_PLAN_KEYS).size).toBe(6);
    expect(new Set(VENUE_PLANS.map((p) => p.name)).size).toBe(6);
  });

  it("a un plan de salle interactif pour chaque lieu pré-enregistré", () => {
    for (const p of VENUE_PLANS) {
      const layout = getPlanLayout(p.key);
      expect(layout, p.key).not.toBeNull();
      expect(layout!.key).toBe(p.key);
    }
  });

  it("retrouve un plan par sa clé, et rien pour une clé vide ou inconnue", () => {
    expect(venuePlanByKey("stade-de-france")?.name).toBe("Le Stade de France - Saint-Denis");
    expect(venuePlanByKey("zenith")?.key).toBe("zenith");
    expect(venuePlanByKey("")).toBeNull();
    expect(venuePlanByKey(null)).toBeNull();
    expect(venuePlanByKey("inconnu")).toBeNull();
  });

  it("signale les lieux dont l'adresse ou la ville est encore à compléter", () => {
    expect(venueNeedsDetails({ address: VENUE_TODO, city: "Orléans" })).toBe(true);
    expect(venueNeedsDetails({ address: "1 rue X", city: ` ${VENUE_TODO} ` })).toBe(true);
    expect(venueNeedsDetails({ address: "1 rue X", city: "Lyon" })).toBe(false);
  });

  it("fournit une légende lisible", () => {
    expect(PLAN_LEGEND.length).toBeGreaterThanOrEqual(8);
    for (const l of PLAN_LEGEND) expect(l.color).toMatch(/^#[0-9a-f]{6}$/);
  });
});
