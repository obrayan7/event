"use client";

import { useCallback, useMemo, useState } from "react";
import { PlanCanvas, type PlanSeatItem, type ZoneLook } from "@rideau/db/src/plan/PlanCanvas";
import type { PlanZone } from "@rideau/db/src/plan/geometry";
import { getPlanLayout } from "@rideau/db/src/plan/layouts";

export type PlanPickSeat = {
  id: string; zone: string; row: string; number: number;
  categoryId: string; categoryName: string; priceCents: number;
  status: "available" | "taken" | "blocked";
};
export type PlanPickCategory = { id: string; name: string; priceCents: number; color: string };

const eur = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });
const price = (cents: number) => eur.format(cents / 100);
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n > 1 ? many : one}`;
const OFF = "#c9c3b4";

/**
 * Choix des places sur le plan de la salle : le client voit les zones (colorées par catégorie, avec leur prix), clique sur une
 * zone pour s'en approcher, puis choisit ses places une à une. Les places choisies, leur prix et le total sont listés à côté
 * (et envoyés au panier avec le même formulaire que le plan en grille).
 */
export function PlanPicker({
  planKey, seats, categories, maxSeats, action,
}: {
  planKey: string;
  seats: PlanPickSeat[];
  categories: PlanPickCategory[];
  maxSeats: number;
  action: (formData: FormData) => void | Promise<void>;
}) {
  const layout = getPlanLayout(planKey);
  const [focus, setFocus] = useState<string | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [limitHit, setLimitHit] = useState(false);

  const catById = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const byId = useMemo(() => new Map(seats.map((s) => [s.id, s])), [seats]);
  const zoneName = useMemo(() => new Map((layout?.zones ?? []).map((z) => [z.id, z.name])), [layout]);

  const items = useMemo<PlanSeatItem[]>(
    () =>
      seats.map((s) => {
        const state = s.status === "available" ? "free" : s.status === "taken" ? "taken" : "blocked";
        return {
          id: s.id, zone: s.zone, row: s.row, number: s.number, color: catById.get(s.categoryId)?.color ?? OFF, state,
          tip: `${zoneName.get(s.zone) ?? ""} · Rang ${s.row}, place ${s.number} · ${s.categoryName}, ${price(s.priceCents)} · ${state === "free" ? "disponible" : "indisponible"}`,
        };
      }),
    [seats, catById, zoneName],
  );

  // Par zone : places disponibles et catégories
  const zoneStats = useMemo(() => {
    const m = new Map<string, { onSale: number; free: number; cats: Map<string, number>; min: number }>();
    for (const s of seats) {
      if (s.status === "blocked") continue;
      const e = m.get(s.zone) ?? { onSale: 0, free: 0, cats: new Map(), min: Infinity };
      e.onSale += 1;
      if (s.status === "available") {
        e.free += 1;
        e.cats.set(s.categoryId, (e.cats.get(s.categoryId) ?? 0) + 1);
        e.min = Math.min(e.min, s.priceCents);
      }
      m.set(s.zone, e);
    }
    return m;
  }, [seats]);

  const zoneLook = useCallback(
    (z: PlanZone): ZoneLook => {
      const e = zoneStats.get(z.id);
      if (!e) return { fill: OFF, fillOpacity: 0.16, stroke: "#b5ae9c", sub: "Hors vente", tip: `${z.name} : hors vente` };
      if (e.free === 0) return { fill: OFF, fillOpacity: 0.3, stroke: "#a39d8c", sub: "Complet", tip: `${z.name} : complet` };
      // Catégorie la plus représentée parmi les places libres
      const top = [...e.cats.entries()].sort((a, b) => b[1] - a[1])[0][0];
      const c = catById.get(top);
      const sub = e.cats.size > 1 ? `dès ${price(e.min)}` : price(e.min);
      return {
        fill: c?.color ?? OFF, fillOpacity: 0.42, stroke: c?.color ?? OFF, sub, interactive: true,
        tip: `${z.name} · ${sub} · ${plural(e.free, "place disponible", "places disponibles")}. Cliquez pour choisir vos places.`,
      };
    },
    [zoneStats, catById],
  );

  const toggle = useCallback(
    (item: PlanSeatItem) => {
      setLimitHit(false);
      setSelected((cur) => {
        if (cur.includes(item.id)) return cur.filter((x) => x !== item.id);
        if (cur.length >= maxSeats) { setLimitHit(true); return cur; }
        return [...cur, item.id];
      });
    },
    [maxSeats],
  );
  const remove = (id: string) => { setLimitHit(false); setSelected((cur) => cur.filter((x) => x !== id)); };

  const selectedSet = useMemo<ReadonlySet<string>>(() => new Set(selected), [selected]);
  if (!layout) return null;

  const chosen = selected.map((id) => byId.get(id)).filter((s): s is PlanPickSeat => Boolean(s));
  const total = chosen.reduce((n, s) => n + s.priceCents, 0);
  const focusZone = focus ? layout.zones.find((z) => z.id === focus) ?? null : null;
  const focusStats = focusZone ? zoneStats.get(focusZone.id) : undefined;

  return (
    <form action={action} className="seatpicker">
      <ul className="legend" aria-label="Catégories de places">
        {categories.map((c) => (
          <li key={c.id}><span className="swatch" style={{ background: c.color }} aria-hidden="true" />{c.name} — <strong>{price(c.priceCents)}</strong></li>
        ))}
        <li><span className="swatch" style={{ background: OFF, opacity: 0.6 }} aria-hidden="true" />Hors vente / complet</li>
        <li><span className="swatch picked" aria-hidden="true" />Votre choix</li>
      </ul>

      <div className="plan-pick">
        <p className="hint" style={{ margin: "0 0 8px" }} aria-live="polite">
          {focusZone
            ? `${focusZone.name} : ${plural(focusStats?.free ?? 0, "place disponible", "places disponibles")}. Cliquez sur une place pour la choisir.`
            : "Cliquez sur une zone du plan pour voir ses places et choisir les vôtres."}
        </p>
        <PlanCanvas
          layout={layout}
          zoneLook={zoneLook}
          items={items}
          selected={selectedSet}
          focus={focus}
          onZoneClick={setFocus}
          onSeatClick={toggle}
          onBack={() => setFocus(null)}
          label="Plan de la salle : choisissez une zone puis vos places"
        />
      </div>

      <div className="picked-box" aria-live="polite">
        <h3>Vos places ({selected.length}/{maxSeats})</h3>
        {chosen.length === 0 ? <p className="hint">Choisissez une zone du plan, puis cliquez sur une place libre.</p> : (
          <ul className="picked-list">
            {chosen.map((s) => (
              <li key={s.id}>
                <span><strong>{zoneName.get(s.zone)}</strong> · rang {s.row}, place {s.number}<br /><small>{s.categoryName}</small></span>
                <span>{price(s.priceCents)} <button type="button" className="btn-ghost x" onClick={() => remove(s.id)} aria-label={`Retirer rang ${s.row}, place ${s.number}, ${zoneName.get(s.zone) ?? ""}`}>✕</button></span>
              </li>
            ))}
          </ul>
        )}
        {(limitHit || selected.length >= maxSeats) && <p className="hint">Maximum {maxSeats} places par commande.</p>}
        {chosen.map((s) => <input key={s.id} type="hidden" name="seat" value={s.id} />)}
        <div className="total"><span>Total</span><strong>{price(total)}</strong></div>
        <button type="submit" style={{ width: "100%" }} disabled={chosen.length === 0}>Ajouter {chosen.length > 0 ? `${plural(chosen.length, "place")} ` : ""}au panier</button>
        <p className="hint" style={{ margin: "10px 0 0" }}>Vos places sont réservées 15 minutes une fois ajoutées au panier.</p>
      </div>
    </form>
  );
}
