import { describe, expect, it } from "vitest";
import { planSeatCount, planSeatLabel, SEAT_R, ZONE_KINDS } from "../src/plan/geometry";
import { getPlanLayout, PLAN_LAYOUT_KEYS } from "../src/plan/layouts";

/** Plafond d'un événement (voir MAX_SEATS_PER_EVENT dans l'admin). */
const MAX_SEATS_PER_EVENT = 3000;

describe("plans de salle interactifs", () => {
  it("connaît les 6 plans et rien d'autre", () => {
    expect([...PLAN_LAYOUT_KEYS].sort()).toEqual(["comet", "defense-arena", "festival", "italienne", "stade-de-france", "zenith"]);
    expect(getPlanLayout("inconnu")).toBeNull();
    expect(getPlanLayout("")).toBeNull();
    expect(getPlanLayout(null)).toBeNull();
    expect(getPlanLayout("zenith")).toBe(getPlanLayout("zenith"));
  });

  for (const key of PLAN_LAYOUT_KEYS) {
    describe(key, () => {
      const layout = getPlanLayout(key)!;

      it("a des zones aux identifiants et codes uniques", () => {
        expect(layout.zones.length).toBeGreaterThanOrEqual(5);
        expect(new Set(layout.zones.map((z) => z.id)).size).toBe(layout.zones.length);
        expect(new Set(layout.zones.map((z) => z.code)).size).toBe(layout.zones.length);
        for (const z of layout.zones) {
          expect(z.id).toMatch(/^[a-z0-9-]+$/);
          expect(z.code).toMatch(/^[A-Z0-9]{1,4}$/);
          expect(ZONE_KINDS[z.kind], z.id).toBeDefined();
          expect(z.path.length).toBeGreaterThan(10);
        }
      });

      it("a des libellés de places uniques sur tout le plan (contrainte unique de la base)", () => {
        const labels = layout.zones.flatMap((z) => z.seats.map((s) => planSeatLabel(z, s)));
        expect(new Set(labels).size).toBe(labels.length);
        for (const l of labels) expect(l.length).toBeLessThanOrEqual(20);
      });

      it("a des places (rang, numéro) uniques et continues dans chaque zone", () => {
        for (const z of layout.zones) {
          expect(z.seats.length, z.id).toBeGreaterThan(0);
          const byRow = new Map<string, number[]>();
          for (const s of z.seats) byRow.set(s.row, [...(byRow.get(s.row) ?? []), s.number]);
          for (const [row, nums] of byRow) {
            expect([...nums].sort((a, b) => a - b), `${z.id} rang ${row}`).toEqual(nums.map((_, i) => i + 1));
          }
        }
      });

      it(`tient dans la limite de ${MAX_SEATS_PER_EVENT} places par événement`, () => {
        expect(planSeatCount(layout)).toBeLessThanOrEqual(MAX_SEATS_PER_EVENT);
        expect(planSeatCount(layout)).toBeGreaterThan(500);
      });

      it("place toutes les places dans le cadre du plan et dans le cadre de leur zone", () => {
        for (const z of layout.zones) {
          for (const s of z.seats) {
            expect(s.x, `${z.id} ${s.row}${s.number}`).toBeGreaterThan(SEAT_R);
            expect(s.y).toBeGreaterThan(SEAT_R);
            expect(s.x).toBeLessThan(layout.width - SEAT_R);
            expect(s.y).toBeLessThan(layout.height - SEAT_R);
            expect(s.x).toBeGreaterThanOrEqual(z.bbox.x - 1);
            expect(s.x).toBeLessThanOrEqual(z.bbox.x + z.bbox.w + 1);
            expect(s.y).toBeGreaterThanOrEqual(z.bbox.y - 1);
            expect(s.y).toBeLessThanOrEqual(z.bbox.y + z.bbox.h + 1);
          }
        }
      });

      it("ne superpose jamais deux places (cliquables sans ambiguïté)", () => {
        const all = layout.zones.flatMap((z) => z.seats.map((s) => ({ z: z.id, ...s })));
        const cell = 12;
        const grid = new Map<string, typeof all>();
        for (const p of all) {
          const k = `${Math.floor(p.x / cell)}:${Math.floor(p.y / cell)}`;
          grid.set(k, [...(grid.get(k) ?? []), p]);
        }
        let closest = Infinity;
        for (const p of all) {
          const cx = Math.floor(p.x / cell), cy = Math.floor(p.y / cell);
          for (let dx = -1; dx <= 1; dx++)
            for (let dy = -1; dy <= 1; dy++)
              for (const q of grid.get(`${cx + dx}:${cy + dy}`) ?? []) {
                if (q === p) continue;
                closest = Math.min(closest, Math.hypot(p.x - q.x, p.y - q.y));
              }
        }
        // Deux disques de rayon SEAT_R ne se touchent pas si leurs centres sont à plus de 2 × SEAT_R
        expect(closest).toBeGreaterThan(2 * SEAT_R);
      });

      it("a un décor dont les rectangles sont dans le cadre", () => {
        for (const d of layout.decor) {
          if (d.t === "rect") {
            expect(d.x).toBeGreaterThanOrEqual(0);
            expect(d.y).toBeGreaterThanOrEqual(0);
            expect(d.x + d.w).toBeLessThanOrEqual(layout.width);
            expect(d.y + d.h).toBeLessThanOrEqual(layout.height);
          }
        }
      });
    });
  }
});
