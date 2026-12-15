"use client";

import Link from "next/link";
import { useState } from "react";
import type { VenuePlan } from "@rideau/db";
import { PlanPreview } from "@rideau/db/src/plan/PlanPreview";

export type VenueOption = { id: string; name: string; city: string; plan: VenuePlan | null };

/**
 * Choix du lieu d'un événement et du mode de placement. Dès qu'un lieu est sélectionné, son plan de salle s'affiche juste
 * en dessous ; pour un nouvel événement, un lieu avec plan propose directement les places numérotées.
 * À placer dans une grille à 2 colonnes (`.grid2`) : le plan et le mode de placement occupent toute la largeur.
 */
export function VenueField({
  venues, defaultVenueId, defaultSeatingMode, isNew,
}: { venues: VenueOption[]; defaultVenueId?: string; defaultSeatingMode?: string; isNew: boolean }) {
  const [venueId, setVenueId] = useState(defaultVenueId ?? "");
  const [mode, setMode] = useState(defaultSeatingMode ?? "GENERAL");
  const venue = venues.find((v) => v.id === venueId);

  return (
    <>
      <label>Lieu
        <select
          name="venueId"
          value={venueId}
          onChange={(e) => {
            setVenueId(e.target.value);
            // Nouvel événement : un lieu avec plan interactif propose les places numérotées (modifiable)
            if (isNew && venues.find((v) => v.id === e.target.value)?.plan) setMode("ASSIGNED");
          }}
          required
        >
          <option value="">Choisir…</option>
          {venues.map((v) => <option key={v.id} value={v.id}>{v.name}{v.plan ? " · plan disponible" : ""}</option>)}
        </select>
      </label>
      <div className="venue-plan-slot" style={{ gridColumn: "1 / -1" }} aria-live="polite">
        {!venue && <p className="hint">Choisissez un lieu : son plan s&apos;affiche automatiquement ici.</p>}
        {venue && !venue.plan && <p className="hint">Ce lieu n&apos;a pas de plan enregistré. Vous pouvez lui en associer un dans <Link href="/lieux">Lieux</Link>.</p>}
        {venue?.plan && <PlanPreview key={venue.plan.key} planKey={venue.plan.key} venueName={venue.name} caption={venue.plan.capacity} />}
      </div>
      <label style={{ gridColumn: "1 / -1" }}>Mode de placement
        <select name="seatingMode" value={mode} onChange={(e) => setMode(e.target.value)}>
          <option value="GENERAL">Placement libre (quantités par catégorie)</option>
          <option value="ASSIGNED">Places numérotées (le client choisit sa place sur le plan)</option>
        </select>
        <span className="hint">
          {venue?.plan && mode !== "ASSIGNED"
            ? "Ce lieu a un plan interactif : choisissez « Places numérotées » pour que le client choisisse sa place sur le plan. "
            : ""}
          Modifiable tant qu&apos;aucune commande n&apos;existe pour cet événement.
        </span>
      </label>
    </>
  );
}
