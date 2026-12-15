"use client";

import { useCallback, useMemo, useState } from "react";
import { PlanCanvas, type PlanSeatItem, type ZoneLook } from "@rideau/db/src/plan/PlanCanvas";
import { ZONE_KINDS, type PlanZone, type ZoneKind } from "@rideau/db/src/plan/geometry";
import { getPlanLayout } from "@rideau/db/src/plan/layouts";

export type PlanEditorSeat = { id: string; zone: string; row: string; number: number; categoryId: string; status: "available" | "taken" | "blocked" };
export type PlanEditorCategory = { id: string; name: string; priceCents: number; color: string };

const eur = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });
const price = (c: number) => eur.format(c / 100);
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n > 1 ? many : one}`;

const NEUTRAL = "#c9c3b4";

/**
 * Éditeur du plan de salle du lieu : l'admin clique sur les zones du plan (Carré Or, Fosse, tribunes…), choisit une catégorie
 * (ou en crée une avec son prix) et met les zones en vente. Il peut ensuite zoomer sur une zone pour modifier des places
 * une par une (changer de catégorie, bloquer, supprimer).
 */
export function PlanEditor({
  planKey, seats, categories, applyAction, bulkAction,
}: {
  planKey: string;
  seats: PlanEditorSeat[];
  categories: PlanEditorCategory[];
  applyAction: (formData: FormData) => void | Promise<void>;
  bulkAction: (formData: FormData) => void | Promise<void>;
}) {
  const layout = getPlanLayout(planKey);
  const [zonesSel, setZonesSel] = useState<ReadonlySet<string>>(new Set());
  const [focus, setFocus] = useState<string | null>(null);
  const [seatsSel, setSeatsSel] = useState<ReadonlySet<string>>(new Set());
  const [cat, setCat] = useState<string>(categories[0]?.id ?? "new");
  const [seatCat, setSeatCat] = useState<string>(categories[0]?.id ?? "");

  const catById = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  // Résumé par zone : places en vente, vendues, catégories
  const summary = useMemo(() => {
    const m = new Map<string, { total: number; sold: number; blocked: number; cats: Map<string, number> }>();
    for (const s of seats) {
      const e = m.get(s.zone) ?? { total: 0, sold: 0, blocked: 0, cats: new Map() };
      e.total += 1;
      if (s.status === "taken") e.sold += 1;
      if (s.status === "blocked") e.blocked += 1;
      e.cats.set(s.categoryId, (e.cats.get(s.categoryId) ?? 0) + 1);
      m.set(s.zone, e);
    }
    return m;
  }, [seats]);

  const items = useMemo<PlanSeatItem[]>(
    () =>
      seats.map((s) => {
        const c = catById.get(s.categoryId);
        const state = s.status === "available" ? "free" : s.status;
        const label = s.status === "taken" ? "vendue ou réservée" : s.status === "blocked" ? "bloquée" : "libre";
        return {
          id: s.id, zone: s.zone, row: s.row, number: s.number, color: c?.color ?? NEUTRAL, state, selectable: s.status !== "taken",
          tip: `Rang ${s.row}, place ${s.number} · ${c ? `${c.name}, ${price(c.priceCents)}` : "sans catégorie"} · ${label}`,
        };
      }),
    [seats, catById],
  );

  const zoneInfo = useCallback(
    (z: PlanZone) => {
      const e = summary.get(z.id);
      if (!e) return { text: "Hors vente", color: null as string | null };
      if (e.cats.size === 1) {
        const c = catById.get([...e.cats.keys()][0]);
        return { text: c ? `${c.name} · ${price(c.priceCents)}` : "En vente", color: c?.color ?? NEUTRAL };
      }
      return { text: `${e.cats.size} catégories`, color: NEUTRAL };
    },
    [summary, catById],
  );

  const zoneLook = useCallback(
    (z: PlanZone): ZoneLook => {
      const info = zoneInfo(z);
      const on = zonesSel.has(z.id);
      return {
        fill: info.color ?? NEUTRAL,
        fillOpacity: info.color ? 0.4 : 0.18,
        stroke: info.color ?? "#aaa392",
        dots: "#a39d8c",
        sub: info.text,
        interactive: true,
        selected: on,
        tip: `${z.name} · ${info.text}${on ? " · sélectionnée" : ""}`,
      };
    },
    [zoneInfo, zonesSel],
  );

  const toggleZone = useCallback((id: string) => setZonesSel((cur) => { const n = new Set(cur); n.has(id) ? n.delete(id) : n.add(id); return n; }), []);
  const toggleSeat = useCallback((s: PlanSeatItem) => setSeatsSel((cur) => { const n = new Set(cur); n.has(s.id) ? n.delete(s.id) : n.add(s.id); return n; }), []);

  if (!layout) return <p className="alert">Le plan de ce lieu est introuvable.</p>;

  const zoneList = [...zonesSel].map((id) => layout.zones.find((z) => z.id === id)).filter((z): z is PlanZone => !!z);
  const kindsPresent = (Object.keys(ZONE_KINDS) as ZoneKind[]).filter((k) => layout.zones.some((z) => z.kind === k));
  const focusZone = focus ? layout.zones.find((z) => z.id === focus) ?? null : null;
  const placesToSell = zoneList.reduce((n, z) => n + z.seats.length, 0);
  const zoneSeatIds = focusZone ? items.filter((i) => i.zone === focusZone.id && i.selectable).map((i) => i.id) : [];

  return (
    <div className="pe">
      <ul className="sm-legend" aria-label="Catégories du plan">
        {categories.map((c) => (
          <li key={c.id}><span className="sm-swatch" style={{ background: c.color }} aria-hidden="true" />{c.name} — {price(c.priceCents)}</li>
        ))}
        <li><span className="sm-swatch" style={{ background: NEUTRAL, opacity: 0.5 }} aria-hidden="true" /> Hors vente</li>
        <li><span className="sm-swatch taken" aria-hidden="true" /> Vendue / réservée</li>
      </ul>

      <PlanCanvas
        layout={layout}
        zoneLook={zoneLook}
        items={items}
        selected={focusZone ? seatsSel : undefined}
        focus={focus}
        onZoneClick={toggleZone}
        onSeatClick={toggleSeat}
        onBack={() => { setFocus(null); setSeatsSel(new Set()); }}
        label="Plan de salle du lieu : cliquez sur une zone pour la sélectionner"
      />

      {!focusZone && (
        <>
          <div className="sm-toolbar" style={{ marginTop: 12 }}>
            <strong>{plural(zoneList.length, "zone sélectionnée", "zones sélectionnées")}</strong>
            <button type="button" className="btn-ghost btn-sm" onClick={() => setZonesSel(new Set(layout.zones.map((z) => z.id)))}>Tout sélectionner</button>
            <button type="button" className="btn-ghost btn-sm" onClick={() => setZonesSel(new Set())} disabled={zonesSel.size === 0}>Effacer</button>
            {zoneList.length === 1 && (
              <button type="button" className="btn-ghost btn-sm" onClick={() => { setSeatsSel(new Set()); setFocus(zoneList[0].id); }} disabled={!summary.has(zoneList[0].id)} title={summary.has(zoneList[0].id) ? undefined : "Mettez d'abord cette zone en vente"}>
                Voir et modifier les places de cette zone
              </button>
            )}
          </div>
          <p className="hint" style={{ margin: "0 0 8px" }}>
            Cliquez sur les zones du plan (ou cochez-les dans la liste) : plusieurs zones peuvent recevoir la même catégorie. Raccourcis :{" "}
            {kindsPresent.map((k) => (
              <button key={k} type="button" className="btn-ghost btn-sm" style={{ marginRight: 6 }} onClick={() => setZonesSel(new Set(layout.zones.filter((z) => z.kind === k).map((z) => z.id)))}>
                {ZONE_KINDS[k].label}
              </button>
            ))}
          </p>

          <form action={applyAction} className="sm-actions card" style={{ marginTop: 8 }}>
            {zoneList.map((z) => <input key={z.id} type="hidden" name="zone" value={z.id} />)}
            <div className="sm-apply">
              <label>Catégorie à appliquer aux zones sélectionnées
                <select name="ticketTypeId" value={cat} onChange={(e) => setCat(e.target.value)}>
                  {categories.map((c) => <option key={c.id} value={c.id}>{c.name} — {price(c.priceCents)}</option>)}
                  <option value="new">➕ Nouvelle catégorie (nom + prix)…</option>
                </select>
              </label>
              {cat === "new" && (
                <>
                  <label>Nom de la catégorie
                    <input name="newName" placeholder="Carré Or, Catégorie 1, VIP…" required maxLength={80} />
                  </label>
                  <label>Prix TTC (€)
                    <input name="newPrice" inputMode="decimal" placeholder="45,00" required />
                  </label>
                </>
              )}
            </div>
            <div className="sm-more">
              <button type="submit" name="intent" value="apply" disabled={zoneList.length === 0}>
                Mettre en vente{zoneList.length > 0 ? ` (${plural(placesToSell, "place")})` : ""}
              </button>
              <button
                type="submit" name="intent" value="remove" className="btn-danger" disabled={zoneList.length === 0}
                onClick={(e) => { if (!window.confirm(`Retirer ${plural(zoneList.length, "zone")} de la vente ? Leurs places seront supprimées du plan (impossible si des places sont vendues ou réservées).`)) e.preventDefault(); }}
              >Retirer de la vente</button>
            </div>
            <p className="hint" style={{ margin: 0 }}>
              Les places de chaque zone sont créées automatiquement (rangs et numéros du plan). Une zone déjà en vente change simplement de catégorie, sauf ses places vendues ou réservées.
            </p>
          </form>

          <details style={{ marginTop: 14 }}>
            <summary>Liste des zones ({layout.zones.length})</summary>
            <table className="pe-table" style={{ width: "100%", marginTop: 8 }}>
              <thead>
                <tr><th scope="col"><span className="sr-only">Choisir</span></th><th scope="col">Zone</th><th scope="col">Catégorie</th><th scope="col">Places</th></tr>
              </thead>
              <tbody>
                {layout.zones.map((z) => {
                  const info = zoneInfo(z);
                  const e = summary.get(z.id);
                  return (
                    <tr key={z.id}>
                      <td><input type="checkbox" checked={zonesSel.has(z.id)} onChange={() => toggleZone(z.id)} aria-label={`Sélectionner ${z.name}`} /></td>
                      <td>{z.name}</td>
                      <td>{info.color && <span className="sm-swatch" style={{ background: info.color }} aria-hidden="true" />}{info.text}</td>
                      <td>{e ? `${e.total} / ${z.seats.length}${e.sold ? ` (${e.sold} vendues)` : ""}` : `0 / ${z.seats.length}`}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </details>
        </>
      )}

      {focusZone && (
        <form action={bulkAction} className="sm-form">
          <div className="sm-toolbar" style={{ marginTop: 12 }}>
            <strong>{focusZone.name} : {plural(seatsSel.size, "place sélectionnée", "places sélectionnées")}</strong>
            <button type="button" className="btn-ghost btn-sm" onClick={() => setSeatsSel(new Set(zoneSeatIds))}>Tout sélectionner</button>
            <button type="button" className="btn-ghost btn-sm" onClick={() => setSeatsSel(new Set())} disabled={seatsSel.size === 0}>Effacer</button>
          </div>
          <p className="hint" style={{ margin: "0 0 8px" }}>Cliquez sur les places à modifier (glissez pour déplacer le plan, boutons + / − pour zoomer).</p>
          {[...seatsSel].map((id) => <input key={id} type="hidden" name="seat" value={id} />)}
          <div className="sm-actions card">
            <div className="sm-apply">
              <label>Catégorie (et donc prix) des places cochées
                <select name="ticketTypeId" value={seatCat} onChange={(e) => setSeatCat(e.target.value)}>
                  <option value="" disabled>Choisir une catégorie…</option>
                  {categories.map((c) => <option key={c.id} value={c.id}>{c.name} — {price(c.priceCents)}</option>)}
                </select>
              </label>
              <button type="submit" name="intent" value="category" disabled={seatsSel.size === 0 || !seatCat}>Changer la catégorie</button>
            </div>
            <div className="sm-more">
              <button type="submit" name="intent" value="block" className="btn-ghost" disabled={seatsSel.size === 0}>Bloquer (retirer de la vente)</button>
              <button type="submit" name="intent" value="unblock" className="btn-ghost" disabled={seatsSel.size === 0}>Débloquer</button>
              <button
                type="submit" name="intent" value="delete" className="btn-danger" disabled={seatsSel.size === 0}
                onClick={(e) => { if (!window.confirm(`Supprimer définitivement ${plural(seatsSel.size, "place")} du plan ?`)) e.preventDefault(); }}
              >Supprimer</button>
            </div>
          </div>
        </form>
      )}
    </div>
  );
}
