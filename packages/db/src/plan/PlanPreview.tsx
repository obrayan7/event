"use client";

/**
 * Aperçu du plan d'un lieu (zones colorées par type + légende), sans interaction ni prix :
 * affiché dans le formulaire d'événement dès que l'admin choisit le lieu, et dans Admin → Lieux.
 */
import { useCallback, useMemo } from "react";
import { PlanCanvas, type ZoneLook } from "./PlanCanvas";
import { ZONE_KINDS, planSeatCount, type PlanZone } from "./geometry";
import { getPlanLayout } from "./layouts";

const swatch = { display: "inline-block", width: 12, height: 12, borderRadius: 3, flex: "none" } as const;

export function PlanPreview({ planKey, caption, venueName }: { planKey: string; caption?: string; venueName?: string }) {
  const layout = getPlanLayout(planKey);
  const zoneLook = useCallback((z: PlanZone): ZoneLook => {
    const c = ZONE_KINDS[z.kind].color;
    return { fill: c, fillOpacity: 0.55, stroke: c, label: z.short };
  }, []);
  const kinds = useMemo(() => {
    if (!layout) return [];
    const used = new Set(layout.zones.map((z) => z.kind));
    return (Object.keys(ZONE_KINDS) as (keyof typeof ZONE_KINDS)[]).filter((k) => used.has(k));
  }, [layout]);

  if (!layout) return null;
  return (
    <figure style={{ margin: 0 }}>
      <PlanCanvas layout={layout} zoneLook={zoneLook} showDots={false} label={`Plan de salle${venueName ? ` : ${venueName}` : ""}`} maxHeight="60vh" />
      <figcaption style={{ marginTop: 8, fontSize: 13, opacity: 0.85 }}>
        {caption ? <p style={{ margin: "0 0 6px" }}>{caption}</p> : null}
        <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexWrap: "wrap", gap: "6px 16px" }}>
          {kinds.map((k) => (
            <li key={k} style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <span style={{ ...swatch, background: ZONE_KINDS[k].color }} />
              {ZONE_KINDS[k].label}
              {ZONE_KINDS[k].hint ? <span style={{ opacity: 0.7 }}> ({ZONE_KINDS[k].hint})</span> : null}
            </li>
          ))}
        </ul>
        <p style={{ margin: "6px 0 0", opacity: 0.8 }}>
          {layout.zones.length} zones, {planSeatCount(layout)} places au maximum. Les catégories et les prix se choisissent ensuite, zone par zone, dans la fiche de l’événement.
        </p>
      </figcaption>
    </figure>
  );
}
